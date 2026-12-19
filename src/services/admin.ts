import { requireAdmin } from "@/lib/admin";
import type {
  ConsentPurpose,
  DataRequestStatus,
  DataRequestType,
  Report,
  Role,
} from "@prisma/client";
import * as Sentry from "@sentry/nextjs";
import { cache } from "react";
import { getTranslations } from "next-intl/server";

import { CLOSED_NOT_ANONYMISED_WHERE } from "@/lib/account/closure";
import { resolvePartyName } from "@/lib/party-name";
import { revalidatePublicProfile } from "@/lib/cache";
import { generateKycSignedUrl } from "@/lib/media/cloudinary";
import {
  mediaApprovedEmailHtml,
  mediaRejectedEmailHtml,
  verificationApprovedEmailHtml,
  verificationRejectedEmailHtml,
} from "@/lib/email";
import { db } from "@/lib/db";
import {
  escapeLike,
  foldVietnamese,
  SQL_FOLD_FROM,
  SQL_FOLD_TO,
} from "@/lib/vietnam/fold";
import { isAnyPaymentMethodEnabled } from "@/lib/features";
import { FREE_PLAN } from "@/lib/payments/free-plan";
import {
  KYC_PURGE_AFTER_DAYS,
  PAID_ROLES,
  SELLER_ROLES,
} from "@/lib/constants";
import { growthPercent, monthlyRecurringRevenue } from "@/lib/admin-metrics";
import { vietnamMonthStart } from "@/lib/vietnam/date";
import { windDownAccount } from "@/services/account-closure";
import { getAccountClosure } from "@/services/closed-accounts";
import { logAudit, processDeletion } from "@/services/compliance";
import { notifyCritical } from "@/services/notification";
import { ensureAlbumSocialPost } from "@/services/posts";
import { tryAutoPublish } from "@/services/public-profile";
import { getRoleChangeOptions } from "@/services/role-change-requests";

// Reads the requesting admin's locale cookie, same as the other
// request-triggered (non-cron) service call sites — see
// services/bookings.ts's identical helper for the cron/webhook
// counterpart that pins to "vi" instead.
function getEmailT() {
  return getTranslations("libServices.email");
}

function portfolioUrlFor() {
  return `${process.env.NEXTAUTH_URL ?? ""}/dashboard/portfolio`;
}

// Larger than the other admin list pages' PAGE_SIZE (50) — moderation
// review is a visual grid of small tiles, not a text list, so more fit
// on screen at once.
const MODERATION_PAGE_SIZE = 60;

const PAGE_SIZE = 50;

export async function getAdminStats() {
  await requireAdmin();
  // Vietnam months: the server's clock is UTC on Vercel, which put the first
  // seven hours of every month into the one before.
  const monthStart = vietnamMonthStart();

  const [
    totalUsers,
    usersBeforeThisMonth,
    activeSubscriptions,
    bookingsThisMonth,
    completedBookingsThisMonth,
    bookingGmv,
    orderGmv,
    failedPayments,
    pendingReports,
    expiringSoon,
  ] = await Promise.all([
    db.user.count({ where: { deletedAt: null } }),
    db.user.count({
      where: { deletedAt: null, createdAt: { lt: monthStart } },
    }),
    db.subscription.findMany({
      where: { status: { in: ["ACTIVE", "TRIALING"] } },
      select: {
        plan: true,
        interval: true,
        userRole: { select: { role: true } },
      },
    }),
    db.booking.count({ where: { createdAt: { gte: monthStart } } }),
    db.booking.count({
      where: { createdAt: { gte: monthStart }, status: "COMPLETED" },
    }),
    db.booking.aggregate({
      where: {
        createdAt: { gte: monthStart },
        status: { in: ["CONFIRMED", "COMPLETED"] },
      },
      _sum: { totalPrice: true },
    }),
    db.order.aggregate({
      where: { createdAt: { gte: monthStart }, status: { not: "CANCELLED" } },
      _sum: { totalPrice: true },
    }),
    db.subscription.count({ where: { status: "PAST_DUE" } }),
    db.report.count({ where: { status: "PENDING" } }),
    // No lower bound. "Expiring in the next 7 days" skipped plans whose
    // period had already ended but that the daily expiry cron hadn't
    // reached yet — exactly the ones needing an admin now. With billing off,
    // a lapsed provider is told to contact Fgrapher, and this card is how
    // Fgrapher finds out.
    db.subscription.count({
      where: {
        status: { in: ["ACTIVE", "TRIALING"] },
        currentPeriodEnd: { lte: new Date(Date.now() + 7 * 86_400_000) },
        // A free plan renews itself while no payment method is on —
        // nothing for an admin to do about it, so it doesn't belong in an
        // alert count. Once one is on, free plans run out like any other.
        ...(isAnyPaymentMethodEnabled() ? {} : { NOT: { plan: FREE_PLAN } }),
      },
    }),
  ]);

  return {
    totalUsers,
    userGrowthPercent: growthPercent(totalUsers, usersBeforeThisMonth),
    activeSubscriptions: activeSubscriptions.length,
    mrr: monthlyRecurringRevenue(
      activeSubscriptions.map((sub) => ({
        plan: sub.plan,
        interval: sub.interval,
        role: sub.userRole.role,
      })),
    ),
    bookingsThisMonth,
    completionRate:
      bookingsThisMonth > 0
        ? Math.round((completedBookingsThisMonth / bookingsThisMonth) * 100)
        : 0,
    bookingGmvVnd: bookingGmv._sum.totalPrice ?? 0,
    orderGmvVnd: orderGmv._sum.totalPrice ?? 0,
    failedPayments,
    pendingReports,
    expiringSoon,
  };
}

// Matches lib/email/index.ts's EmailT shape — the caller passes a translator
// scoped to accountFlows.admin.overview.activity (see admin/page.tsx).
type ActivityT = (
  key: string,
  values?: Record<string, string | number>,
) => string;

export async function getRecentActivity(t: ActivityT, limit = 15) {
  await requireAdmin();
  // A report stores codes ("place", "Wrong information"); these are the
  // words for them. Loaded here so every caller gets the same line.
  const [targetT, reasonT] = await Promise.all([
    getTranslations("accountFlows.admin.reports.targetTypes"),
    getTranslations("sharedComponents.reportModal.reasons"),
  ]);
  const word = (dict: typeof targetT, code: string) =>
    dict.has(code as never) ? dict(code as never) : code;
  const [signups, bookings, reports] = await Promise.all([
    db.user.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        name: true,
        firstName: true,
        email: true,
        createdAt: true,
      },
    }),
    db.booking.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        totalPrice: true,
        currency: true,
        createdAt: true,
        customer: { select: { name: true, firstName: true } },
      },
    }),
    db.report.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { id: true, targetType: true, reason: true, createdAt: true },
    }),
  ]);

  const events = [
    ...signups.map((u) => ({
      type: "signup" as const,
      id: u.id,
      label: t("signedUp", { name: u.name ?? u.firstName ?? u.email }),
      timestamp: u.createdAt,
    })),
    ...bookings.map((b) => ({
      type: "booking" as const,
      id: b.id,
      label: t("madeBooking", {
        name: b.customer.name ?? b.customer.firstName ?? t("someone"),
      }),
      timestamp: b.createdAt,
    })),
    ...reports.map((r) => ({
      type: "report" as const,
      id: r.id,
      label: t("newReport", {
        targetType: word(targetT, r.targetType),
        reason: word(reasonT, r.reason),
      }),
      timestamp: r.createdAt,
    })),
  ];

  return events
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    .slice(0, limit);
}

export async function listAdminUsers({
  search,
  role,
  status,
  page = 1,
}: {
  search?: string;
  role?: string;
  /**
   * "closed": deactivated accounts not erased yet — the ones an admin may
   * still restore. Otherwise only live accounts are listed.
   */
  status?: "closed";
  page?: number;
}) {
  // Names are searched without accents ("nguyen van" finds "Nguyễn Văn");
  // email and username are plain ASCII already.
  const searchIds = search
    ? (
        await db.$queryRaw<{ id: string }[]>`
          SELECT id FROM users
          WHERE lower(translate(
            concat_ws(' ', name, email, username), ${SQL_FOLD_FROM}, ${SQL_FOLD_TO}
          )) LIKE ${`%${escapeLike(foldVietnamese(search))}%`}
        `
      ).map((row) => row.id)
    : null;
  const where = {
    ...(status === "closed"
      ? CLOSED_NOT_ANONYMISED_WHERE
      : { deletedAt: null }),
    ...(searchIds ? { id: { in: searchIds } } : {}),
    ...(role ? { roles: { some: { role: role as never, active: true } } } : {}),
  };

  const [users, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      omit: ADMIN_USER_OMIT,
      include: { roles: { where: { active: true }, select: { role: true } } },
    }),
    db.user.count({ where }),
  ]);

  return {
    users,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

// What the two admin user endpoints must never send to a browser. Both
// returned whole rows: /api/admin/users shipped twenty bcrypt hashes per
// page, and the detail endpoint added each role's identity-document
// references and ID-number hash. No admin screen shows any of it. An admin
// is trusted to act on an account, not to hold the material for cracking
// its password offline — and whatever reaches the browser also reaches its
// cache, its extensions and anything that can script the page. Identity
// documents are viewed through /admin/verifications, which signs a
// short-lived URL and writes an AuditLog row per view (CLAUDE.md rule 7).
const ADMIN_USER_OMIT = { passwordHash: true } as const;
const ADMIN_ROLE_OMIT = {
  verificationIdUrl: true,
  verificationIdPublicId: true,
  verificationIdBackUrl: true,
  verificationIdBackPublicId: true,
  verificationSelfieUrl: true,
  verificationSelfiePublicId: true,
  verificationBusinessDocUrl: true,
  verificationBusinessDocPublicId: true,
  idNumberHash: true,
} as const;

export async function getAdminUserDetail(id: string) {
  const user = await db.user.findUnique({
    where: { id },
    omit: ADMIN_USER_OMIT,
    include: {
      roles: { omit: ADMIN_ROLE_OMIT, include: { subscription: true } },
      bookingsAsCustomer: { select: { id: true, status: true }, take: 200 },
      bookingsAsProvider: { select: { id: true, status: true }, take: 200 },
    },
  });
  if (!user) return null;
  // "Đổi vai trò" (owner decision, 18/12/2026): the page shows how many
  // upcoming bookings block the change before the admin tries it. Whether
  // the account is deactivated or erased, and whether "Khôi phục tài khoản"
  // may be offered, is decided here too, not in the browser.
  return {
    ...user,
    roleChange: await getRoleChangeOptions(id),
    closure: await getAccountClosure(user),
  };
}

export async function suspendUser({
  userId,
  reason,
  until,
}: {
  userId: string;
  reason: string;
  until?: Date;
}) {
  const user = await db.user.update({
    where: { id: userId },
    data: { isSuspended: true, suspendedReason: reason, suspendedUntil: until },
  });
  await revalidatePublicProfile(userId);
  return user;
}

export async function unsuspendUser(userId: string) {
  const user = await db.user.update({
    where: { id: userId },
    data: { isSuspended: false, suspendedReason: null, suspendedUntil: null },
  });
  await revalidatePublicProfile(userId);
  return user;
}

export async function verifyUser(userId: string) {
  return db.user.update({ where: { id: userId }, data: { isVerified: true } });
}

export async function softDeleteAdminUser(userId: string) {
  // Same as the owner deactivating their own account: close what is still
  // in motion with other people before the account goes dark.
  await windDownAccount(userId);
  // An account that is already closed keeps its date: closing it again
  // must not restart the countdown to its erasure (lib/account/closure.ts).
  await db.user.updateMany({
    where: { id: userId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  await revalidatePublicProfile(userId);
}

export async function updateAdminNotes(userId: string, notes: string) {
  return db.user.update({ where: { id: userId }, data: { adminNotes: notes } });
}

export async function listReports({
  status,
  targetType,
  page = 1,
}: {
  status?: "PENDING" | "REVIEWING" | "RESOLVED" | "DISMISSED";
  targetType?: string;
  page?: number;
}) {
  const where = {
    ...(status ? { status } : {}),
    ...(targetType ? { targetType } : {}),
  };

  const [reports, total] = await Promise.all([
    db.report.findMany({
      where,
      // HIGH-priority reports (inappropriate content, appears-to-be-a-minor
      // — see HIGH_PRIORITY_REPORT_REASONS) surface first regardless of age.
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.report.count({ where }),
  ]);

  const reporterIds = [...new Set(reports.map((r) => r.reporterId))];
  const reporters = await db.user.findMany({
    where: { id: { in: reporterIds } },
    select: { id: true, name: true, firstName: true, email: true },
  });
  const reporterById = new Map(reporters.map((r) => [r.id, r]));

  // What was reported, in words. `targetId` is a loose reference (the report
  // can point at five kinds of thing), so the queue used to show the admin a
  // bare id: "mã đối tượng cmw…" says nothing about who or what it is.
  const idsOf = (type: string) =>
    reports.filter((r) => r.targetType === type).map((r) => r.targetId);
  const [users, products, posts, reviews, messages, places] = await Promise.all(
    [
      db.user.findMany({
        where: { id: { in: idsOf("user") } },
        select: {
          id: true,
          name: true,
          firstName: true,
          username: true,
          profiles: { select: { displayName: true } },
        },
      }),
      db.product.findMany({
        where: { id: { in: idsOf("product") } },
        select: { id: true, name: true },
      }),
      db.post.findMany({
        where: { id: { in: idsOf("post") } },
        select: { id: true, caption: true },
      }),
      db.review.findMany({
        where: { id: { in: idsOf("review") } },
        select: { id: true, content: true },
      }),
      db.message.findMany({
        where: { id: { in: idsOf("message") } },
        select: { id: true, content: true },
      }),
      db.place.findMany({
        where: { id: { in: idsOf("place") } },
        select: { id: true, name: true },
      }),
    ],
  );
  const snippet = (text: string | null) =>
    text ? (text.length > 120 ? `${text.slice(0, 120)}…` : text) : null;
  const targetLabelByKey = new Map<string, string | null>([
    ...users.map(
      (u) =>
        [
          `user:${u.id}`,
          [
            resolvePartyName(u, ""),
            u.name && u.name !== resolvePartyName(u, "") ? `(${u.name})` : "",
          ]
            .filter(Boolean)
            .join(" ") || null,
        ] as [string, string | null],
    ),
    ...products.map((p) => [`product:${p.id}`, p.name] as [string, string]),
    ...posts.map(
      (p) => [`post:${p.id}`, snippet(p.caption)] as [string, string | null],
    ),
    ...reviews.map(
      (r) => [`review:${r.id}`, snippet(r.content)] as [string, string | null],
    ),
    ...messages.map(
      (m) => [`message:${m.id}`, snippet(m.content)] as [string, string | null],
    ),
    ...places.map((p) => [`place:${p.id}`, p.name] as [string, string]),
  ]);

  return {
    reports: reports.map((r) => ({
      ...r,
      reporter: reporterById.get(r.reporterId) ?? null,
      targetLabel:
        targetLabelByKey.get(`${r.targetType}:${r.targetId}`) ?? null,
    })),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

// Identity verification queue (built for MODEL — see
// docs/guides/fgrapher-prompts-batch-2.md §3b). The user-facing ID upload
// flow that would move a UserRole to PENDING is deliberately not wired up
// Expanded to every provider role in Prompt B3 (was MODEL-only) — the
// user-facing upload flow now exists (see services/verification.ts), so
// this queue is expected to actually fill up.
export async function listPendingVerifications() {
  const rows = await db.userRole.findMany({
    where: { verificationStatus: "PENDING" },
    // Named columns, not the whole row: the queue never needs the stored
    // document references or the ID-number hash in the browser (documents
    // open through getKycImageUrl, one signed and logged view at a time).
    select: {
      id: true,
      userId: true,
      role: true,
      verificationStatus: true,
      createdAt: true,
      legalEntityType: true,
      verificationBusinessDocPublicId: true,
      idNumberHash: true,
      user: {
        select: {
          id: true,
          name: true,
          firstName: true,
          email: true,
          avatar: true,
          dateOfBirth: true,
        },
      },
    },
    // Oldest submission first — matches the @@index([verificationStatus,
    // createdAt]) added for exactly this query.
    orderBy: { createdAt: "asc" },
  });

  // The ID-number hash was stored "to detect duplicates" and never compared
  // with anything: two accounts could be verified on one ID card and the
  // reviewer was none the wiser. Other ACCOUNTS only — one person verifying
  // a second role of their own reuses their card legitimately.
  const hashes = [
    ...new Set(rows.map((row) => row.idNumberHash).filter(Boolean)),
  ] as string[];
  const sameId =
    hashes.length > 0
      ? await db.userRole.findMany({
          where: { idNumberHash: { in: hashes } },
          select: {
            userId: true,
            role: true,
            idNumberHash: true,
            verificationStatus: true,
            user: { select: { name: true, email: true, deletedAt: true } },
          },
        })
      : [];

  return rows.map(
    ({ idNumberHash, verificationBusinessDocPublicId, userId, ...row }) => ({
      ...row,
      hasBusinessDoc: Boolean(verificationBusinessDocPublicId),
      sameIdAccounts: sameId
        .filter((other) => idNumberHash && other.idNumberHash === idNumberHash)
        .filter((other) => other.userId !== userId)
        .map((other) => ({
          userId: other.userId,
          role: other.role,
          verificationStatus: other.verificationStatus,
          name: other.user.name,
          email: other.user.email,
          deleted: Boolean(other.user.deletedAt),
        })),
    }),
  );
}

/** The submission is not (or no longer) waiting for a decision. */
export class VerificationReviewError extends Error {}

export async function reviewVerification({
  userRoleId,
  adminId,
  approve,
  reason,
}: {
  userRoleId: string;
  adminId: string;
  approve: boolean;
  reason?: string;
}) {
  // Only a submission that is waiting can be decided, and only once. This
  // was an unconditional update: two admins on the queue, one approving and
  // one rejecting, were both told "đã cập nhật" and the provider received
  // "Giấy tờ chưa được chấp nhận" and "Danh tính đã được xác minh" a second
  // apart. It also let a decision land on a role that had never submitted
  // anything, or overturn one already made, with no trace of the first.
  const decided = await db.userRole.updateMany({
    where: { id: userRoleId, verificationStatus: "PENDING" },
    data: approve
      ? {
          verificationStatus: "VERIFIED",
          verifiedAt: new Date(),
          verifiedBy: adminId,
          verificationRejectedReason: null,
          purgeAfter: new Date(Date.now() + KYC_PURGE_AFTER_DAYS * 86_400_000),
        }
      : {
          verificationStatus: "REJECTED",
          verificationRejectedReason: reason,
          // A rejected submission's documents are arguably more sensitive
          // to leave lying around than an approved one (no ongoing business
          // reason to hold them at all) — this used to only ever get set on
          // approval, so a rejected UserRole's KYC images never hit the
          // purge cron and sat indefinitely (CLAUDE.md rule 7 requires
          // auto-delete after 90 days regardless of outcome).
          purgeAfter: new Date(Date.now() + KYC_PURGE_AFTER_DAYS * 86_400_000),
        },
  });
  if (decided.count === 0) {
    throw new VerificationReviewError("not_pending");
  }
  const userRole = await db.userRole.findUniqueOrThrow({
    where: { id: userRoleId },
  });

  // Verification is one of several gates a profile needs to auto-publish
  // (see tryAutoPublish) — approving it here may be the last one a
  // provider was waiting on.
  const published = approve
    ? await tryAutoPublish(userRole.userId, userRole.role)
    : false;

  // The "Verified" badge on the public profile is driven by this status, so
  // either outcome needs the profile page (and search) invalidated even
  // when publish state itself doesn't move.
  await revalidatePublicProfile(userRole.userId);

  // Tell the provider. Nothing did: the review changed a status and the
  // only way to learn the answer was to keep opening the dashboard (found
  // 19/11/2026). The decision above is already saved, so a notification
  // that fails must not turn it into an error for the admin.
  try {
    await notifyVerificationOutcome({ userRole, approve, published, reason });
  } catch (err) {
    Sentry.captureException(err);
  }

  return userRole;
}

async function notifyVerificationOutcome({
  userRole,
  approve,
  published,
  reason,
}: {
  userRole: { id: string; userId: string; role: Role; updatedAt: Date };
  approve: boolean;
  published: boolean;
  reason?: string;
}) {
  const [t, nt, roleT] = await Promise.all([
    getTranslations("libServices.email"),
    getTranslations("libServices.notifications"),
    getTranslations("role"),
  ]);
  const role = roleT(userRole.role);
  const base = process.env.NEXTAUTH_URL ?? "";
  // The sentence supplies the full stop after the reason; a reviewer's
  // note usually ends with one too ("…chụp lại.. Bạn có thể gửi lại").
  const shownReason = reason?.trim().replace(/[.!?…\s]+$/u, "") || undefined;
  // A role can be reviewed more than once (rejected, resubmitted, reviewed
  // again): each decision is its own event, told apart by when it was saved.
  const decision = String(userRole.updatedAt.getTime());
  // Opens the roles page: it shows the status, the reviewer's reason and
  // the way back into the verification form.
  const data = { href: "/dashboard/settings/roles", role: userRole.role };

  if (approve) {
    await notifyCritical({
      userId: userRole.userId,
      type: "VERIFICATION_APPROVED",
      title: nt("verification.approved.title"),
      message: nt(
        published
          ? "verification.approved.messagePublished"
          : "verification.approved.messagePending",
        { role },
      ),
      data,
      email: {
        subject: t("verificationApproved.heading"),
        html: verificationApprovedEmailHtml({
          t,
          role,
          published,
          ctaUrl: `${base}/dashboard`,
        }),
        dedupe: [userRole.id, "APPROVED", decision],
      },
    });
    return;
  }

  await notifyCritical({
    userId: userRole.userId,
    type: "VERIFICATION_REJECTED",
    title: nt("verification.rejected.title"),
    message: shownReason
      ? nt("verification.rejected.messageWithReason", {
          role,
          reason: shownReason,
        })
      : nt("verification.rejected.message", { role }),
    data,
    email: {
      subject: t("verificationRejected.heading"),
      html: verificationRejectedEmailHtml({
        t,
        role,
        reason: shownReason,
        ctaUrl: `${base}/onboarding/verification?role=${userRole.role}`,
      }),
      dedupe: [userRole.id, "REJECTED", decision],
    },
  });
}

const KYC_IMAGE_FIELD = {
  front: { url: "verificationIdUrl", publicId: "verificationIdPublicId" },
  back: {
    url: "verificationIdBackUrl",
    publicId: "verificationIdBackPublicId",
  },
  selfie: {
    url: "verificationSelfieUrl",
    publicId: "verificationSelfiePublicId",
  },
  // The registration certificate a household business or company must
  // upload. It was collected and never shown: the review page offered the
  // three ID images only, so the one document that backs the declared legal
  // form could not be looked at.
  business: {
    url: "verificationBusinessDocUrl",
    publicId: "verificationBusinessDocPublicId",
  },
} as const;

export type KycImageKind = keyof typeof KYC_IMAGE_FIELD;

/** The document asked for is not on file: never uploaded, or already purged. */
export class KycDocumentUnavailableError extends Error {}

// Mints a 5-minute signed URL for ONE KYC image and logs the view —
// VIỆC 3's "mọi lượt sinh signed URL ghi AuditLog" requirement. Never
// returns the raw stored URL (that column is never a real public URL to
// begin with — see prisma/schema.prisma's UserRole comment).
export async function getKycImageUrl({
  userRoleId,
  kind,
  adminId,
  ipAddress,
}: {
  userRoleId: string;
  kind: KycImageKind;
  adminId: string;
  ipAddress?: string;
}) {
  const userRole = await db.userRole.findUnique({
    where: { id: userRoleId },
  });
  const publicId = userRole?.[KYC_IMAGE_FIELD[kind].publicId];
  if (!userRole || !publicId) {
    throw new KycDocumentUnavailableError(
      `No ${kind} image on file for this verification`,
    );
  }

  const url = generateKycSignedUrl(publicId);

  await logAudit({
    actorId: adminId,
    action: "VIEW_KYC_DOCUMENT",
    targetType: "user",
    targetId: userRole.userId,
    metadata: { kind, userRoleId },
    ipAddress,
  });

  return url;
}

export async function resolveReport({
  reportId,
  adminId,
  status,
  note,
}: {
  reportId: string;
  adminId: string;
  status: "RESOLVED" | "DISMISSED" | "REVIEWING";
  note?: string;
}): Promise<
  | { outcome: "updated"; report: Report }
  | { outcome: "not_found" }
  | { outcome: "already_closed" }
> {
  // Conditional on the report still being open. Two admins deciding the
  // same report at once used to both succeed, the later decision silently
  // overwriting the earlier one; now only the first moves it on and the
  // other is told it was already handled.
  const { count } = await db.report.updateMany({
    where: { id: reportId, status: { in: ["PENDING", "REVIEWING"] } },
    data: {
      status,
      reviewedBy: adminId,
      reviewNote: note,
      resolvedAt:
        status === "RESOLVED" || status === "DISMISSED" ? new Date() : null,
    },
  });
  const report = await db.report.findUnique({ where: { id: reportId } });
  if (!report) return { outcome: "not_found" };
  return count === 1
    ? { outcome: "updated", report }
    : { outcome: "already_closed" };
}

// Compliance (Prompt B2, docs/guides/fgrapher-danh-gia-va-prompt-sua-doi.md).
export async function listDataRequests({
  type,
  status,
  page = 1,
}: {
  type?: DataRequestType;
  status?: DataRequestStatus;
  page?: number;
}) {
  const where = { ...(type ? { type } : {}), ...(status ? { status } : {}) };

  const [requests, total] = await Promise.all([
    db.dataRequest.findMany({
      where,
      include: {
        user: {
          select: { id: true, name: true, firstName: true, email: true },
        },
      },
      // Oldest first — the ones closest to (or past) their SLA deadline
      // need attention first.
      orderBy: { requestedAt: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.dataRequest.count({ where }),
  ]);

  return {
    requests,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

// Only DELETION requests go through here — EXPORT requests are completed
// synchronously by POST /api/users/me/export the moment they're created,
// so there's nothing left for an admin to action on those.
export async function processDataRequest({
  id,
  action,
  note,
}: {
  id: string;
  action: "complete" | "reject";
  note?: string;
}) {
  const request = await db.dataRequest.findUniqueOrThrow({ where: { id } });
  if (request.type !== "DELETION") {
    throw new Error("Only deletion requests can be processed here");
  }

  if (action === "reject") {
    return db.dataRequest.update({
      where: { id },
      data: { status: "REJECTED", note, completedAt: new Date() },
    });
  }

  await db.dataRequest.update({
    where: { id },
    data: { status: "PROCESSING" },
  });
  // Sets status COMPLETED + completedAt itself once the anonymization/
  // hard-delete transaction succeeds — see services/compliance.ts.
  await processDeletion(request.userId, id);
  return db.dataRequest.findUniqueOrThrow({ where: { id } });
}

export async function searchAuditLog({
  actorId,
  action,
  from,
  to,
  page = 1,
}: {
  actorId?: string;
  action?: string;
  from?: Date;
  to?: Date;
  page?: number;
}) {
  const where = {
    ...(actorId ? { actorId } : {}),
    ...(action
      ? { action: { contains: action, mode: "insensitive" as const } }
      : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
  };

  const [logs, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.auditLog.count({ where }),
  ]);

  // actorId is a loose reference (see prisma/schema.prisma's AuditLog
  // comment), not a Prisma relation — resolve display info separately,
  // same pattern as listReports' reporterById above.
  const actorIds = [
    ...new Set(
      logs.map((l) => l.actorId).filter((id): id is string => Boolean(id)),
    ),
  ];
  const actors = await db.user.findMany({
    where: { id: { in: actorIds } },
    select: { id: true, name: true, firstName: true, email: true },
  });
  const actorById = new Map(actors.map((a) => [a.id, a]));

  return {
    logs: logs.map((l) => ({
      ...l,
      actor: l.actorId ? (actorById.get(l.actorId) ?? null) : null,
    })),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

const CONSENT_PURPOSES: ConsentPurpose[] = [
  "SERVICE",
  "MARKETING",
  "ANALYTICS",
];

// Counts the most recent ConsentRecord per (user, purpose) — matching
// hasConsent's own "latest row wins" rule — rather than every row ever
// written, since a user who granted then revoked should count once, as
// revoked.
export async function getConsentStats() {
  return Promise.all(
    CONSENT_PURPOSES.map(async (purpose) => {
      const latestPerUser = await db.consentRecord.findMany({
        where: { purpose },
        orderBy: { createdAt: "desc" },
        distinct: ["userId"],
        select: { granted: true },
      });
      const granted = latestPerUser.filter((r) => r.granted).length;
      return {
        purpose,
        granted,
        revoked: latestPerUser.length - granted,
        total: latestPerUser.length,
      };
    }),
  );
}

// Content moderation (Prompt B5, docs/guides/
// fgrapher-danh-gia-va-prompt-sua-doi.md).
export async function listPendingMedia() {
  return db.profileMedia.findMany({
    where: { moderationStatus: "PENDING" },
    include: {
      profile: {
        select: {
          id: true,
          role: true,
          displayName: true,
          user: {
            select: { id: true, name: true, firstName: true, email: true },
          },
        },
      },
      // Prompt G3, VIỆC 5 — "Màn hình duyệt của admin cần hiện thêm ảnh
      // này thuộc album nào để người duyệt có ngữ cảnh." Albums aren't
      // moderated themselves, but the reviewer benefits from knowing
      // which shoot/category a pending photo was grouped under.
      album: { select: { id: true, title: true } },
    },
    // What the tier-1 scanner is FOR: photos it flagged come first, so the
    // admin's attention lands on the likely violations before the routine
    // uploads. Everything is PENDING either way — the scan sorts the
    // queue, it doesn't shorten it (services/moderation.ts). Within each
    // group, oldest first, which is what the 24h SLA badge on
    // /admin/moderation measures against.
    orderBy: [
      { autoFlaggedAt: { sort: "desc", nulls: "last" } },
      { createdAt: "asc" },
    ],
    take: MODERATION_PAGE_SIZE,
  });
}

/**
 * Product photos awaiting review. They live in their own table (a product
 * photo is not portfolio work), but the admin reviews one queue, so this
 * returns rows shaped like listPendingMedia's and the API merges the two.
 */
export async function listPendingProductImages() {
  const images = await db.productImage.findMany({
    where: { moderationStatus: "PENDING" },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          user: {
            select: {
              id: true,
              name: true,
              firstName: true,
              email: true,
              profiles: {
                where: { role: { in: SELLER_ROLES } },
                select: { role: true, displayName: true, shopName: true },
                take: 1,
              },
            },
          },
        },
      },
    },
    orderBy: [
      { autoFlaggedAt: { sort: "desc", nulls: "last" } },
      { createdAt: "asc" },
    ],
    take: MODERATION_PAGE_SIZE,
  });

  return images.map((image) => {
    const seller = image.product.user;
    const profile = seller.profiles[0];
    return {
      kind: "product" as const,
      id: image.id,
      url: image.url,
      publicId: image.publicId,
      type: "IMAGE" as const,
      createdAt: image.createdAt,
      autoFlagReason: image.autoFlagReason,
      productName: image.product.name,
      profile: {
        role: profile?.role ?? "CAMERA_SHOP",
        displayName: profile?.shopName ?? profile?.displayName ?? null,
        user: {
          name: seller.name,
          firstName: seller.firstName,
          email: seller.email,
        },
      },
      album: null,
    };
  });
}

/**
 * Approve or reject product photos. Deliberately simpler than
 * moderateMedia: there are no albums to group by, and a shop needs to know
 * per photo which listing is being held up, so one notification per photo.
 */
export async function moderateProductImages({
  imageIds,
  adminId,
  action,
  reason,
}: {
  imageIds: string[];
  adminId: string;
  action: "approve" | "reject";
  reason?: string;
}) {
  const status = action === "approve" ? "APPROVED" : "REJECTED";

  const requested = await db.productImage.findMany({
    where: { id: { in: imageIds } },
    select: {
      id: true,
      product: { select: { id: true, name: true, userId: true } },
    },
  });

  // Only photos this decision actually changes, one conditional UPDATE each,
  // as in moderateMedia: two admins approving the same Chợ F photo at once
  // told the shop twice.
  const moderatedAt = new Date();
  const changedIds = new Set<string>();
  await Promise.all(
    requested.map(async (row) => {
      const result = await db.productImage.updateMany({
        where: { id: row.id, moderationStatus: { not: status } },
        data: {
          moderationStatus: status,
          moderationNote: action === "reject" ? reason : null,
          moderatedBy: adminId,
          moderatedAt,
        },
      });
      if (result.count === 1) changedIds.add(row.id);
    }),
  );
  const rows = requested.filter((row) => changedIds.has(row.id));
  if (rows.length === 0) return 0;

  await Promise.all(
    rows.map((row) =>
      logAudit({
        actorId: adminId,
        action: action === "approve" ? "MEDIA_APPROVED" : "MEDIA_REJECTED",
        targetType: "product_image",
        targetId: row.id,
        metadata: reason ? { reason } : undefined,
      }),
    ),
  );

  // The gear tab on a public profile renders these.
  await Promise.all(
    [...new Set(rows.map((row) => row.product.userId))].map((userId) =>
      revalidatePublicProfile(userId),
    ),
  );

  // An approved product photo is the shop equivalent of an approved
  // portfolio image. It can complete the shop profile's publish checklist.
  if (action === "approve") {
    const sellerRoles = await db.userRole.findMany({
      where: {
        userId: { in: [...new Set(rows.map((row) => row.product.userId))] },
        active: true,
        role: { in: SELLER_ROLES },
      },
      select: { userId: true, role: true },
    });
    await Promise.all(
      sellerRoles.map(({ userId, role }) => tryAutoPublish(userId, role)),
    );
  }

  const t = await getEmailT();
  await Promise.all(
    rows.map((row) =>
      notifyCritical({
        userId: row.product.userId,
        type: action === "approve" ? "MEDIA_APPROVED" : "MEDIA_REJECTED",
        // Its own wording: the portfolio one told a seller that "1 ảnh
        // trong portfolio" was approved for a photo that is on Chợ F.
        title:
          action === "approve"
            ? t("mediaApprovedProduct.heading")
            : t("mediaRejectedProduct.heading"),
        message:
          action === "approve"
            ? t("mediaApprovedProduct.body", { product: row.product.name })
            : t("mediaRejectedProduct.body", {
                product: row.product.name,
                reason: reason ?? "",
              }),
        data: { productId: row.product.id },
      }),
    ),
  );

  return rows.length;
}

/**
 * Community post photos awaiting review. Third source for the one admin
 * queue, shaped like the other two.
 */
export async function listPendingPostMedia() {
  const media = await db.postMedia.findMany({
    where: { moderationStatus: "PENDING", post: { deletedAt: null } },
    include: {
      post: {
        select: {
          id: true,
          caption: true,
          user: {
            select: {
              id: true,
              name: true,
              firstName: true,
              email: true,
              profiles: {
                where: { role: { in: PAID_ROLES } },
                select: { role: true, displayName: true },
                take: 1,
              },
            },
          },
        },
      },
    },
    orderBy: [
      { autoFlaggedAt: { sort: "desc", nulls: "last" } },
      { createdAt: "asc" },
    ],
    take: MODERATION_PAGE_SIZE,
  });

  return media.map((item) => {
    const author = item.post.user;
    const profile = author.profiles[0];
    return {
      kind: "post" as const,
      id: item.id,
      url: item.url,
      publicId: item.publicId,
      type: item.type,
      createdAt: item.createdAt,
      autoFlagReason: item.autoFlagReason,
      postCaption: item.post.caption,
      profile: {
        role: profile?.role ?? "CUSTOMER",
        displayName: profile?.displayName ?? null,
        user: {
          name: author.name,
          firstName: author.firstName,
          email: author.email,
        },
      },
      album: null,
    };
  });
}

/**
 * Approve or reject post photos. A rejected photo takes its post out of the
 * feed on its own — a post is public only while it has an approved photo —
 * so there is nothing to delete here.
 */
export async function moderatePostMedia({
  mediaIds,
  adminId,
  action,
  reason,
}: {
  mediaIds: string[];
  adminId: string;
  action: "approve" | "reject";
  reason?: string;
}) {
  const status = action === "approve" ? "APPROVED" : "REJECTED";

  const requested = await db.postMedia.findMany({
    where: { id: { in: mediaIds } },
    select: { id: true, post: { select: { id: true, userId: true } } },
  });

  // Only photos this decision actually changes, one conditional UPDATE each,
  // as in moderateMedia: two admins approving the same post photo at once
  // told its author twice.
  const moderatedAt = new Date();
  const changedIds = new Set<string>();
  await Promise.all(
    requested.map(async (row) => {
      const result = await db.postMedia.updateMany({
        where: { id: row.id, moderationStatus: { not: status } },
        data: {
          moderationStatus: status,
          moderationNote: action === "reject" ? reason : null,
          moderatedBy: adminId,
          moderatedAt,
        },
      });
      if (result.count === 1) changedIds.add(row.id);
    }),
  );
  const rows = requested.filter((row) => changedIds.has(row.id));
  if (rows.length === 0) return 0;

  await Promise.all(
    rows.map((row) =>
      logAudit({
        actorId: adminId,
        action: action === "approve" ? "MEDIA_APPROVED" : "MEDIA_REJECTED",
        targetType: "post_media",
        targetId: row.id,
        metadata: reason ? { reason } : undefined,
      }),
    ),
  );

  const t = await getEmailT();
  await Promise.all(
    rows.map((row) =>
      notifyCritical({
        userId: row.post.userId,
        type: action === "approve" ? "MEDIA_APPROVED" : "MEDIA_REJECTED",
        title:
          action === "approve"
            ? t("mediaApprovedPost.heading")
            : t("mediaRejectedPost.heading"),
        message:
          action === "approve"
            ? t("mediaApprovedPost.body")
            : t("mediaRejectedPost.body", { reason: reason ?? "" }),
        data: { postId: row.post.id },
      }),
    ),
  );

  return rows.length;
}

// The 3-strikes threshold published on /guidelines.
const SUSPENSION_THRESHOLD = 3;

// Records one violation against an account. Reached ONLY from the admin
// user-detail page's explicit "record a violation" action — never from a
// photo rejection, and never from the automated scanner. Project owner's
// decision, 12/09/2026: the admin contacts and warns the provider first,
// then records the violation as a separate deliberate act.
//
// The third one still suspends automatically, because that is what
// /guidelines tells users will happen. It is not a surprise to the admin
// either: the current count is shown next to the button before they press
// it, and unsuspending is one click away.
export async function addViolationPoint({
  userId,
  adminId,
  reason,
}: {
  userId: string;
  adminId: string;
  reason: string;
}) {
  const user = await db.user.update({
    where: { id: userId },
    data: { violationPoints: { increment: 1 } },
  });

  await logAudit({
    actorId: adminId,
    action: "USER_VIOLATION_POINT_ADDED",
    targetType: "user",
    targetId: userId,
    metadata: { violationPoints: user.violationPoints, reason },
  });

  if (user.violationPoints < SUSPENSION_THRESHOLD || user.isSuspended) {
    return user;
  }

  const suspended = await db.user.update({
    where: { id: userId },
    data: {
      isSuspended: true,
      suspendedReason:
        "Automatic suspension — 3 content violations (see /guidelines)",
    },
  });
  await logAudit({
    actorId: adminId,
    action: "USER_AUTO_SUSPENDED",
    targetType: "user",
    targetId: userId,
    metadata: { violationPoints: suspended.violationPoints },
  });
  // Suspension is meant to take the account out of public view.
  await revalidatePublicProfile(userId);

  return suspended;
}

// Wipes the violation counter — for when a provider appealed successfully,
// or points were recorded in error. Unsuspending is a separate action on
// purpose (unsuspendUser), so clearing the count never silently lets a
// suspended account back in without an admin saying so.
export async function clearViolationPoints({
  userId,
  adminId,
  reason,
}: {
  userId: string;
  adminId: string;
  reason?: string;
}) {
  const user = await db.user.update({
    where: { id: userId },
    data: { violationPoints: 0 },
  });

  await logAudit({
    actorId: adminId,
    action: "USER_VIOLATION_POINTS_CLEARED",
    targetType: "user",
    targetId: userId,
    metadata: { reason },
  });

  return user;
}

// Bulk-capable — a single approve/reject can cover many tiles at once
// (the admin page's "select all" / multi-select). Logs one AuditLog entry
// per affected media row (VIỆC 6's "Ghi ModerationAction + AuditLog cho
// mọi thao tác" — the AdminAction side is logged by the route handler,
// same convention as every other admin mutation in this file).
export async function moderateMedia({
  mediaIds,
  adminId,
  action,
  reason,
}: {
  mediaIds: string[];
  adminId: string;
  action: "approve" | "reject";
  reason?: string;
}) {
  const status = action === "approve" ? "APPROVED" : "REJECTED";

  // Fetched before the update so the owning provider (and, for grouping
  // the approve notification below, the album + role) is known —
  // updateMany itself returns no rows.
  const requested = await db.profileMedia.findMany({
    where: { id: { in: mediaIds } },
    select: {
      id: true,
      album: { select: { id: true, title: true } },
      profile: { select: { userId: true, role: true } },
    },
  });

  // Only photos this decision actually changes. Two admins working the same
  // queue both approved the same batch, and the provider was told twice
  // (and the audit log recorded two approvals of one photo). A photo
  // already in the requested state is left alone and nobody is notified
  // about it again; moving an approved photo to rejected, or back, still
  // works as before.
  // One conditional UPDATE per photo, so the database decides which request
  // changed it (a batch update cannot say which rows it touched, and reading
  // them back afterwards is the same race again).
  const moderatedAt = new Date();
  const changedIds = new Set<string>();
  await Promise.all(
    requested.map(async (row) => {
      const result = await db.profileMedia.updateMany({
        where: { id: row.id, moderationStatus: { not: status } },
        data: {
          moderationStatus: status,
          moderationNote: action === "reject" ? reason : null,
          moderatedBy: adminId,
          moderatedAt,
        },
      });
      if (result.count > 0) changedIds.add(row.id);
    }),
  );
  const rows = requested.filter((row) => changedIds.has(row.id));
  mediaIds = rows.map((row) => row.id);
  if (mediaIds.length === 0) return 0;

  await Promise.all(
    mediaIds.map((mediaId) =>
      logAudit({
        actorId: adminId,
        action: action === "approve" ? "MEDIA_APPROVED" : "MEDIA_REJECTED",
        targetType: "profile_media",
        targetId: mediaId,
        metadata: reason ? { reason } : undefined,
      }),
    ),
  );

  // Either direction changes what's on the public portfolio / browse card:
  // approve adds a photo, reject removes a previously-approved one. (The
  // approve path also runs tryAutoPublish below, but that only invalidates
  // when it flips a profile live.)
  await Promise.all(
    [...new Set(rows.map((row) => row.profile.userId))].map((userId) =>
      revalidatePublicProfile(userId),
    ),
  );

  // Always both channels — whether a photo can go public is a
  // business-critical outcome for the provider, not a preference-gated
  // convenience notification (same reasoning as notifyCritical's other
  // billing/account-critical call sites).
  const t = await getEmailT();
  const portfolioUrl = portfolioUrlFor();

  if (action === "reject") {
    // Rejecting a photo does NOT record a violation against the account.
    // Project owner's decision, 12/09/2026: a violation point is recorded
    // by a separate, deliberate admin action (addViolationPoint below),
    // after the admin has actually contacted and warned the provider —
    // a rejected photo is often a misunderstanding about the rules, not
    // misconduct, and the two shouldn't be the same click.

    // Each rejected photo needs its own reason surfaced, so this stays
    // one notification per photo.
    await Promise.all(
      rows.map((row) =>
        notifyCritical({
          userId: row.profile.userId,
          type: "MEDIA_REJECTED",
          title: t("mediaRejected.heading"),
          message: t("mediaRejected.body", { reason: reason ?? "" }),
          data: { mediaId: row.id },
          email: {
            subject: t("mediaRejected.heading"),
            html: mediaRejectedEmailHtml({
              t,
              reason: reason ?? "",
              portfolioUrl,
            }),
            dedupe: [row.id, "MEDIA_REJECTED"],
          },
        }),
      ),
    );
    return mediaIds.length;
  }

  // Album creation normally creates this row. Reconcile it here as well so
  // an interrupted upload/create request cannot leave an approved album out
  // of Community F permanently.
  await Promise.all(
    [...new Set(rows.flatMap((row) => (row.album ? [row.album.id] : [])))].map(
      ensureAlbumSocialPost,
    ),
  );

  // Approving a batch (an admin's "select all, approve") used to fire one
  // identical "your photo was approved" notification + email per photo —
  // for an album of 20, that's 20 of each. Grouped by album instead, so a
  // bulk approval reads as the one event it actually is. Photos with no
  // album (shouldn't happen post-migration, but not guaranteed) fall back
  // to one group per provider instead of one per photo.
  const groups = new Map<
    string,
    { userId: string; albumTitle: string | null; mediaIds: string[] }
  >();
  for (const row of rows) {
    const key = row.album?.id ?? `no-album:${row.profile.userId}`;
    const group = groups.get(key);
    if (group) {
      group.mediaIds.push(row.id);
    } else {
      groups.set(key, {
        userId: row.profile.userId,
        albumTitle: row.album?.title ?? null,
        mediaIds: [row.id],
      });
    }
  }

  await Promise.all(
    Array.from(groups.values()).map((group) =>
      notifyCritical({
        userId: group.userId,
        type: "MEDIA_APPROVED",
        title: t("mediaApproved.heading"),
        message: group.albumTitle
          ? t("mediaApprovedAlbum.body", {
              count: group.mediaIds.length,
              album: group.albumTitle,
            })
          : t("mediaApproved.body", { count: group.mediaIds.length }),
        data: { mediaIds: group.mediaIds },
        email: {
          subject: t("mediaApproved.heading"),
          html: mediaApprovedEmailHtml({
            t,
            portfolioUrl,
            count: group.mediaIds.length,
            albumTitle: group.albumTitle,
          }),
          // Distinct per media set so re-approving newly added photos in
          // the same album still notifies.
          dedupe: ["MEDIA_APPROVED", ...[...group.mediaIds].sort()],
        },
      }),
    ),
  );

  // A newly-approved photo may be the last gate a profile was waiting
  // on to go live (see tryAutoPublish) — check each affected profile
  // once, not once per photo.
  const uniqueProfiles = new Map(
    rows.map((row) => [
      `${row.profile.userId}:${row.profile.role}`,
      { userId: row.profile.userId, role: row.profile.role },
    ]),
  );
  await Promise.all(
    Array.from(uniqueProfiles.values()).map(({ userId, role }) =>
      tryAutoPublish(userId, role),
    ),
  );

  return mediaIds.length;
}

/**
 * Items waiting on an admin, per sidebar section.
 *
 * The admin sidebar used to be a plain list of links: four portfolio photos
 * could sit past their 24-hour moderation target with nothing outside the
 * moderation page saying so. Each count mirrors the filter of the list its
 * page shows, restricted to what an admin can act on — MoMo/ZaloPay
 * payments still pending are shown on the payments page for monitoring
 * only, so they are not counted.
 */
// Per request: the admin layout (sidebar badges) and the overview page both
// read these, and nine counts should run once, not twice.
export const getAdminQueueCounts = cache(async function getAdminQueueCounts() {
  await requireAdmin();
  const [
    reports,
    verifications,
    roleChangeRequests,
    payments,
    portfolioMedia,
    postMedia,
    productImages,
    serviceRequests,
    places,
  ] = await Promise.all([
    db.report.count({ where: { status: "PENDING" } }),
    db.userRole.count({ where: { verificationStatus: "PENDING" } }),
    db.roleChangeRequest.count({ where: { status: "PENDING" } }),
    db.payment.count({ where: { status: "AWAITING_REVIEW" } }),
    db.profileMedia.count({ where: { moderationStatus: "PENDING" } }),
    db.postMedia.count({
      where: { moderationStatus: "PENDING", post: { deletedAt: null } },
    }),
    db.productImage.count({ where: { moderationStatus: "PENDING" } }),
    db.serviceRequest.count({
      where: { isDraft: false, status: "PENDING_REVIEW" },
    }),
    db.place.count({ where: { reviewStatus: "PENDING", deletedAt: null } }),
  ]);
  return {
    reports,
    verifications,
    roleChangeRequests,
    payments,
    moderation: portfolioMedia + postMedia + productImages,
    serviceRequests,
    places,
  };
});

export type AdminQueueCounts = Awaited<ReturnType<typeof getAdminQueueCounts>>;
