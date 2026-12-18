import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { upcomingProviderBookingsWhere } from "@/lib/booking-window";

// Owner decision, 18/12/2026: an account holder no longer changes their own
// provider role; only an admin does, and not while the account still owes
// upcoming bookings in the old role (checklist tasks 28 and 29). The routes
// and the service need a database to exercise, so most of these pin the
// shape of each refusal in the source, as the other guard tests here do.
const read = (path: string) => readFileSync(path, "utf8");
const service = read("src/services/role-change-requests.ts");
const fnBody = (start: string) => {
  const from = service.indexOf(start);
  assert.notEqual(from, -1, `missing ${start}`);
  const to = service.indexOf("\nexport ", from + start.length);
  return service.slice(from, to === -1 ? undefined : to);
};

describe("bookings that block a role change", () => {
  const now = new Date("2026-12-18T03:00:00.000Z"); // 10:00 in Vietnam
  const where = upcomingProviderBookingsWhere("u1", "PHOTOGRAPHER", now);

  it("are the ones this account provides, waiting or confirmed", () => {
    assert.equal(where.providerId, "u1");
    assert.deepEqual(where.status, { in: ["PENDING", "CONFIRMED"] });
  });

  it("have not started yet", () => {
    const [notStarted] = where.AND;
    assert.deepEqual(notStarted.OR[0], { startAt: { gte: now } });
    assert.deepEqual(notStarted.OR[1], {
      startAt: null,
      date: { gte: new Date("2026-12-18") },
    });
  });

  it("were made in the old role, or before the role was recorded", () => {
    // A crew-hire child booking names the hired provider's role here, so it
    // counts the same as a customer's booking.
    const [, byRole] = where.AND;
    assert.deepEqual(byRole, {
      OR: [{ recipientRole: "PHOTOGRAPHER" }, { recipientRole: null }],
    });
  });
});

describe("only an admin changes a provider role", () => {
  it("the user's own role routes refuse with 403", () => {
    for (const path of [
      "src/app/api/users/role-change-requests/route.ts",
      "src/app/api/users/roles/[role]/route.ts",
    ]) {
      const route = read(path);
      assert.match(route, /error: "admin_only"/, path);
      assert.match(route, /status: 403/, path);
      assert.doesNotMatch(route, /db\.|createRoleChangeRequest/, path);
    }
  });

  it("adding a role is refused once the account holds a different one, active or not", () => {
    const route = read("src/app/api/users/roles/route.ts");
    const check = route.slice(
      route.indexOf("const existingPaidRole"),
      route.indexOf("status: 403"),
    );
    assert.doesNotMatch(check, /active: true/);
    assert.match(check, /not: requestedPaidRole/);
    assert.match(check, /error: "admin_only"/);
  });

  it("the settings page offers no swap, removal or request", () => {
    const page = read(
      "src/app/(dashboard)/dashboard/settings/roles/roles-settings.tsx",
    );
    assert.doesNotMatch(page, /method: "DELETE"/);
    assert.doesNotMatch(page, /role-change-requests/);
    assert.match(page, /href="\/contact"/);
  });

  it("both admin paths run the one change", () => {
    assert.match(
      fnBody("export async function adminChangeProviderRole"),
      /await changeProviderRole\(/,
    );
    assert.match(
      service,
      /async function applyRoleChangeReview[\s\S]*await changeProviderRole\(/,
    );
    assert.equal(service.match(/tx\.userRole\.delete\(/g)?.length, 1);
    assert.match(
      read("src/app/api/admin/users/[id]/route.ts"),
      /case "change_role"[\s\S]*adminChangeProviderRole\([\s\S]*logAdminAction/,
    );
  });
});

describe("the upcoming-bookings guard", () => {
  const change = service.slice(
    service.indexOf("async function changeProviderRole"),
    service.indexOf("export async function adminChangeProviderRole"),
  );

  it("refuses before anything is deleted", () => {
    const refuse = change.indexOf('"upcoming_bookings", upcoming');
    assert.ok(refuse > 0);
    assert.ok(refuse < change.indexOf("purgeKycDocumentsNow("));
    assert.ok(refuse < change.indexOf("withdrawOffer("));
  });

  it("counts again under the account's lock, before the role goes", () => {
    const lock = change.indexOf("lockInTransaction(tx, `role-change:");
    const recount = change.indexOf('"upcoming_bookings", stillUpcoming');
    const drop = change.indexOf("tx.userRole.delete(");
    assert.ok(lock > 0 && lock < recount && recount < drop);
  });

  it("tells the admin how many bookings are in the way", () => {
    assert.match(service, /upcoming_bookings: "roleChangeUpcomingBookings"/);
    assert.match(service, /count: err\.upcomingBookings/);
    const vi = JSON.parse(read("src/messages/vi.json"));
    assert.match(vi.apiMessages.admin.roleChangeUpcomingBookings, /\{count\}/);
    assert.match(
      vi.accountFlows.admin.userDetail.changeRole.blocked,
      /\{count\}/,
    );
  });

  it("approving a waiting request answers with the same message", () => {
    assert.match(
      read("src/app/api/admin/role-change-requests/[id]/route.ts"),
      /roleChangeErrorMessage\(t, err\)/,
    );
  });
});
