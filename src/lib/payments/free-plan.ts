/**
 * The free plan providers get while nobody can pay.
 *
 * With every payment method off there is nothing to pay and no way to pay
 * it, so a free plan that ran out after its twelve months stranded the
 * provider: the daily expiry cron deactivated their role and unpublished
 * their profile, and every paid-role check refused them in the meantime,
 * with no renewal path anywhere in the product. Project owner, 24/09/2026:
 * while that is so, the free plan renews itself.
 *
 * Project owner, 18/12/2026: the moment any payment method is on (MoMo,
 * ZaloPay or bank transfer — isAnyPaymentMethodEnabled() in lib/features.ts),
 * free plans stop renewing. Each runs to the end of the term it is in, the
 * holder is reminded FREE_PLAN_REMINDER_DAYS_BEFORE days ahead, and then it
 * expires through the ordinary expiry cron like any other plan. This used to
 * hang off BILLING_ENABLED, which is Stripe's flag and never goes on, so a
 * domestic gateway would have shown pay buttons nobody ever had to press.
 *
 * Deliberately narrow:
 *  - only plan === "FREE" — a plan paid through MoMo, ZaloPay or a bank
 *    transfer, or one an admin assigned with a chosen end date, still ends
 *    when it says it does;
 *  - only local plans — a Stripe subscription's lifecycle is Stripe's.
 */
export const FREE_PLAN = "FREE";

/** Length of one free-plan term, at signup and at each renewal. */
export const FREE_PLAN_TERM_MONTHS = 12;

/** How long before a free plan's last day its holder is told it is ending. */
export const FREE_PLAN_REMINDER_DAYS_BEFORE = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

interface PlanIdentity {
  plan: string | null;
  stripeSubscriptionId?: string | null;
}

function isLocalFreePlan(subscription: PlanIdentity) {
  return subscription.plan === FREE_PLAN && !subscription.stripeSubscriptionId;
}

/**
 * `paymentsEnabled` is isAnyPaymentMethodEnabled() — passed in rather than
 * read here so this module stays free of env and easy to test.
 */
export function renewsAutomatically(
  subscription: PlanIdentity,
  paymentsEnabled: boolean,
) {
  return !paymentsEnabled && isLocalFreePlan(subscription);
}

/**
 * Whether a free plan's "your free period is ending" reminder is due now:
 * payments are on (otherwise it renews and nothing is ending), and its term
 * ends within the next FREE_PLAN_REMINDER_DAYS_BEFORE days.
 *
 * A window, not a single day, so a plan already inside the last week when a
 * payment method is switched on is still told before it lapses. The cron
 * runs daily and keeps finding the same plan for a week; freePlanReminderKey
 * is what makes that one message.
 */
export function freePlanReminderDue(
  subscription: PlanIdentity & { currentPeriodEnd: Date | null },
  now: Date,
  paymentsEnabled: boolean,
) {
  const end = subscription.currentPeriodEnd;
  if (!paymentsEnabled || !end || !isLocalFreePlan(subscription)) return false;
  return (
    end > now &&
    end.getTime() - now.getTime() <= FREE_PLAN_REMINDER_DAYS_BEFORE * DAY_MS
  );
}

/**
 * One reminder per plan per term end: the in-app notification id and the
 * email's dedupe identity both come from this, so a second run — the next
 * day's, or a retried one — finds it already sent.
 */
export function freePlanReminderKey(subscription: {
  id: string;
  currentPeriodEnd: Date;
}) {
  const periodKey = subscription.currentPeriodEnd.toISOString().slice(0, 10);
  return `free-plan-ending-${subscription.id}-${periodKey}`;
}

/**
 * Which of `roles` may be handed a free plan. While nobody can pay, all of
 * them, as before. Once payments are on, only a role that has never had a
 * plan: otherwise a provider whose free year had run out could add the
 * same role again (/api/users/roles) and be given another year, and the
 * free plan would never end after all.
 */
export function rolesEligibleForFreePlan<R extends string>(
  roles: readonly R[],
  rolesWithPlan: ReadonlySet<R>,
  paymentsEnabled: boolean,
) {
  if (!paymentsEnabled) return [...roles];
  return roles.filter((role) => !rolesWithPlan.has(role));
}

/** End of a free-plan term starting at `from`. */
export function freePlanTermEnd(from: Date) {
  const end = new Date(from);
  end.setMonth(end.getMonth() + FREE_PLAN_TERM_MONTHS);
  return end;
}
