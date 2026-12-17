import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { notificationHref } from "@/lib/notifications/href";
import {
  isReplyEditable,
  PRODUCT_REVIEW_REPLY_MAX_LENGTH,
} from "@/lib/product-review-reply";
import { getRespondProductReviewSchema } from "@/lib/validations/product-review";

// A shop's reply to a Chợ F product review follows the booking-review rules:
// one reply, at most 500 characters, editable for 24 hours.

describe("isReplyEditable", () => {
  const posted = new Date("2026-12-17T08:00:00+07:00");

  it("allows an edit inside the first 24 hours", () => {
    assert.equal(
      isReplyEditable(posted, new Date("2026-12-18T07:59:00+07:00")),
      true,
    );
    assert.equal(isReplyEditable(posted.toISOString(), posted), true);
  });

  it("refuses one after that, or with no reply at all", () => {
    assert.equal(
      isReplyEditable(posted, new Date("2026-12-18T08:01:00+07:00")),
      false,
    );
    assert.equal(isReplyEditable(null), false);
    assert.equal(isReplyEditable("not a date"), false);
  });
});

describe("getRespondProductReviewSchema", () => {
  const schema = getRespondProductReviewSchema((key) => key);

  it("refuses a reply of only spaces, with the translated message", () => {
    const result = schema.safeParse({ response: "   " });
    assert.equal(result.success, false);
    assert.equal(result.error?.issues[0]?.message, "responseRequired");
  });

  it("caps the length and trims what it keeps", () => {
    assert.equal(
      schema.safeParse({
        response: "a".repeat(PRODUCT_REVIEW_REPLY_MAX_LENGTH + 1),
      }).success,
      false,
    );
    assert.deepEqual(schema.parse({ response: "  Cảm ơn bạn!  " }), {
      response: "Cảm ơn bạn!",
    });
  });
});

describe("product review notifications open the right page", () => {
  it("takes the shop to the listing, where the reply is written", () => {
    assert.equal(
      notificationHref({
        type: "NEW_REVIEW",
        data: { productId: "p1", reviewId: "r1" },
      }),
      "/shop/p1",
    );
  });

  it("takes the buyer to the order, which shows the review and the reply", () => {
    assert.equal(
      notificationHref({
        type: "REVIEW_RESPONSE",
        data: { orderId: "o1", productId: "p1" },
      }),
      "/dashboard/orders/o1",
    );
  });
});
