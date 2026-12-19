import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { subscriptionEndedCopy } from "@/lib/email/templates";
import { isAnyPaymentMethodEnabled } from "@/lib/features";
import {
  FREE_PLAN,
  FREE_PLAN_REMINDER_DAYS_BEFORE,
  FREE_PLAN_TERM_MONTHS,
  freePlanReminderDue,
  freePlanReminderKey,
  freePlanTermEnd,
  renewsAutomatically,
  rolesEligibleForFreePlan,
} from "@/lib/payments/free-plan";

const ALL_OFF = {
  billingEnabled: false,
  momoEnabled: false,
  zalopayEnabled: false,
  bankTransferEnabled: false,
};
const DAY_MS = 24 * 60 * 60 * 1000;

const repoRoot = path.resolve(__dirname, "../../..");
const read = (relativePath: string) =>
  readFileSync(path.join(repoRoot, relativePath), "utf8");

describe("isAnyPaymentMethodEnabled", () => {
  it("is false with every method off — production today", () => {
    assert.equal(isAnyPaymentMethodEnabled(ALL_OFF), false);
  });

  it("is true as soon as any one method is on", () => {
    for (const flag of [
      "momoEnabled",
      "zalopayEnabled",
      "bankTransferEnabled",
      "billingEnabled",
    ] as const) {
      assert.equal(
        isAnyPaymentMethodEnabled({ ...ALL_OFF, [flag]: true }),
        true,
        `${flag} alone must count`,
      );
    }
  });

  it("defaults to the real flags, all off in the test env", () => {
    assert.equal(isAnyPaymentMethodEnabled(), false);
  });
});

describe("free plan auto-renewal", () => {
  it("renews a local free plan while every payment method is off", () => {
    assert.equal(
      renewsAutomatically(
        { plan: FREE_PLAN, stripeSubscriptionId: null },
        false,
      ),
      true,
    );
  });

  it("stops renewing once any payment method is switched on", () => {
    assert.equal(
      renewsAutomatically(
        { plan: FREE_PLAN, stripeSubscriptionId: null },
        true,
      ),
      false,
    );
  });

  // A plan paid through MoMo/ZaloPay/bank transfer, or one an admin set
  // with a deliberate end date, must still end when it says it does.
  it("never renews a plan that is not the free plan", () => {
    for (const plan of ["PRO", "STUDIO", "PHOTOGRAPHER", null]) {
      assert.equal(
        renewsAutomatically({ plan, stripeSubscriptionId: null }, false),
        false,
        `plan ${plan} must not renew itself`,
      );
    }
  });

  it("leaves a Stripe subscription's lifecycle to Stripe", () => {
    assert.equal(
      renewsAutomatically(
        { plan: FREE_PLAN, stripeSubscriptionId: "sub_123" },
        false,
      ),
      false,
    );
  });

  it("gives each term the same length as the signup term", () => {
    const from = new Date("2026-09-24T00:00:00.000Z");
    const end = freePlanTermEnd(from);
    const months =
      (end.getUTCFullYear() - from.getUTCFullYear()) * 12 +
      (end.getUTCMonth() - from.getUTCMonth());
    assert.equal(months, FREE_PLAN_TERM_MONTHS);
    assert.equal(
      from.toISOString(),
      "2026-09-24T00:00:00.000Z",
      "input untouched",
    );
  });

  // The rule lives in one module but acts in four places; a regression in
  // any one of them strands providers again. Pin the wiring, not just the
  // predicate.
  it("is wired into every place a free plan can lapse", () => {
    assert.match(
      read("src/lib/auth-helpers.ts"),
      /renewsAutomatically\(subscription, isAnyPaymentMethodEnabled\(\)\)/,
      "paid-role checks must treat a self-renewing plan as usable",
    );
    const payments = read("src/services/payments.ts");
    assert.match(payments, /plan: FREE_PLAN/, "the cron must renew free plans");
    assert.match(payments, /freePlanTermEnd\(now\)/);
    assert.match(
      payments,
      /if \(!isAnyPaymentMethodEnabled\(\)\) \{\s+await db\.subscription\.updateMany/,
      "the renewal must stop once any payment method is on, not on Stripe's flag",
    );
    assert.doesNotMatch(
      payments,
      /features\.billingEnabled/,
      "no free-plan decision may hang off Stripe's flag alone",
    );
    assert.match(
      read("src/services/subscription.ts"),
      /plan: FREE_PLAN, expiresAt/,
      "signup must assign the same plan name the renewal looks for",
    );
    assert.match(
      read("src/services/admin.ts"),
      /isAnyPaymentMethodEnabled\(\) \? \{\} : \{ NOT: \{ plan: FREE_PLAN \} \}/,
      "self-renewing plans are not an admin alert",
    );
  });
});

describe("free plan ending reminder", () => {
  const now = new Date("2026-12-18T02:00:00.000Z");
  const endingIn = (days: number) => new Date(now.getTime() + days * DAY_MS);
  const freePlan = (currentPeriodEnd: Date | null) => ({
    plan: FREE_PLAN,
    stripeSubscriptionId: null,
    currentPeriodEnd,
  });

  it("is never due while every payment method is off", () => {
    assert.equal(freePlanReminderDue(freePlan(endingIn(7)), now, false), false);
    assert.equal(freePlanReminderDue(freePlan(endingIn(1)), now, false), false);
  });

  it(`is due within the last ${FREE_PLAN_REMINDER_DAYS_BEFORE} days once payments are on`, () => {
    assert.equal(FREE_PLAN_REMINDER_DAYS_BEFORE, 7);
    assert.equal(freePlanReminderDue(freePlan(endingIn(7)), now, true), true);
    // Switched on with a plan already in its last week: still told.
    assert.equal(freePlanReminderDue(freePlan(endingIn(2)), now, true), true);
  });

  it("is not due earlier than that, or after the plan has ended", () => {
    assert.equal(freePlanReminderDue(freePlan(endingIn(8)), now, true), false);
    assert.equal(freePlanReminderDue(freePlan(endingIn(-1)), now, true), false);
    assert.equal(freePlanReminderDue(freePlan(null), now, true), false);
  });

  it("only concerns local free plans", () => {
    assert.equal(
      freePlanReminderDue(
        {
          plan: "PRO",
          stripeSubscriptionId: null,
          currentPeriodEnd: endingIn(5),
        },
        now,
        true,
      ),
      false,
    );
    assert.equal(
      freePlanReminderDue(
        {
          plan: FREE_PLAN,
          stripeSubscriptionId: "sub_1",
          currentPeriodEnd: endingIn(5),
        },
        now,
        true,
      ),
      false,
    );
  });

  // The cron finds the same plan every day of its last week; one key per
  // plan per term end is what turns that into one message.
  it("has one key per plan per term end", () => {
    const end = endingIn(7);
    const first = freePlanReminderKey({ id: "sub_a", currentPeriodEnd: end });
    const nextDay = freePlanReminderKey({
      id: "sub_a",
      currentPeriodEnd: new Date(end),
    });
    assert.equal(first, nextDay);
    assert.notEqual(
      first,
      freePlanReminderKey({ id: "sub_b", currentPeriodEnd: end }),
    );
    assert.notEqual(
      first,
      freePlanReminderKey({ id: "sub_a", currentPeriodEnd: endingIn(372) }),
      "a later term is reminded again",
    );
  });

  it("is sent once: already-notified plans are skipped and the email is deduped", () => {
    const payments = read("src/services/payments.ts");
    assert.match(payments, /alreadySent\.has\(key\)/);
    assert.match(payments, /notificationId: key/);
    assert.match(payments, /dedupe: \[key\]/);
    // ...and the three-day reminder leaves free plans out entirely, so the
    // same term end is not announced twice.
    assert.match(
      payments,
      /OR: \[\{ plan: null \}, \{ plan: \{ not: FREE_PLAN \} \}\]/,
    );
  });

  it("has copy in both languages", () => {
    for (const file of ["src/messages/vi.json", "src/messages/en.json"]) {
      const messages = JSON.parse(read(file));
      const copy = messages.libServices.email.freePlanEnding;
      for (const key of ["subject", "heading", "body", "cta"]) {
        assert.ok(copy?.[key], `${file} freePlanEnding.${key}`);
      }
      assert.match(copy.body, /\{periodEndLabel\}/);
    }
  });
});

describe("free plan grants once payments are on", () => {
  it("grants every role while payments are off, as before", () => {
    assert.deepEqual(
      rolesEligibleForFreePlan(["STUDIO"], new Set(["STUDIO"]), false),
      ["STUDIO"],
    );
  });

  it("does not hand a second free plan to a role that already had one", () => {
    assert.deepEqual(
      rolesEligibleForFreePlan(["STUDIO"], new Set(["STUDIO"]), true),
      [],
    );
  });

  it("still starts a role that never had a plan", () => {
    assert.deepEqual(
      rolesEligibleForFreePlan(["PHOTOGRAPHER"], new Set<string>(), true),
      ["PHOTOGRAPHER"],
    );
  });
});

// Checklist task 39 (19/12/2026): the "plan ended" message has to match
// what the billing page says. With every payment method off the page says
// "contact support", so the email does too; a free plan that ran out reads
// as the free period ending; neither calls a plan "Fgrapher Pro".
describe("plan ended wording", () => {
  const key = (k: string) => k;

  it("picks the support wording, the free wording or the paid wording", () => {
    assert.equal(
      subscriptionEndedCopy(key, "contact").body,
      "subscriptionEnded.contactBody",
    );
    assert.equal(
      subscriptionEndedCopy(key, "contact").cta,
      "subscriptionEnded.contactCta",
    );
    assert.equal(
      subscriptionEndedCopy(key, "free").heading,
      "subscriptionEnded.freeHeading",
    );
    assert.equal(
      subscriptionEndedCopy(key, "paid").body,
      "subscriptionEnded.body",
    );
  });

  it("has every variant in both languages and never says Pro", () => {
    for (const file of ["src/messages/vi.json", "src/messages/en.json"]) {
      const copy = JSON.parse(read(file)).libServices.email.subscriptionEnded;
      for (const k of [
        "heading",
        "body",
        "cta",
        "freeHeading",
        "freeBody",
        "contactBody",
        "contactCta",
      ]) {
        assert.ok(copy?.[k], `${file} subscriptionEnded.${k}`);
        assert.doesNotMatch(copy[k], /\bPro\b/, `${file} ${k}`);
      }
    }
  });

  it("the expiry cron sends support wording while nothing can be paid", () => {
    const source = read("src/services/payments.ts");
    assert.match(source, /!isAnyPaymentMethodEnabled\(\)\s*\?\s*"contact"/);
    assert.match(source, /variant === "contact" \? contactUrl\(\)/);
  });
});
