import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// What a page shows must agree with its address. Each case here was a
// control that was filled from the address once and then went its own way,
// so the screen said one thing and the address another (sweep of
// 02-03/12/2026, after the owner's header report). Each was reproduced and
// then seen fixed in a real browser; these hold the code that fixed it.

const read = (path: string) => readFileSync(path, "utf8");
// Comments explain the old bug in its own words; only code counts.
const code = (path: string) =>
  read(path)
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("Lịch đặt: the sent/received side lives in the address", () => {
  const page = code("src/app/(dashboard)/dashboard/bookings/page.tsx");
  const client = code(
    "src/app/(dashboard)/dashboard/bookings/bookings-client.tsx",
  );

  it("the page starts the list again when the side changes", () => {
    // Without the key, "Lịch đặt" in the menu (no ?side) pressed while the
    // sent side was open left the sent side on screen.
    assert.match(page, /<BookingsClient\s+key=\{initialSide\}/);
  });

  it("the list keeps no copy of the side", () => {
    assert.ok(!/useState<"received" \| "sent">/.test(client));
    assert.ok(!/setSide\(/.test(client));
  });

  it("choosing a side changes the address, so a reload keeps it", () => {
    const at = client.indexOf("const changeSide");
    assert.ok(at > 0);
    const body = client.slice(at, at + 400);
    assert.match(body, /router\.replace\(/);
    assert.match(body, /\/dashboard\/bookings\?side=sent/);
  });
});

describe("Tìm kiếm F: the where/when pill follows the address", () => {
  const pill = code("src/components/browse/browse-search-pill.tsx");

  it("its fields are refilled when the address's own values move", () => {
    // After "Xoá bộ lọc" or Back it went on showing the old place and date.
    assert.match(pill, /if \(urlKey !== seenUrlKey\) \{/);
    for (const setter of [
      "setCity(urlCity)",
      "setDate(urlDate)",
      "setFrom(urlFrom)",
    ]) {
      assert.ok(pill.includes(setter), setter);
    }
  });

  it("a start hour it does not list is still shown, and keeps its end", () => {
    assert.match(pill, /!START_HOURS\.includes\(from\)/);
    assert.match(pill, /from === urlFrom/);
  });
});

describe("Tin nhắn: no ?c= means no conversation is open", () => {
  const messages = code(
    "src/app/(dashboard)/dashboard/messages/messages-client.tsx",
  );

  it("the open conversation is cleared when the address drops it", () => {
    // "if (c) setSelectedId(c)" could open a chat but never close one: on a
    // phone the "Tin nhắn" tab did nothing while a chat was open.
    assert.ok(
      !/if \(c\) startTransition\(\(\) => setSelectedId\(c\)\)/.test(messages),
    );
    assert.match(
      messages,
      /if \(!to\) startTransition\(\(\) => setSelectedId\(c\)\)/,
    );
  });
});

describe("the basket is an account's", () => {
  const proxy = code("src/proxy.ts");

  it("a signed-out visitor is sent to sign in, not told it is empty", () => {
    assert.match(
      proxy,
      /MARKETPLACE_ACCOUNT_PREFIXES = \["\/cart", "\/checkout"\]/,
    );
    const at = proxy.indexOf("const needsAccount");
    assert.ok(at > 0);
    const rule = proxy.slice(at, at + 400);
    assert.match(rule, /MARKETPLACE_ENABLED &&\s+MARKETPLACE_ACCOUNT_PREFIXES/);
    assert.match(proxy, /if \(needsAccount && !token\)/);
  });

  it("basket, checkout and its last step each have their own tab title", () => {
    for (const path of [
      "src/app/(public)/cart/page.tsx",
      "src/app/(public)/checkout/page.tsx",
      "src/app/(public)/checkout/success/page.tsx",
    ]) {
      assert.match(code(path), /export async function generateMetadata/, path);
    }
  });
});

describe("the order page stops waiting", () => {
  const page = code(
    "src/app/(public)/checkout/success/checkout-success-content.tsx",
  );

  it("says so when there is no recent order, with a way on", () => {
    // Reopened later (a reload, Back, the history) it spun for good: there
    // is no order from the last five minutes to find.
    assert.match(page, /const gaveUp = !orders && attempts >= MAX_ATTEMPTS;/);
    assert.match(page, /\{gaveUp \? \(/);
    assert.match(page, /href="\/dashboard\/orders"/);
  });

  it("a failed look is counted, so the wait still ends", () => {
    const at = page.indexOf("setTimeout(async () => {");
    assert.ok(at > 0);
    const body = page.slice(at, at + 700);
    assert.match(body, /try \{/);
    assert.match(body, /\} catch \{/);
    // After the try, not inside an else: reached on a miss and on an error.
    assert.match(body, /\}\s+setAttempts\(\(a\) => a \+ 1\);/);
  });
});

describe("menus mark the page you are on, on whole path segments", () => {
  it("the admin menu has a name a screen reader can announce", () => {
    assert.match(
      code("src/app/(admin)/admin-sidebar.tsx"),
      /<nav aria-label=\{t\("menuTitle"\)\}/,
    );
  });

  for (const [name, path] of [
    ["admin menu", "src/app/(admin)/admin-sidebar.tsx"],
    [
      "settings tabs",
      "src/app/(dashboard)/dashboard/settings/settings-nav.tsx",
    ],
  ] as const) {
    it(`${name}: says so to a screen reader and cannot match a longer name`, () => {
      const source = code(path);
      assert.match(source, /aria-current=\{isActive \? "page" : undefined\}/);
      // startsWith(href) alone also matches "/admin/places-archive".
      assert.ok(!/pathname\.startsWith\((href|tab\.href)\)/.test(source));
    });
  }
});
