import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { resolvePartyName, resolveSellerName } from "@/lib/party-name";
import { PUBLIC_PAGE_PROFILES } from "@/lib/public-page";

const repoRoot = path.resolve(__dirname, "../../..");
const read = (rel: string) => readFileSync(path.join(repoRoot, rel), "utf8");

const fallback = "Người dùng";

describe("resolvePartyName", () => {
  it("prefers the provider's public display name", () => {
    // The reported bug: profile said "Đi Tìm PhotoBOOK", chat said "Bao He".
    assert.equal(
      resolvePartyName(
        {
          name: "Bao He",
          firstName: "Bao",
          username: "baohe",
          profiles: [{ displayName: "Đi Tìm PhotoBOOK" }],
        },
        fallback,
      ),
      "Đi Tìm PhotoBOOK",
    );
  });

  it("falls back to the first name for someone with no provider profile", () => {
    // A plain customer has no Profile row, so their account name is their
    // only identity — nothing to be out of sync with.
    assert.equal(
      resolvePartyName(
        { name: "Bao He", firstName: "Bao", username: "baohe", profiles: [] },
        fallback,
      ),
      "Bao",
    );
  });

  it("ignores a profile that exists but has no display name set", () => {
    assert.equal(
      resolvePartyName(
        { name: "Bao He", firstName: null, profiles: [{ displayName: null }] },
        fallback,
      ),
      "Bao He",
    );
  });

  it("skips past profiles with no display name to one that has it", () => {
    assert.equal(
      resolvePartyName(
        {
          name: "Bao He",
          firstName: "Bao",
          profiles: [{ displayName: null }, { displayName: "Studio X" }],
        },
        fallback,
      ),
      "Studio X",
    );
  });

  it("prefers the display name for the role involved in a request", () => {
    assert.equal(
      resolvePartyName(
        {
          name: "Google Account Name",
          firstName: "Google",
          profiles: [
            { role: "PHOTOGRAPHER", displayName: "Bao Photography" },
            { role: "VIDEOGRAPHER", displayName: "Bao Films" },
          ],
        },
        fallback,
        "VIDEOGRAPHER",
      ),
      "Bao Films",
    );
  });

  it("treats a missing profiles field the same as none", () => {
    // Callers that never select profiles (older payloads) must still work.
    assert.equal(
      resolvePartyName({ name: "Bao He", firstName: null }, fallback),
      "Bao He",
    );
  });

  it("uses the handle before giving up", () => {
    assert.equal(
      resolvePartyName(
        { name: null, firstName: null, username: "baohe" },
        fallback,
      ),
      "baohe",
    );
  });

  it("falls back when there is nothing at all", () => {
    assert.equal(
      resolvePartyName({ name: null, firstName: null }, fallback),
      fallback,
    );
  });
});

describe("the chat UI has no private copy of the naming rule", () => {
  const consumers = [
    "src/components/messaging/chat-panel.tsx",
    "src/components/messaging/conversation-list.tsx",
  ];

  for (const file of consumers) {
    it(`${file} uses the shared resolver`, () => {
      const src = read(file);
      assert.match(src, /resolvePartyName\(/);
      // Each of these used to define its own `firstName ?? name` helper,
      // which is how they drifted from the profile page in the first place.
      assert.doesNotMatch(src, /function partyName\(/);
    });
  }

  it("the server sends the display name the resolver needs", () => {
    const src = read("src/services/messaging.ts");
    assert.match(src, /profiles:\s*\{[\s\S]{0,200}displayName:\s*true/);
    // Published pages only: the rule every link to a public page shares
    // (lib/public-page.ts), so an unpublished page names no one either.
    assert.match(src, /profiles:\s*\{\s*where: PUBLIC_PAGE_PROFILES,/);
    assert.equal(PUBLIC_PAGE_PROFILES.isPublished, true);
  });
});

describe("service requests use the same public naming rule", () => {
  it("shows the request owner's profile name to providers", () => {
    const page = read(
      "src/app/(dashboard)/dashboard/opportunities/[id]/page.tsx",
    );
    const service = read("src/services/request-offers.ts");
    assert.match(page, /resolvePartyName\(request\.customer/);
    assert.match(service, /customer:[\s\S]{0,500}profiles:/);
    assert.match(service, /profiles:[\s\S]{0,200}isPublished:\s*true/);
  });

  it("shows each offer provider's display name for the requested role", () => {
    const page = read("src/app/(dashboard)/dashboard/requests/[id]/page.tsx");
    const service = read("src/services/service-requests.ts");
    assert.match(
      page,
      /resolvePartyName\(offer\.provider,\s*"",\s*request\.role\)/,
    );
    assert.match(service, /provider:[\s\S]{0,500}profiles:/);
  });

  it("shows the request owner's profile name on the browse list", () => {
    const client = read("src/app/(public)/requests/browse-requests-client.tsx");
    const service = read("src/services/service-requests.ts");
    assert.match(client, /request\.customerDisplayName/);
    assert.match(service, /customerDisplayName:\s*resolvePartyName\(customer/);
  });
});

describe("Chợ F names a seller the way the profile and chat do", () => {
  it("prefers the display name over the shop-name field and personal name", () => {
    assert.equal(
      resolveSellerName(
        {
          name: "Bao He",
          firstName: "Bao",
          profiles: [{ displayName: "Minh Anh Camera", shopName: "MA Cam" }],
        },
        fallback,
      ),
      "Minh Anh Camera",
    );
  });

  it("falls back to the shop-name field, then the personal name", () => {
    assert.equal(
      resolveSellerName(
        {
          name: "Bao He",
          firstName: "Bao",
          profiles: [{ displayName: null, shopName: "MA Cam" }],
        },
        fallback,
      ),
      "MA Cam",
    );
    assert.equal(
      resolveSellerName({ name: "Bao He", firstName: "Bao" }, fallback),
      "Bao",
    );
  });

  const surfaces = [
    "src/components/cards/product-card.tsx",
    "src/app/(public)/shop/[productId]/page.tsx",
    "src/components/cart/cart-utils.ts",
    "src/app/(dashboard)/dashboard/orders/[id]/order-detail-content.tsx",
  ];
  for (const file of surfaces) {
    it(`${file} uses the shared seller resolver`, () => {
      const src = read(file);
      assert.match(src, /resolveSellerName\(/);
      // The seller side only: a buyer still goes by their own name.
      assert.doesNotMatch(src, /(shop|user)\.firstName \?\?/);
    });
  }

  it("the list and the orders select the name the resolver needs", () => {
    assert.match(
      read("src/services/marketplace.ts"),
      /profiles: SELLER_NAME_PROFILE/,
    );
    assert.match(
      read("src/services/orders.ts"),
      /profiles: SELLER_NAME_PROFILE/,
    );
  });
});
