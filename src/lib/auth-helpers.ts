import { loadAccountStatus } from "@/lib/account/session-status";
import { createHash, timingSafeEqual } from "node:crypto";
import type { Role } from "@prisma/client";
import type { Session } from "next-auth";
import { getTranslations } from "next-intl/server";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { PAID_ROLES } from "@/lib/constants";
import { isAnyPaymentMethodEnabled } from "@/lib/features";
import { renewsAutomatically } from "@/lib/payments/free-plan";

export { loadAccountStatus };

export class AuthError extends Error {
  constructor(
    message: string,
    public status: 401 | 403,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export async function requireAuth() {
  const session = await auth();
  if (!session?.user) {
    const t = await getTranslations("libServices.auth");
    throw new AuthError(t("unauthorized"), 401);
  }

  const user = await loadAccountStatus(session.user.id);
  if (
    !user ||
    user.isSuspended ||
    user.deletedAt ||
    user.sessionVersion !== session.user.sessionVersion
  ) {
    const t = await getTranslations("libServices.auth");
    throw new AuthError(t("unauthorized"), 401);
  }

  return session;
}

/**
 * requireAuth() for a Server Component page that reads private data itself:
 * the session, or null where requireAuth() would refuse.
 *
 * A page must not read someone's data for an account the layout is turning
 * away, and must not depend on the layout having run first. On null the page
 * renders nothing; the layout around it is what shows the sign-in redirect
 * or the suspended-account notice. Within one render this adds no query —
 * the layout's own check already loaded the account status.
 */
export async function sessionForPage() {
  try {
    return await requireAuth();
  } catch (err) {
    if (err instanceof AuthError) return null;
    throw err;
  }
}

/**
 * What a Route Handler's JSON body would hand the browser. A Server
 * Component uses it to pass a service's result to a Client Component as
 * initial data in exactly the shape that component gets from the API later
 * (dates as strings, undefined dropped).
 */
export function asApiJson<T>(value: unknown): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// Every /api/cron/** route calls this first. The three call sites used to
// each inline `if (process.env.CRON_SECRET && authHeader !== ...)` — which
// fails OPEN (skips the check entirely) whenever CRON_SECRET is unset, so
// a misconfigured deployment (the var never set on Vercel) would leave
// every cron route, including the one that deletes KYC documents, publicly
// callable with no credential at all. This fails CLOSED instead outside
// local development: an unset secret in staging/production is treated as
// a misconfiguration, not an invitation.
export function requireCronSecret(request: Request) {
  const authHeader = request.headers.get("authorization");
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    if (process.env.NODE_ENV === "development") return;
    throw new AuthError("CRON_SECRET is not configured", 401);
  }

  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(authHeader ?? ""), digest(`Bearer ${secret}`))) {
    throw new AuthError("Unauthorized", 401);
  }
}

export async function requireRole(userId: string, role: Role) {
  const userRole = await db.userRole.findUnique({
    where: { userId_role: { userId, role } },
  });
  if (!userRole?.active) {
    const t = await getTranslations("libServices.auth");
    throw new AuthError(t("missingRole", { role }), 403);
  }
  return userRole;
}

// A subscription grants access when it's ACTIVE/TRIALING *and not past its
// own currentPeriodEnd*, or PAST_DUE but still inside its grace period
// (payment failed, but the role stays fully usable until graceEndsAt so a
// card hiccup doesn't instantly take a provider's profile offline).
//
// The currentPeriodEnd check matters most for the local payment rails
// (MoMo/ZaloPay/bank transfer, src/services/payments.ts) and manually
// assigned plans (assignManualPlan) — nothing ever flips their status
// away from ACTIVE on its own (Stripe subscriptions get that from
// webhooks; these don't), so without this a plan that's genuinely
// expired keeps granting access forever. currentPeriodEnd null is
// treated as still-usable — defensive only, a real Subscription row
// always has one; this predicate shouldn't be the thing that breaks if
// that assumption is ever wrong.
//
// A free plan that renews itself (lib/payments/free-plan.ts) is usable past its
// period end too: the daily cron is what moves the date forward, and
// without this every paid-role check refused the provider for the hours in
// between — the studio seen on 24/09 couldn't create an album for exactly
// that reason.
export function isSubscriptionUsable(subscription: {
  status: string;
  plan: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: Date | null;
  graceEndsAt: Date | null;
}) {
  if (subscription.status === "ACTIVE" || subscription.status === "TRIALING") {
    return (
      renewsAutomatically(subscription, isAnyPaymentMethodEnabled()) ||
      !subscription.currentPeriodEnd ||
      subscription.currentPeriodEnd > new Date()
    );
  }
  if (subscription.status === "PAST_DUE" && subscription.graceEndsAt) {
    return subscription.graceEndsAt > new Date();
  }
  return false;
}

export async function requireActiveSubscription(userId: string, role: Role) {
  const userRole = await requireRole(userId, role);

  const subscription = await db.subscription.findUnique({
    where: { userRoleId: userRole.id },
  });
  if (!subscription || !isSubscriptionUsable(subscription)) {
    const t = await getTranslations("libServices.auth");
    throw new AuthError(t("activeSubscriptionRequired", { role }), 403);
  }
  return subscription;
}

// Checks the session's already-loaded active roles (no DB call) — for gates
// like "any paid role", not tied to a specific subscription. Used where a
// subscription check isn't warranted (e.g. viewing your own inactive-role
// settings) or as a fast pre-check before the DB-backed subscription checks.
// Synchronous by design (checks the already-loaded session, no DB call) —
// can't call the async getTranslations() here, so this one keeps an
// English fallback message. Callers with a translated `t` instance can
// catch AuthError and re-map its message; none currently do, so this is
// left as-is rather than forcing an awkward refactor.
// TODO(i18n): requireAnyRole's thrown message stays English-only until a
// caller wires through a translated re-map, since this function can't be
// made async without changing every call site's signature.
export function requireAnyRole(session: Session, roles: Role[]) {
  const hasRole = session.user.roles.some((role) => roles.includes(role));
  if (!hasRole) {
    throw new AuthError(
      `Missing one of the required roles: ${roles.join(", ")}`,
      403,
    );
  }
}

export async function requirePaidRole(userId: string) {
  const userRoles = await db.userRole.findMany({
    where: { userId, active: true, role: { in: PAID_ROLES } },
    include: { subscription: true },
  });

  const active = userRoles.find(
    (ur) => ur.subscription && isSubscriptionUsable(ur.subscription),
  );
  if (!active) {
    const t = await getTranslations("libServices.auth");
    throw new AuthError(t("paidRoleRequired"), 403);
  }
  return active;
}
