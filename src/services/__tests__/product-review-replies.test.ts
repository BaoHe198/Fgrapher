import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// Chợ F product reviews used to reach nobody: the shop got no notification,
// had no way to reply, and the buyer's order page showed nothing once the
// review was sent (owner's checklist, task 53). These read the source so
// that dropping one of the pieces fails loudly; the behaviour itself needs a
// database.
const service = readFileSync("src/services/product-reviews.ts", "utf8");
const orders = readFileSync("src/services/orders.ts", "utf8");
const route = readFileSync(
  "src/app/api/product-reviews/[id]/respond/route.ts",
  "utf8",
);

function body(source: string, name: string) {
  const start = source.indexOf(`export async function ${name}(`);
  assert.ok(start !== -1, name);
  const next = source.indexOf("\nexport ", start + 1);
  return source.slice(start, next === -1 ? undefined : next);
}

describe("product reviews", () => {
  it("tell the shop about a new review", () => {
    const create = body(service, "createProductReview");
    assert.match(create, /userId: order\.shopId,\s*type: "NEW_REVIEW"/);
    assert.match(create, /dedupe: \[review\.id, "NEW_REVIEW"\]/);
  });

  it("let only the product's own shop reply, and tell the buyer", () => {
    assert.match(
      service,
      /review\.shopId !== shopId \|\| review\.product\.userId !== shopId/,
    );
    const respond = body(service, "respondToProductReview");
    assert.match(respond, /reviewForShop\(reviewId, shopId\)/);
    assert.match(respond, /where: \{ id: reviewId, response: null \}/);
    assert.match(
      respond,
      /userId: review\.reviewerId,\s*type: "REVIEW_RESPONSE"/,
    );
    const update = body(service, "updateProductReviewResponse");
    assert.match(update, /reviewForShop\(reviewId, shopId\)/);
    assert.match(update, /isReplyEditable\(review\.respondedAt\)/);
  });

  it("take the shop from the session, never from the request", () => {
    assert.match(route, /shopId: session\.user\.id/);
    assert.match(route, /features\.marketplaceEnabled/);
  });

  it("show the order's written reviews on the order page", () => {
    const detail = body(orders, "getOrderDetail");
    assert.match(detail, /reviewsForOrder\(order\.id\)/);
    assert.match(detail, /reviewableItems, reviews \}/);
  });
});
