import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// A model accepts the content guidelines before the role is theirs. Sign-up
// has always asked; the two other ways into the role (adding it in
// settings, an approved role change) never did, and paying for it was a
// third. Each must refuse without the acceptance and record when it was
// given. Since 18/12/2026 nobody asks for a role change any more (only an
// admin changes a role); a request sent before then still carries its
// acceptance into the approval.
const read = (path: string) => readFileSync(path, "utf8");

describe("every way into the MODEL role asks for the content guidelines", () => {
  it("adding the role in settings", () => {
    const route = read("src/app/api/users/roles/route.ts");
    assert.match(route, /parsed\.data\.acceptedContentGuidelines !== true/);
    assert.match(route, /error: "guidelines_required"/);
    assert.match(route, /contentGuidelinesAcceptedAt: new Date\(\)/);
  });

  it("approving a request sent before only admins changed roles", () => {
    const service = read("src/services/role-change-requests.ts");
    assert.match(service, /guidelinesAcceptedAt: request\.createdAt/);
    assert.match(
      service,
      /toRole === "MODEL" && guidelinesAcceptedAt\s*\?\s*\{ contentGuidelinesAcceptedAt: guidelinesAcceptedAt \}/,
    );
  });

  it("paying only ever renews a role the account already has", () => {
    assert.match(
      read("src/services/payments.ts"),
      /PaymentError\("role_not_held"\)/,
    );
  });

  it("the settings page never sends the acceptance pre-ticked", () => {
    const page = read(
      "src/app/(dashboard)/dashboard/settings/roles/roles-settings.tsx",
    );
    assert.match(
      page,
      /\[modelGuidelinesAccepted, setModelGuidelinesAccepted\] = useState\(false\)/,
    );
    assert.match(page, /role === "MODEL" && !modelGuidelinesAccepted/);
  });
});
