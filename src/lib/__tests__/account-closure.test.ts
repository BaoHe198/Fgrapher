import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  CLOSED_ACCOUNT_RETENTION_DAYS,
  accountClosureState,
  anonymisedEmailFor,
  closedAccountCutoff,
  closedAccountErasureDate,
  closedAccountsDueWhere,
  isDueForAutoErasure,
  restoreBlockReason,
} from "@/lib/account/closure";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-18T03:00:00.000Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY_MS);

const closed = (days: number) => ({
  id: "u1",
  email: "an@example.com",
  deletedAt: daysAgo(days),
});
const anonymised = (days: number) => ({
  id: "u1",
  email: anonymisedEmailFor("u1"),
  deletedAt: daysAgo(days),
});
const noRequest = { hasOpenDeletionRequest: false };

describe("closed-account retention window", () => {
  it("is 30 days, by the owner's decision of 18/12/2026", () => {
    assert.equal(CLOSED_ACCOUNT_RETENTION_DAYS, 30);
    assert.equal(
      closedAccountErasureDate(daysAgo(0)).getTime() - NOW.getTime(),
      30 * DAY_MS,
    );
    assert.equal(closedAccountCutoff(NOW).getTime(), daysAgo(30).getTime());
  });

  it("tells live, closed and anonymised accounts apart", () => {
    assert.equal(
      accountClosureState({ email: "an@example.com", deletedAt: null }),
      "active",
    );
    assert.equal(accountClosureState(closed(1)), "closed");
    assert.equal(accountClosureState(anonymised(1)), "anonymised");
  });
});

describe("restoring a closed account", () => {
  it("is allowed within the window", () => {
    assert.equal(restoreBlockReason(closed(0), noRequest, NOW), null);
    assert.equal(restoreBlockReason(closed(29.9), noRequest, NOW), null);
  });

  it("is refused once the window has passed, even before the cron ran", () => {
    assert.equal(
      restoreBlockReason(closed(30), noRequest, NOW),
      "window_passed",
    );
    assert.equal(
      restoreBlockReason(closed(45), noRequest, NOW),
      "window_passed",
    );
  });

  it("is refused for an anonymised or a live account", () => {
    assert.equal(
      restoreBlockReason(anonymised(1), noRequest, NOW),
      "anonymised",
    );
    assert.equal(
      restoreBlockReason(
        { email: "an@example.com", deletedAt: null },
        noRequest,
        NOW,
      ),
      "not_closed",
    );
  });

  it("is refused while the owner's own deletion request is open", () => {
    assert.equal(
      restoreBlockReason(closed(2), { hasOpenDeletionRequest: true }, NOW),
      "deletion_requested",
    );
  });
});

describe("automatic erasure after the window", () => {
  it("picks closed accounts at or past 30 days only", () => {
    assert.equal(isDueForAutoErasure(closed(29.9), NOW), false);
    assert.equal(isDueForAutoErasure(closed(30), NOW), true);
    assert.equal(isDueForAutoErasure(closed(400), NOW), true);
  });

  it("never picks a live or an already-anonymised account", () => {
    assert.equal(
      isDueForAutoErasure({ email: "an@example.com", deletedAt: null }, NOW),
      false,
    );
    assert.equal(isDueForAutoErasure(anonymised(400), NOW), false);
  });

  it("never overlaps with restore: every account is one or the other", () => {
    for (const days of [0, 1, 15, 29, 29.999, 30, 30.001, 31, 90]) {
      const account = closed(days);
      const restorable = restoreBlockReason(account, noRequest, NOW) === null;
      assert.notEqual(restorable, isDueForAutoErasure(account, NOW), `${days}`);
    }
  });

  it("queries the same rule it states", () => {
    const where = closedAccountsDueWhere(NOW);
    assert.deepEqual(where.deletedAt, { lte: closedAccountCutoff(NOW) });
    assert.deepEqual(where.NOT, {
      email: { endsWith: "@fgrapher.invalid" },
    });
    assert.ok(anonymisedEmailFor("abc").endsWith("@fgrapher.invalid"));
  });
});

describe("where the rules are applied", () => {
  it("erases through processDeletion with a DataRequest, from a cron behind CRON_SECRET", () => {
    const route = readFileSync(
      "src/app/api/cron/purge-kyc-documents/route.ts",
      "utf8",
    );
    assert.ok(
      route.indexOf("requireCronSecret(request)") <
        route.indexOf("eraseExpiredClosedAccounts()"),
    );
    const service = readFileSync("src/services/closed-accounts.ts", "utf8");
    const erase = service.slice(
      service.indexOf("export async function eraseExpiredClosedAccounts("),
    );
    assert.match(erase, /closedAccountsDueWhere\(now\)/);
    assert.match(erase, /requestDeletion\(user\.id\)/);
    assert.match(erase, /processDeletion\(user\.id, request\.id\)/);
    assert.match(erase, /action: "ACCOUNT_AUTO_ERASED"/);
  });

  it("restores only through the shared rule, and records it", () => {
    const service = readFileSync("src/services/closed-accounts.ts", "utf8");
    const restore = service.slice(
      service.indexOf("export async function restoreClosedAccount("),
      service.indexOf("const ERASURE_BATCH"),
    );
    assert.match(restore, /restoreBlockReason\(/);
    assert.match(restore, /gt: closedAccountCutoff\(now\)/);
    assert.match(restore, /action: "ACCOUNT_RESTORED"/);
    assert.match(restore, /sendEmail\(\{/);
    const route = readFileSync("src/app/api/admin/users/[id]/route.ts", "utf8");
    assert.match(route, /case "restore":/);
    assert.match(route, /logAdminAction\(/);
  });

  it("does not restart the countdown when a closed account is closed again", () => {
    const admin = readFileSync("src/services/admin.ts", "utf8");
    const soft = admin.slice(
      admin.indexOf("export async function softDeleteAdminUser("),
    );
    assert.match(soft, /where: \{ id: userId, deletedAt: null \}/);
  });
});
