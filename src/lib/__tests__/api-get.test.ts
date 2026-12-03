import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, it } from "node:test";

import { apiGet } from "../api-get";

// A list that loads after its page must say so when it could not be read.
// Found 03/12/2026: nine of them left their placeholder on screen for good
// when the connection dropped, and showed "nothing here" on a server error.

const realFetch = globalThis.fetch;
const answer = (fn: () => Promise<Response>) => {
  globalThis.fetch = fn as typeof fetch;
};
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("apiGet", () => {
  it("hands back what the route answered", async () => {
    answer(async () => Response.json({ data: [1, 2], total: 2 }));
    assert.deepEqual(await apiGet<number[]>("/api/x"), {
      data: [1, 2],
      total: 2,
    });
  });

  it("is null when the connection drops", async () => {
    answer(async () => {
      throw new TypeError("Failed to fetch");
    });
    assert.equal(await apiGet("/api/x"), null);
  });

  it("is null when the server fails or refuses, even with a body", async () => {
    for (const status of [401, 403, 500]) {
      answer(async () => Response.json({ data: null, error: "x" }, { status }));
      assert.equal(await apiGet("/api/x"), null, String(status));
    }
  });

  it("is null when the answer is not ours (an error page)", async () => {
    answer(async () => new Response("<html>Bad gateway</html>"));
    assert.equal(await apiGet("/api/x"), null);
  });
});

// Comments explain the old bug in its own words; only code counts.
const code = (path: string) =>
  readFileSync(path, "utf8")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("the basket stops waiting", () => {
  const hook = code("src/hooks/use-cart.ts");

  it("a load that fails ends the placeholder and is told apart from empty", () => {
    // fetch() rejecting left isLoading true: /cart and /checkout stayed a
    // grey placeholder. A 500 was shown as "your basket is empty".
    const at = hook.indexOf("const load = useCallback");
    assert.ok(at > 0);
    const body = hook.slice(at, at + 600);
    assert.match(body, /try \{/);
    assert.match(body, /if \(res\.ok\) rows = /);
    assert.match(
      body,
      /setLoadFailed\(rows === null\);\s+setIsLoading\(false\);/,
    );
  });

  it("the header's count is not replaced by a cart that was not read", () => {
    assert.match(
      code("src/components/cart/cart-drawer.tsx"),
      /open && !isLoading && !loadFailed \? itemCount : cartItems/,
    );
  });

  for (const path of [
    "src/app/(public)/cart/cart-content.tsx",
    "src/app/(public)/checkout/checkout-content.tsx",
    "src/components/cart/cart-drawer.tsx",
  ]) {
    it(`${path} says the basket was not loaded, with a way to try again`, () => {
      const source = code(path);
      const failed = source.indexOf("loadFailed && items.length === 0");
      assert.ok(failed > 0, "no load-failed branch");
      // Before the empty-basket branch, or "empty" would win.
      const empty = source.indexOf("items.length === 0", failed + 30);
      assert.ok(empty > failed, "the empty branch comes first");
      assert.match(source, /<CartLoadFailed onRetry=\{retry\} \/>/);
    });
  }
});

describe("lists that load after the page say when they could not", () => {
  // [file, how many lists it loads]
  const LISTS: [string, number][] = [
    ["src/app/(admin)/admin/compliance/compliance-client.tsx", 3],
    ["src/app/(admin)/admin/users/users-client.tsx", 1],
    ["src/app/(dashboard)/dashboard/listings/listings-list.tsx", 1],
    ["src/app/(dashboard)/dashboard/notifications/notifications-client.tsx", 1],
    ["src/app/(dashboard)/dashboard/orders/customer-orders-content.tsx", 1],
    ["src/app/(dashboard)/dashboard/portfolio/trash-sheet.tsx", 1],
    ["src/app/(dashboard)/dashboard/shop-orders/shop-orders-content.tsx", 1],
  ];

  for (const [path, lists] of LISTS) {
    it(path, () => {
      const source = code(path);
      const count = (pattern: RegExp) => (source.match(pattern) ?? []).length;
      assert.equal(count(/apiGet</g), lists, "loads through apiGet");
      assert.equal(count(/<LoadFailed\b/g), lists, "shows <LoadFailed>");
      assert.equal(
        count(/setLoadFailed\(body === null\)/g),
        lists,
        "records the failure",
      );
      // The old shape: no branch for a failure at all.
      assert.equal(count(/\.then\(\(res\) => res\.json\(\)\)/g), 0);
    });
  }
});
