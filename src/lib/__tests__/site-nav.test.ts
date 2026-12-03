import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { ROLE_SLUGS } from "@/lib/constants";
import { isSiteLinkActive } from "@/lib/site-nav";

// The header's links, as web-nav.tsx lists them.
const HEADER = [
  "/browse",
  "/fmap",
  "/dia-diem",
  "/requests",
  "/shop",
  "/community",
  "/about",
  "/pricing",
  "/dashboard",
];
const marked = (pathname: string) =>
  HEADER.filter((href) => isSiteLinkActive(href, pathname));

// Owner's screenshots, 02/12/2026: on a province's photo spots no tab was
// marked, and "Bảng điều khiển" — always drawn dark — looked selected.
describe("a header section owns the pages under it", () => {
  it("a province's photo spots, and one spot, are in Địa điểm chụp", () => {
    assert.deepEqual(marked("/dia-diem"), ["/dia-diem"]);
    assert.deepEqual(marked("/dia-diem/tp-ho-chi-minh"), ["/dia-diem"]);
    assert.deepEqual(marked("/dia-diem/tp-ho-chi-minh/ho-con-rua"), [
      "/dia-diem",
    ]);
  });

  it("the other sections keep their sub-pages too", () => {
    assert.deepEqual(marked("/requests/new"), ["/requests"]);
    assert.deepEqual(marked("/shop/abc123"), ["/shop"]);
    assert.deepEqual(marked("/community/post1"), ["/community"]);
    assert.deepEqual(marked("/dashboard/bookings/b1"), ["/dashboard"]);
    assert.deepEqual(marked("/dashboard/settings/roles"), ["/dashboard"]);
  });

  it("pages that live elsewhere but belong to a section", () => {
    // The basket and paying are steps of shopping in Chợ F.
    assert.deepEqual(marked("/cart"), ["/shop"]);
    assert.deepEqual(marked("/checkout/success"), ["/shop"]);
    // Two dashboard pages at the top level.
    assert.deepEqual(marked("/saved"), ["/dashboard"]);
    assert.deepEqual(marked("/moodboard"), ["/dashboard"]);
    // "Nhiếp ảnh gia tại <tỉnh>" is the search list as a page.
    for (const slug of Object.values(ROLE_SLUGS)) {
      assert.deepEqual(marked(`/${slug}/tp-ho-chi-minh`), ["/browse"]);
    }
  });

  it("a query string on the link or a page with none changes nothing", () => {
    assert.equal(isSiteLinkActive("/fmap?layer=places", "/fmap"), true);
    assert.equal(isSiteLinkActive("/dia-diem#latest", "/dia-diem"), true);
  });
});

describe("and nothing else", () => {
  it("matches whole path segments, not the first letters", () => {
    assert.equal(isSiteLinkActive("/shop", "/shopping"), false);
    assert.equal(isSiteLinkActive("/about", "/about-us"), false);
    assert.equal(isSiteLinkActive("/dashboard", "/dashboards"), false);
    assert.equal(isSiteLinkActive("/requests", "/requests-archive"), false);
  });

  it("never marks two sections at once", () => {
    for (const pathname of [
      "/",
      "/browse",
      "/fmap",
      "/dia-diem/ha-noi",
      "/requests/new",
      "/dashboard/requests",
      "/dashboard/places",
      "/shop/x",
      "/cart",
      "/photographer/ha-noi",
      "/profile/someone",
      "/pricing",
    ]) {
      assert.ok(marked(pathname).length <= 1, pathname);
    }
  });

  it("pages with no section mark none", () => {
    for (const pathname of [
      "/",
      "/profile/someone",
      "/p/someone",
      "/booking/provider1",
      "/help",
      "/terms",
      "/login",
    ]) {
      assert.deepEqual(marked(pathname), [], pathname);
    }
  });

  it("the home link owns only the home page", () => {
    assert.equal(isSiteLinkActive("/", "/"), true);
    assert.equal(isSiteLinkActive("/", "/browse"), false);
  });

  it("a dashboard page about requests or places is the dashboard's", () => {
    assert.deepEqual(marked("/dashboard/requests"), ["/dashboard"]);
    assert.deepEqual(marked("/dashboard/places/new"), ["/dashboard"]);
  });
});

// Holds the look, not only the rule: a link that is dark wherever you are
// reads as the selected one.
describe("the header draws no link as selected off its own pages", () => {
  const source = readFileSync("src/components/layout/web-nav.tsx", "utf8");

  it("asks one question for every link, in the row and the phone menu", () => {
    assert.ok(!/pathname\s*===/.test(source), "an exact-address test is back");
    assert.ok(source.includes("isSiteLinkActive(link.href, pathname)"));
  });

  it("the side links take their colour from where you are", () => {
    for (const href of ["/dashboard", "/pricing"]) {
      const at = source.indexOf(
        `href="${href}"\n                aria-current=`,
      );
      assert.ok(at > 0, `${href} states aria-current`);
      const block = source.slice(at, at + 900);
      assert.ok(
        /Active \? ROW_LINK_ACTIVE : ROW_LINK_IDLE/.test(block),
        `${href} is coloured by state`,
      );
      // A colour fixed in the class string is what made it look selected.
      const fixed = block.match(/"focus-ring[^"]*"/);
      assert.ok(fixed, `${href} keeps a class string`);
      assert.ok(
        !/\btext-text-primary\b/.test(fixed[0]),
        `${href} must not be dark everywhere`,
      );
    }
  });
});
