import crypto from "node:crypto";

import * as Sentry from "@sentry/nextjs";
import type { Payment, PaymentProvider, Role } from "@prisma/client";
import { getTranslations } from "next-intl/server";

import {
  bookingEmailShell,
  receiptEmailHtml,
  subscriptionEndedCopy,
  subscriptionEndedEmailHtml,
  type SubscriptionEndedVariant,
} from "@/lib/email";
import { revalidatePublicProfile } from "@/lib/cache";
import {
  UploadVerificationError,
  verifyPurposeImageUpload,
} from "@/lib/media/cloudinary";
import { db } from "@/lib/db";
import {
  buildAppTransId,
  createZalopayOrder,
  verifyZalopayCallback,
} from "@/lib/payments/zalopay";
import {
  createMomoPayment,
  verifyMomoIpnSignature,
  type MomoIpnPayload,
} from "@/lib/payments/momo";
import type { ZalopayCallbackData } from "@/lib/payments/zalopay";
import { generateTransferReference } from "@/lib/payments/bank-transfer";
import { escapeHtml, formatCurrency } from "@/lib/utils";
import { type BillingInterval, ROLE_PLANS } from "@/lib/constants/plans";
import { PAID_ROLES } from "@/lib/constants";
import { features, isAnyPaymentMethodEnabled } from "@/lib/features";
import { formatDate } from "@/lib/format";
import {
  FREE_PLAN,
  FREE_PLAN_REMINDER_DAYS_BEFORE,
  freePlanReminderDue,
  freePlanReminderKey,
  freePlanTermEnd,
} from "@/lib/payments/free-plan";
import { notifyCritical } from "@/services/notification";
import { tryAutoPublish } from "@/services/public-profile";

export class PaymentError extends Error {}

/**
 * The words for a PaymentError, as a key under apiMessages.payments. The
 * payment routes answered every one of these with the same "Không thể khởi
 * tạo thanh toán. Vui lòng thử lại." — to someone whose receipt photo could
 * not be verified, to someone who had already sent it, and to someone
 * paying for a role they do not have alike, none of whom could fix it by
 * trying again.
 */
export function paymentErrorKey(code: string) {
  switch (code) {
    case "role_mismatch":
    case "role_not_held":
    case "invalid_role":
    case "no_plan_for_role":
      return "roleNotPayable";
    case "payment_not_found":
      return "paymentNotFound";
    case "already_submitted":
      return "alreadySubmitted";
    case "invalid_proof":
      return "invalidProof";
    default:
      return "createFailed";
  }
}

function billingUrl() {
  return `${process.env.NEXTAUTH_URL ?? ""}/dashboard/settings/billing`;
}

function contactUrl() {
  return `${process.env.NEXTAUTH_URL ?? ""}/contact`;
}

// No request/cookie context in a webhook/cron/admin-action call — defaults
// to Vietnamese (CLAUDE.md rule 10), matching services/subscription.ts's
// identical webhook-handler functions.
function getEmailT() {
  return getTranslations({ locale: "vi", namespace: "libServices.email" });
}

function amountForRole(role: Role, interval: BillingInterval) {
  const rolePlan = ROLE_PLANS[role];
  if (!rolePlan) throw new PaymentError("no_plan_for_role");
  return interval === "year" ? rolePlan.yearly : rolePlan.monthly;
}

function periodEndFrom(base: Date, interval: BillingInterval) {
  const end = new Date(base);
  if (interval === "year") end.setFullYear(end.getFullYear() + 1);
  else end.setMonth(end.getMonth() + 1);
  return end;
}

// Same one-active-paid-role-per-account rule /api/users/roles and the
// admin role change already enforce (CLAUDE.md) — checked here too
// because these 3 create-intent functions are a second, independent path
// that can activate a role, and previously validated nothing beyond "is
// this a real Role enum value" (which includes CAMERA_SHOP regardless of
// MARKETPLACE_ENABLED, and includes every role regardless of what the
// account already has active). Called again inside activateRoleFromPayment
// right before actually flipping the role live, since real time passes
// between creating an intent and its confirmation landing (a MoMo/ZaloPay
// redirect-and-pay round trip, or a bank-transfer submission sitting in
// the admin queue for days) during which the account's eligibility can
// change — an admin changing the role, or MARKETPLACE_ENABLED flipping.
async function assertPayableRole(userId: string, role: Role) {
  if (role === "CAMERA_SHOP" && !features.marketplaceEnabled) {
    throw new PaymentError("invalid_role");
  }

  const currentRole = await db.userRole.findFirst({
    where: { userId, active: true, role: { in: PAID_ROLES } },
    select: { role: true },
  });
  // No current paid role at all: any valid role above is a first-time
  // activation. A current paid role: only paying to renew/extend THAT
  // SAME role is allowed — switching roles goes through the existing
  // admin-approved RoleChangeRequest flow, never silently through a
  // payment. Without this, paying for a different role than the one
  // already active would leave two providers "active" on one account at
  // once.
  if (currentRole && currentRole.role !== role) {
    throw new PaymentError("role_mismatch");
  }

  // A payment activates the role it names (activateRoleFromPayment upserts
  // it). Without this, an account that had never taken a provider role
  // could pay for any of them and be handed it on approval — skipping
  // whatever adding that role asks for first (/api/users/roles), such as a
  // model's acceptance of the content guidelines. Paying is for a role the
  // account already has, active or lapsed.
  const held = await db.userRole.findUnique({
    where: { userId_role: { userId, role } },
    select: { id: true },
  });
  if (!held) throw new PaymentError("role_not_held");
}

// Short, url-safe, unique enough for a per-payment order id — this is
// NOT a security token (the actual security boundary is each provider's
// signature verification), just a correlation id we hand to MoMo/ZaloPay
// and get back unchanged in their IPN/callback.
function generateOrderId() {
  return crypto.randomBytes(12).toString("hex");
}

// The one place a PENDING/AWAITING_REVIEW Payment ever becomes a live
// role — every rail below (MoMo IPN, ZaloPay callback, admin bank-
// transfer approval) funnels through this, so "money in" and "role
// activated" can never drift apart between the four payment methods.
//
// Concurrency: the payment.updateMany's `where: { id, status: fromStatus }`
// is an atomic compare-and-swap — Postgres row-level locking means at
// most one concurrent caller can match it and actually transition the
// row (a duplicate MoMo IPN delivery, or two admins clicking approve on
// the same AWAITING_REVIEW row at once). A caller that loses the race
// gets `count: 0` and this returns null without touching UserRole/
// Subscription/notifications at all — not a partial write. The claim and
// the role/subscription upserts run in one db.$transaction so a DB error
// between them can never leave "payment SUCCEEDED but role still
// inactive" or the reverse; notifyCritical (a side effect, not a DB
// write, and its own failure shouldn't roll back already-committed
// state) runs after the transaction commits, not inside it.
//
// Role re-validated via assertPayableRole right before activating, not
// just at intent-creation time (see that function's comment) — if it now
// fails, the payment is still marked SUCCEEDED (the money was genuinely
// received) but the role is left untouched; this is a rare edge case
// (the account's eligibility changing in the gap between starting and
// confirming a payment), not something to silently drop or crash on, so
// it's logged to Sentry and the customer is told to contact support
// rather than getting a silent no-op.
async function activateRoleFromPayment({
  paymentId,
  userId,
  role,
  interval,
  fromStatus,
  claimData = {},
}: {
  paymentId: string;
  userId: string;
  role: Role;
  interval: BillingInterval;
  fromStatus: "PENDING" | "AWAITING_REVIEW";
  claimData?: Record<string, unknown>;
}): Promise<{ activated: boolean; payment: Payment } | null> {
  let roleValid = true;
  try {
    await assertPayableRole(userId, role);
  } catch {
    roleValid = false;
  }

  const claim = await db.$transaction(async (tx) => {
    const result = await tx.payment.updateMany({
      where: { id: paymentId, status: fromStatus },
      data: { status: "SUCCEEDED", ...claimData },
    });
    if (result.count === 0) return null; // lost the race, or already resolved
    if (!roleValid) return { activated: false as const, expiresAt: null };

    // Renewing the SAME role's subscription extends from whichever is
    // later: its existing currentPeriodEnd, or now. Without this, paying
    // early (including via the 3-day renewal reminder) discarded
    // whatever time was already paid for, replacing it with a fresh
    // `interval` starting today.
    const existing = await tx.subscription.findFirst({
      where: { userRole: { userId, role } },
      select: { id: true, userRoleId: true, currentPeriodEnd: true },
    });
    const baseDate =
      existing?.currentPeriodEnd && existing.currentPeriodEnd > new Date()
        ? existing.currentPeriodEnd
        : new Date();
    const expiresAt = periodEndFrom(baseDate, interval);

    const userRole = await tx.userRole.upsert({
      where: { userId_role: { userId, role } },
      create: { userId, role, active: true },
      update: { active: true },
    });

    await tx.subscription.upsert({
      where: { userRoleId: userRole.id },
      create: {
        userRoleId: userRole.id,
        plan: role,
        interval,
        status: "ACTIVE",
        currentPeriodStart: new Date(),
        currentPeriodEnd: expiresAt,
      },
      update: {
        plan: role,
        interval,
        status: "ACTIVE",
        currentPeriodEnd: expiresAt,
        cancelAtPeriodEnd: false,
      },
    });

    return { activated: true as const, expiresAt };
  });

  if (!claim) return null;

  const payment = await db.payment.findUniqueOrThrow({
    where: { id: paymentId },
  });

  if (!claim.activated) {
    Sentry.captureMessage(
      `Payment ${paymentId} succeeded but role ${role} could not be activated for user ${userId} (assertPayableRole failed at confirmation time) — needs manual review.`,
      "error",
    );
    const emailT = await getEmailT();
    await notifyCritical({
      userId,
      type: "PAYMENT_FAILED",
      title: emailT("paymentRejected.heading"),
      message: emailT("paymentNeedsReview.body"),
      data: { paymentId, role },
    });
    return { activated: false, payment };
  }

  // Paying after the plan had lapsed has to bring the profile back too —
  // see assignManualPlan in services/subscription.ts.
  await tryAutoPublish(userId, role);

  const [roleT, emailT] = await Promise.all([
    getTranslations("role"),
    getEmailT(),
  ]);
  const amountLabel = formatCurrency(payment.amount);
  const periodEndLabel = claim.expiresAt!.toLocaleDateString("vi-VN");

  await notifyCritical({
    userId,
    type: "SUBSCRIPTION_ACTIVE",
    title: emailT("receipt.heading"),
    message: emailT("receipt.body", { amountLabel, periodEndLabel }),
    data: { paymentId, role, roleLabel: roleT(role) },
    email: {
      subject: emailT("receipt.heading"),
      html: receiptEmailHtml({
        t: emailT,
        amountLabel,
        periodEndLabel,
        invoiceUrl: billingUrl(),
      }),
      dedupe: [paymentId, "RECEIPT"],
    },
  });

  return { activated: true, payment };
}

// Distinct from Stripe's paymentFailedEmailHtml (a card-decline template
// — "your profile stays active until your grace period ends") — that
// copy doesn't fit a rejected bank-transfer submission at all, which
// usually means the role was never activated in the first place. Own
// dedicated content instead, same bookingEmailShell wrapper role-change-
// requests.ts's rejection notice already uses for the same reason.
async function notifyBankTransferRejected(
  userId: string,
  paymentId: string,
  reason?: string,
) {
  const emailT = await getEmailT();
  const body = reason
    ? emailT("paymentRejected.bodyWithReason", { reason })
    : emailT("paymentRejected.body");

  await notifyCritical({
    userId,
    type: "PAYMENT_FAILED",
    title: emailT("paymentRejected.heading"),
    message: body,
    email: {
      subject: emailT("paymentRejected.heading"),
      html: bookingEmailShell({
        t: emailT,
        heading: emailT("paymentRejected.heading"),
        body: reason
          ? emailT("paymentRejected.bodyWithReason", {
              // Escaped: the reviewer's note is free text, this is HTML.
              reason: `<strong>${escapeHtml(reason)}</strong>`,
            })
          : emailT("paymentRejected.body"),
        ctaLabel: emailT("paymentRejected.cta"),
        ctaUrl: billingUrl(),
      }),
      dedupe: [paymentId, "BANK_TRANSFER_REJECTED"],
    },
  });
}

// ---------------------------------------------------------------------
// MoMo
// ---------------------------------------------------------------------

export async function createMomoPaymentIntent(
  userId: string,
  role: Role,
  interval: BillingInterval,
) {
  await assertPayableRole(userId, role);
  const amount = amountForRole(role, interval);
  const orderId = generateOrderId();
  const roleT = await getTranslations("role");

  const payment = await db.payment.create({
    data: {
      userId,
      role,
      interval,
      provider: "MOMO",
      providerOrderId: orderId,
      amount,
      currency: "VND",
      status: "PENDING",
      description: `Fgrapher — ${roleT(role)} (${interval === "year" ? "năm" : "tháng"})`,
    },
  });

  const result = await createMomoPayment({
    orderId,
    amount,
    orderInfo: payment.description ?? "Fgrapher subscription",
    redirectUrl: `${billingUrl()}?momo=return`,
    ipnUrl: `${process.env.NEXTAUTH_URL ?? ""}/api/webhooks/momo`,
  });

  if (result.resultCode !== 0 || !result.payUrl) {
    await db.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED" },
    });
    // Provider text is useful for operations but is not a stable public API
    // code and may contain implementation details. Keep it server-side.
    console.error("[Payment] MoMo create failed", {
      paymentId: payment.id,
      resultCode: result.resultCode,
      providerMessage: result.message,
    });
    throw new PaymentError("momo_create_failed");
  }

  return { payUrl: result.payUrl };
}

// Verifies the IPN signature FIRST — an unverified payload is never
// trusted for anything below, including which Payment row to touch.
// Idempotent: MoMo retries IPN delivery on timeout/non-2xx, so a second
// delivery for an already-resolved payment is a deliberate no-op rather
// than a duplicate role activation.
export async function confirmMomoPayment(payload: MomoIpnPayload) {
  if (!verifyMomoIpnSignature(payload)) {
    throw new PaymentError("invalid_signature");
  }

  const payment = await db.payment.findUnique({
    where: { providerOrderId: payload.orderId },
  });
  if (!payment || payment.provider !== "MOMO") {
    throw new PaymentError("payment_not_found");
  }
  if (payment.status !== "PENDING") return payment; // already resolved

  if (payload.resultCode !== 0) {
    // Atomic claim here too — a duplicate failure IPN replay must also
    // be a no-op, not repeatedly re-write providerTransactionId (harmless
    // by itself, but keeping one consistent pattern for every status
    // transition in this file is what makes the concurrency story
    // reviewable at all).
    await db.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: "FAILED",
        providerTransactionId: String(payload.transId),
      },
    });
    return payment;
  }

  // Defense in depth beyond signature verification — a valid signature
  // over an unexpected amount (e.g. a stale/replayed payload for a
  // orderId whose Payment row's amount was somehow different) still
  // shouldn't silently activate a role for the wrong price.
  if (payload.amount !== payment.amount || !payment.role || !payment.interval) {
    throw new PaymentError("amount_mismatch");
  }

  const result = await activateRoleFromPayment({
    paymentId: payment.id,
    userId: payment.userId,
    role: payment.role,
    interval: payment.interval as BillingInterval,
    fromStatus: "PENDING",
    claimData: { providerTransactionId: String(payload.transId) },
  });

  return result?.payment ?? payment;
}

// ---------------------------------------------------------------------
// ZaloPay
// ---------------------------------------------------------------------

export async function createZalopayPaymentIntent(
  userId: string,
  role: Role,
  interval: BillingInterval,
) {
  await assertPayableRole(userId, role);
  const amount = amountForRole(role, interval);
  const orderId = generateOrderId();
  const appTransId = buildAppTransId(orderId);
  const roleT = await getTranslations("role");
  const description = `Fgrapher — ${roleT(role)} (${interval === "year" ? "năm" : "tháng"})`;

  const payment = await db.payment.create({
    data: {
      userId,
      role,
      interval,
      provider: "ZALOPAY",
      providerOrderId: appTransId,
      amount,
      currency: "VND",
      status: "PENDING",
      description,
    },
  });

  const result = await createZalopayOrder({
    appTransId,
    amount,
    appUser: userId,
    description,
    callbackUrl: `${process.env.NEXTAUTH_URL ?? ""}/api/webhooks/zalopay`,
    redirectUrl: `${billingUrl()}?zalopay=return`,
  });

  if (result.return_code !== 1 || !result.order_url) {
    await db.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED" },
    });
    console.error("[Payment] ZaloPay create failed", {
      paymentId: payment.id,
      returnCode: result.return_code,
      providerMessage: result.return_message,
    });
    throw new PaymentError("zalopay_create_failed");
  }

  return { payUrl: result.order_url };
}

// Same shape as confirmMomoPayment — verify signature over the RAW data
// string first, only then parse/trust it.
export async function confirmZalopayPayment(rawData: string, mac: string) {
  if (!verifyZalopayCallback(rawData, mac)) {
    throw new PaymentError("invalid_signature");
  }

  const data = JSON.parse(rawData) as ZalopayCallbackData;

  const payment = await db.payment.findUnique({
    where: { providerOrderId: data.app_trans_id },
  });
  if (!payment || payment.provider !== "ZALOPAY") {
    throw new PaymentError("payment_not_found");
  }
  if (payment.status !== "PENDING") return payment; // already resolved

  // ZaloPay only calls this callback on success — failures/cancellations
  // never reach it at all (unlike MoMo's resultCode), so there's no
  // separate failure branch to handle here.
  if (data.amount !== payment.amount || !payment.role || !payment.interval) {
    throw new PaymentError("amount_mismatch");
  }

  const result = await activateRoleFromPayment({
    paymentId: payment.id,
    userId: payment.userId,
    role: payment.role,
    interval: payment.interval as BillingInterval,
    fromStatus: "PENDING",
    claimData: { providerTransactionId: String(data.zp_trans_id) },
  });

  return result?.payment ?? payment;
}

// ---------------------------------------------------------------------
// Bank transfer — manual, admin-confirmed
// ---------------------------------------------------------------------

// Two-phase, mirroring MoMo/ZaloPay's create-intent-then-confirm shape:
// the reference code has to exist and be shown to the customer BEFORE
// they make the transfer (it's what they put in the transfer's message
// so an admin can match it against a bank statement afterward) — it
// can't be generated only once they submit proof, or there'd be nothing
// for them to have written down.
export async function createBankTransferIntent(
  userId: string,
  role: Role,
  interval: BillingInterval,
) {
  await assertPayableRole(userId, role);
  const amount = amountForRole(role, interval);
  const roleT = await getTranslations("role");

  // Pressing "Bắt đầu chuyển khoản" again gives back the same reference
  // rather than a new one. Every press used to mint another PENDING row
  // (nothing limited it, and nothing ever closed them), and a customer who
  // had already written the first code in their transfer was shown a
  // different one.
  const open = await db.payment.findFirst({
    where: {
      userId,
      role,
      interval,
      provider: "BANK_TRANSFER",
      status: "PENDING",
      amount,
      createdAt: { gt: bankTransferIntentCutoff() },
    },
    orderBy: { createdAt: "desc" },
  });
  if (open) return open;

  return db.payment.create({
    data: {
      userId,
      role,
      interval,
      provider: "BANK_TRANSFER",
      providerOrderId: generateTransferReference(),
      amount,
      currency: "VND",
      status: "PENDING",
      description: `Fgrapher — ${roleT(role)} (${interval === "year" ? "năm" : "tháng"})`,
    },
  });
}

// Called once the customer has actually made the transfer and uploaded
// proof — moves PENDING -> AWAITING_REVIEW, where it shows up in the
// admin queue (listPendingPayments). Scoped to the calling user's own
// payment id so one customer can't submit proof onto another's intent.
export async function submitBankTransferProof(
  userId: string,
  paymentId: string,
  proofUrl: string,
  proofPublicId: string,
) {
  const payment = await db.payment.findUnique({ where: { id: paymentId } });
  if (
    !payment ||
    payment.userId !== userId ||
    payment.provider !== "BANK_TRANSFER"
  ) {
    throw new PaymentError("payment_not_found");
  }
  if (payment.status !== "PENDING") {
    throw new PaymentError("already_submitted");
  }

  try {
    await verifyPurposeImageUpload({
      publicId: proofPublicId,
      url: proofUrl,
      userId,
      purpose: "payment",
    });
  } catch (error) {
    if (error instanceof UploadVerificationError) {
      throw new PaymentError("invalid_proof");
    }
    throw error;
  }

  return db.payment.update({
    where: { id: paymentId },
    data: { status: "AWAITING_REVIEW", proofUrl },
  });
}

export async function reviewBankTransferPayment({
  paymentId,
  adminId,
  approve,
  reason,
}: {
  paymentId: string;
  adminId: string;
  approve: boolean;
  reason?: string;
}) {
  const payment = await db.payment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.provider !== "BANK_TRANSFER") {
    throw new PaymentError("payment_not_found");
  }
  if (!payment.role || !payment.interval) {
    throw new PaymentError("missing_role_or_interval");
  }

  if (approve) {
    // reviewedBy/reviewedAt now set atomically as part of the same claim
    // that transitions status — previously a separate db.payment.update
    // ran BEFORE activateRoleFromPayment's own read-then-write, which is
    // exactly the kind of gap that let two concurrent reviews (one
    // approve, one reject) both believe they were the one making the
    // decision. Status is no longer checked here at all — the atomic
    // claim inside activateRoleFromPayment (`where: { status:
    // "AWAITING_REVIEW" }`) is the single source of truth for whether
    // this call is the one that gets to act, for both branches.
    const result = await activateRoleFromPayment({
      paymentId,
      userId: payment.userId,
      role: payment.role,
      interval: payment.interval as BillingInterval,
      fromStatus: "AWAITING_REVIEW",
      claimData: { reviewedBy: adminId, reviewedAt: new Date() },
    });
    if (!result) throw new PaymentError("already_reviewed");
  } else {
    const claim = await db.payment.updateMany({
      where: { id: paymentId, status: "AWAITING_REVIEW" },
      data: {
        status: "FAILED",
        reviewedBy: adminId,
        reviewedAt: new Date(),
        reviewNote: reason,
      },
    });
    if (claim.count === 0) throw new PaymentError("already_reviewed");
    await notifyBankTransferRejected(payment.userId, payment.id, reason);
  }

  return db.payment.findUniqueOrThrow({ where: { id: paymentId } });
}

// ---------------------------------------------------------------------
// Cron jobs
// ---------------------------------------------------------------------

const RENEWAL_REMINDER_DAYS_BEFORE = 3;
// MoMo/ZaloPay only support one-time "captureWallet" payments (their own
// docs are explicit — true recurring needs a separate Tokenization API,
// not built here), and bank transfer obviously can't auto-charge. Unlike
// Stripe, none of these three rails silently renews — this is the thing
// that tells a provider it's time to pay again.
export async function sendSubscriptionRenewalReminders() {
  const from = new Date();
  from.setUTCDate(from.getUTCDate() + RENEWAL_REMINDER_DAYS_BEFORE);
  from.setUTCHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setUTCDate(to.getUTCDate() + 1);

  // stripeSubscriptionId: null excludes Stripe-backed subscriptions —
  // those get Stripe's own invoice-retry/dunning flow already (see
  // services/subscription.ts's handleInvoicePaymentFailed), a real
  // renewal reminder here would be redundant/confusing alongside it.
  //
  // Free plans are not reminded here at all. While no payment method is on
  // they renew themselves, and "about to end" would be false; once one is,
  // they get their own earlier "free period ending" message below, and a
  // second one three days later would be the same news twice.
  const subscriptions = await db.subscription.findMany({
    where: {
      status: "ACTIVE",
      stripeSubscriptionId: null,
      currentPeriodEnd: { gte: from, lt: to },
      // Spelled out: a bare NOT { plan } would also drop rows with no plan.
      OR: [{ plan: null }, { plan: { not: FREE_PLAN } }],
    },
    include: { userRole: true },
  });

  const [emailT, roleT] = await Promise.all([
    getEmailT(),
    getTranslations({ locale: "vi", namespace: "role" }),
  ]);

  let sent = 0;
  for (const subscription of subscriptions) {
    if (!subscription.currentPeriodEnd) continue;

    const periodEndLabel = formatDate(subscription.currentPeriodEnd);
    const role = roleT(subscription.userRole.role);
    const periodKey = subscription.currentPeriodEnd.toISOString().slice(0, 10);
    // This borrowed Stripe's "you cancelled" copy ("Rất tiếc phải chia tay
    // bạn… Đổi ý rồi?") for someone who cancelled nothing, sent no email at
    // all — the reminder lived only in the notification bell — and repeated
    // itself whenever the cron ran twice in a day.
    await notifyCritical({
      // One per subscription per period: a retried cron writes nothing new.
      notificationId: `renewal-${subscription.id}-${periodKey}`,
      userId: subscription.userRole.userId,
      type: "SUBSCRIPTION_EXPIRING",
      title: emailT("subscriptionRenewalDue.heading"),
      message: emailT("subscriptionRenewalDue.body", { role, periodEndLabel }),
      data: {
        role: subscription.userRole.role,
        href: "/dashboard/settings/billing",
      },
      email: {
        subject: emailT("subscriptionRenewalDue.subject"),
        html: bookingEmailShell({
          t: emailT,
          heading: emailT("subscriptionRenewalDue.heading"),
          body: emailT("subscriptionRenewalDue.body", {
            role: `<strong>${escapeHtml(role)}</strong>`,
            periodEndLabel: `<strong>${periodEndLabel}</strong>`,
          }),
          ctaLabel: emailT("subscriptionRenewalDue.cta"),
          ctaUrl: billingUrl(),
        }),
        dedupe: [subscription.id, "RENEWAL_DUE", periodKey],
      },
    });
    sent++;
  }

  return sent + (await sendFreePlanEndingReminders());
}

/**
 * "Your free period ends on …" — FREE_PLAN_REMINDER_DAYS_BEFORE days ahead,
 * once a payment method is on and free plans have stopped renewing
 * (lib/payments/free-plan.ts). Nothing at all while every method is off.
 *
 * Every free plan ending within that window is a candidate, so one already
 * in its last week when payments are switched on is still told. Each is
 * told once per term end: the notification id comes from
 * freePlanReminderKey, plans that already have that notification are
 * skipped, and the email carries the same identity as its dedupe key.
 */
async function sendFreePlanEndingReminders() {
  const now = new Date();
  if (!isAnyPaymentMethodEnabled()) return 0;

  const until = new Date(
    now.getTime() + FREE_PLAN_REMINDER_DAYS_BEFORE * 24 * 60 * 60 * 1000,
  );
  const candidates = await db.subscription.findMany({
    where: {
      status: "ACTIVE",
      plan: FREE_PLAN,
      stripeSubscriptionId: null,
      currentPeriodEnd: { gt: now, lte: until },
    },
    include: { userRole: true },
  });
  const due = candidates.filter((subscription) =>
    freePlanReminderDue(subscription, now, true),
  );
  if (due.length === 0) return 0;

  const [emailT, roleT] = await Promise.all([
    getEmailT(),
    getTranslations({ locale: "vi", namespace: "role" }),
  ]);
  const keys = due.map((subscription) =>
    freePlanReminderKey({
      id: subscription.id,
      currentPeriodEnd: subscription.currentPeriodEnd!,
    }),
  );
  const alreadySent = new Set(
    (
      await db.notification.findMany({
        where: { id: { in: keys } },
        select: { id: true },
      })
    ).map((notification) => notification.id),
  );

  let sent = 0;
  for (const [index, subscription] of due.entries()) {
    const key = keys[index];
    if (alreadySent.has(key) || !subscription.currentPeriodEnd) continue;

    const periodEndLabel = formatDate(subscription.currentPeriodEnd);
    const role = roleT(subscription.userRole.role);
    await notifyCritical({
      notificationId: key,
      userId: subscription.userRole.userId,
      type: "SUBSCRIPTION_EXPIRING",
      title: emailT("freePlanEnding.heading"),
      message: emailT("freePlanEnding.body", { role, periodEndLabel }),
      data: {
        role: subscription.userRole.role,
        href: "/dashboard/settings/billing",
      },
      email: {
        subject: emailT("freePlanEnding.subject"),
        html: bookingEmailShell({
          t: emailT,
          heading: emailT("freePlanEnding.heading"),
          body: emailT("freePlanEnding.body", {
            role: `<strong>${escapeHtml(role)}</strong>`,
            periodEndLabel: `<strong>${periodEndLabel}</strong>`,
          }),
          ctaLabel: emailT("freePlanEnding.cta"),
          ctaUrl: billingUrl(),
        }),
        dedupe: [key],
      },
    });
    sent++;
  }
  return sent;
}

// The counterpart to isSubscriptionUsable's currentPeriodEnd check
// (src/lib/auth-helpers.ts) — that predicate stops an expired local-rail
// subscription from granting access at read time, but nothing was ever
// writing the actual DB state to match (status stayed ACTIVE forever,
// unlike Stripe's own webhooks). This makes the two agree: once
// currentPeriodEnd has passed, transition to EXPIRED, deactivate the
// role, and unpublish the profile — the same 3-way state change
// services/subscription.ts's handleSubscriptionDeleted already performs
// for a cancelled Stripe subscription.
export async function expireLocalSubscriptions() {
  const now = new Date();

  // While no payment method is on, a free plan that has reached its end
  // starts a new term instead of expiring (lib/payments/free-plan.ts). Done
  // first, so these rows have a future end date by the time the expiry
  // query below runs and it never touches them. The where clause is
  // renewsAutomatically() expressed as a query. Once MoMo, ZaloPay or bank
  // transfer is on this is skipped, and a free plan at its end expires
  // below like any other plan.
  if (!isAnyPaymentMethodEnabled()) {
    await db.subscription.updateMany({
      where: {
        status: "ACTIVE",
        plan: FREE_PLAN,
        stripeSubscriptionId: null,
        currentPeriodEnd: { lt: now },
      },
      data: {
        currentPeriodStart: now,
        currentPeriodEnd: freePlanTermEnd(now),
        cancelAtPeriodEnd: false,
      },
    });
  }

  const candidates = await db.subscription.findMany({
    where: {
      status: "ACTIVE",
      stripeSubscriptionId: null,
      currentPeriodEnd: { lt: now },
    },
    include: { userRole: true },
  });

  const emailT = await getEmailT();
  let expired = 0;

  for (const subscription of candidates) {
    // Atomic claim, same reasoning as activateRoleFromPayment — a
    // renewal payment could land for this exact subscription between the
    // findMany above and this update; only proceed if it's still ACTIVE
    // at write time, so a concurrent renewal always wins over expiry.
    const claim = await db.subscription.updateMany({
      where: { id: subscription.id, status: "ACTIVE" },
      data: { status: "EXPIRED" },
    });
    if (claim.count === 0) continue;

    await db.$transaction([
      db.userRole.update({
        where: { id: subscription.userRoleId },
        data: { active: false },
      }),
      db.profile.updateMany({
        where: {
          userId: subscription.userRole.userId,
          role: subscription.userRole.role,
        },
        data: { isPublished: false },
      }),
    ]);

    // The role's profile is now unpublished — clear it from public caches.
    await revalidatePublicProfile(subscription.userRole.userId);

    // With every payment method off the only plans that still end are ones
    // an admin assigned with an end date; the billing page then says
    // "free, nothing to do", so the email points to support instead.
    const variant: SubscriptionEndedVariant = !isAnyPaymentMethodEnabled()
      ? "contact"
      : subscription.plan === FREE_PLAN
        ? "free"
        : "paid";
    const copy = subscriptionEndedCopy(emailT, variant);
    await notifyCritical({
      userId: subscription.userRole.userId,
      type: "SUBSCRIPTION_CANCELLED",
      title: copy.heading,
      message: copy.body,
      data: { role: subscription.userRole.role },
      email: {
        subject: copy.heading,
        html: subscriptionEndedEmailHtml({
          t: emailT,
          billingUrl: variant === "contact" ? contactUrl() : billingUrl(),
          variant,
        }),
        dedupe: [subscription.id, "EXPIRED"],
      },
    });
    expired++;
  }

  return expired;
}

const PAYMENT_INTENT_EXPIRY_HOURS = 24;
// A bank transfer is made by hand and may take a few days to be sent; an
// intent nobody has attached a receipt to after a week is abandoned.
const BANK_TRANSFER_INTENT_EXPIRY_DAYS = 7;

function bankTransferIntentCutoff() {
  return new Date(
    Date.now() - BANK_TRANSFER_INTENT_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
  );
}

// MoMo/ZaloPay intents stuck at PENDING because their IPN/callback never
// arrived (network blip, customer abandoned checkout, etc.) would
// otherwise sit forever — this keeps the admin queue's "stale PENDING"
// fallback section meaningful instead of accumulating phantom entries.
// Bank-transfer PENDING rows (not yet submitted) are deliberately left
// alone — a customer might legitimately take a few days to get to a bank
// branch before transferring.
export async function expirePaymentIntents() {
  const cutoff = new Date();
  cutoff.setHours(cutoff.getHours() - PAYMENT_INTENT_EXPIRY_HOURS);

  const result = await db.payment.updateMany({
    where: {
      status: "PENDING",
      provider: { in: ["MOMO", "ZALOPAY"] },
      createdAt: { lt: cutoff },
    },
    data: { status: "FAILED" },
  });

  // Bank-transfer intents with no receipt were never closed at all. Only
  // PENDING ones: a submitted receipt (AWAITING_REVIEW) waits for an admin
  // however long that takes.
  const abandoned = await db.payment.updateMany({
    where: {
      status: "PENDING",
      provider: "BANK_TRANSFER",
      createdAt: { lt: bankTransferIntentCutoff() },
    },
    data: { status: "FAILED" },
  });

  return result.count + abandoned.count;
}

// ---------------------------------------------------------------------
// Admin queue
// ---------------------------------------------------------------------

// Bank-transfer submissions awaiting review are the common case; stale
// MoMo/ZaloPay PENDING rows only show up here as a fallback (their own
// expire-payment-intents cron marks them FAILED after 24h, but this
// still surfaces them sooner if an admin wants to look) — never
// SUCCEEDED/FAILED/REFUNDED rows, this is a queue, not a ledger.
export function listPendingPayments() {
  return db.payment.findMany({
    where: {
      OR: [
        { status: "AWAITING_REVIEW" },
        {
          status: "PENDING",
          provider: { in: ["MOMO", "ZALOPAY"] as PaymentProvider[] },
        },
      ],
    },
    orderBy: { createdAt: "asc" },
    include: {
      user: { select: { id: true, name: true, firstName: true, email: true } },
    },
  });
}
