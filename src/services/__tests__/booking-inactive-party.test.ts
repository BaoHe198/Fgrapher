import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

// A booking outlives the accounts on it. When the other side's account is
// deleted or suspended, the booking page must stop offering "Nhắn tin" and
// stop showing "Đã xác minh" for them. The checks read the source: the
// service needs a database and the page a browser.

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), file), "utf8");

const service = read("src/services/bookings.ts");
const page = read(
  "src/app/(dashboard)/dashboard/bookings/[id]/booking-detail-client.tsx",
);

describe("booking page and an inactive other party", () => {
  it("the service works out the flag from deletedAt and isSuspended", () => {
    assert.match(
      service,
      /otherPartyInactive =\s*otherParty\.deletedAt !== null \|\| otherParty\.isSuspended/,
    );
  });

  it("the account-state columns themselves are not sent to the page", () => {
    assert.match(service, /withoutAccountState\(booking\.customer\)/);
    assert.match(service, /withoutAccountState\(booking\.provider\)/);
  });

  it("no Zalo link for an inactive provider", () => {
    assert.match(
      service,
      /providerZaloUrl:\s*providerContact\?\.zaloUrl && !otherPartyInactive/,
    );
  });

  it("every message button on the page is behind the flag", () => {
    const links = page.match(/messages\?to=\$\{otherParty\.id\}/g) ?? [];
    const guards =
      page.match(/booking\.otherPartyInactive \? null : \(/g) ?? [];
    assert.ok(links.length > 0);
    assert.equal(guards.length, links.length);
  });

  it("the verified badge and the note follow the flag", () => {
    assert.match(page, /!booking\.otherPartyInactive \? \(\s*<Badge/);
    assert.match(page, /t\("otherParty\.inactive"\)/);
  });
});
