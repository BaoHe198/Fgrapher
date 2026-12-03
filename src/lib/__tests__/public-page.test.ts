import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { hasPublicPage, PUBLIC_PAGE_PROFILES } from "@/lib/public-page";

// A link to someone's page must have a page behind it. Every account has a
// username; only a provider or shop that published has /profile/<username>.
// Found by the sweep of 03/12/2026: a studio's booking with a customer
// offered "Xem hồ sơ", which opened "Không tìm thấy trang".

const read = (path: string) => readFileSync(path, "utf8");

describe("who has a public page", () => {
  const page = { username: "namdang", profiles: [{ id: "p1" }] };

  it("a provider with a published page", () => {
    assert.equal(hasPublicPage(page), true);
  });

  it("not a customer: a username and no page", () => {
    assert.equal(hasPublicPage({ username: "trang", profiles: [] }), false);
  });

  it("not an account without a username", () => {
    assert.equal(hasPublicPage({ ...page, username: null }), false);
  });

  it("not a suspended or deleted account, whose page is taken down", () => {
    assert.equal(hasPublicPage({ ...page, isSuspended: true }), false);
    assert.equal(hasPublicPage({ ...page, deletedAt: new Date() }), false);
  });

  it("the page loads its profiles with the same test", () => {
    assert.deepEqual(Object.keys(PUBLIC_PAGE_PROFILES).sort(), [
      "isPublished",
      "role",
    ]);
    assert.match(
      read("src/services/public-profile.ts"),
      /where: PUBLIC_PAGE_PROFILES,/,
    );
  });
});

describe("a person met in private is linked only if they have a page", () => {
  it("a booking's other party", () => {
    assert.match(
      read("src/services/bookings.ts"),
      /otherPartyHasPublicPage: otherPartyPage !== null/,
    );
    assert.match(
      read(
        "src/app/(dashboard)/dashboard/bookings/[id]/booking-detail-client.tsx",
      ),
      /otherParty\.username && booking\.otherPartyHasPublicPage \? \(/,
    );
  });

  it("the other person in a chat", () => {
    const service = read("src/services/messaging.ts");
    assert.match(service, /where: PUBLIC_PAGE_PROFILES,/);
    assert.match(service, /hasPublicPage: hasPublicPage\(/);
    assert.match(
      read("src/components/messaging/chat-panel.tsx"),
      /otherUser\.username && otherUser\.hasPublicPage \? \(/,
    );
  });

  it("the author of a post or a request in Cộng đồng F", () => {
    assert.match(
      read("src/services/posts.ts"),
      /profiles: PUBLIC_PAGE_PROFILE_SELECT,/,
    );
    for (const path of [
      "src/app/(public)/community/community-feed.tsx",
      "src/app/(public)/community/[postId]/page.tsx",
    ]) {
      const source = read(path);
      assert.ok(source.includes("post.user.hasPublicPage"), path);
      // The username alone says nothing about a page.
      assert.ok(!/post\.user\.username\s*\?/.test(source), path);
    }
  });

  it("your own page, from the account menu", () => {
    // /profile/me forwarded any provider or shop to /profile/<username>,
    // which is not there until the page is published: the camera shop
    // account pressed "Xem hồ sơ công khai" and got "Không tìm thấy trang".
    const source = read("src/app/(public)/profile/me/page.tsx");
    assert.match(source, /profiles: PUBLIC_PAGE_PROFILE_SELECT,/);
    assert.match(source, /if \(user && hasPublicPage\(user\)\) \{/);
    assert.match(source, /"\/dashboard\/my-page"/);
  });

  it("the sender of an offer", () => {
    assert.match(
      read("src/services/service-requests.ts"),
      /profiles: \{ some: PUBLIC_PAGE_PROFILES \}/,
    );
  });
});
