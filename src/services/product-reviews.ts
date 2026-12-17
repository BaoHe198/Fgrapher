import { getTranslations } from "next-intl/server";

import { db } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db-lock";
import { newReviewEmailHtml, reviewResponseEmailHtml } from "@/lib/email";
import { resolveSellerName } from "@/lib/party-name";
import { isReplyEditable } from "@/lib/product-review-reply";
import { SELLER_NAME_PROFILE } from "@/services/marketplace";
import { notify } from "@/services/notification";

// The English message is for logs; routes send the translated text through
// serviceErrorMessage (lib/errors/service-messages.ts maps each message).
export class ProductReviewError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 | 409,
  ) {
    super(message);
    this.name = "ProductReviewError";
  }
}

/**
 * An order can be reviewed once the customer actually has the goods. For a
 * sale that is DELIVERED; for a rental it is only once the item is back
 * (RETURNED), which is when they have seen the whole transaction through —
 * the plan calls this "đánh giá sau khi trả đồ".
 */
const REVIEWABLE_SALE_STATUSES = ["DELIVERED"] as const;
const REVIEWABLE_RENTAL_STATUSES = ["RETURNED"] as const;

function partyName(party: { firstName: string | null; name: string | null }) {
  return party.firstName ?? party.name ?? "there";
}

function appUrl(path: string) {
  return `${process.env.NEXTAUTH_URL ?? ""}${path}`;
}

/** The name the shop trades under, as its listings and chat show it. */
async function shopDisplayName(shopId: string) {
  const shop = await db.user.findUnique({
    where: { id: shopId },
    select: { firstName: true, name: true, profiles: SELLER_NAME_PROFILE },
  });
  return shop ? resolveSellerName(shop, "Shop") : "Shop";
}

export async function createProductReview({
  orderId,
  productId,
  reviewerId,
  rating,
  content,
}: {
  orderId: string;
  productId: string;
  reviewerId: string;
  rating: number;
  content?: string;
}) {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      customerId: true,
      shopId: true,
      status: true,
      items: {
        select: {
          productId: true,
          type: true,
          product: { select: { name: true } },
        },
      },
    },
  });
  if (!order) {
    throw new ProductReviewError("Order not found", 404);
  }
  if (order.customerId !== reviewerId) {
    throw new ProductReviewError("This is not your order", 403);
  }

  const item = order.items.find((i) => i.productId === productId);
  if (!item) {
    throw new ProductReviewError("That item is not in this order", 404);
  }

  const allowed =
    item.type === "RENT"
      ? (REVIEWABLE_RENTAL_STATUSES as readonly string[])
      : (REVIEWABLE_SALE_STATUSES as readonly string[]);
  if (!allowed.includes(order.status)) {
    throw new ProductReviewError(
      item.type === "RENT"
        ? "You can review a rental once it has been returned"
        : "You can review an item once it has been delivered",
      409,
    );
  }

  const existing = await db.productReview.findUnique({
    where: { orderId_productId: { orderId, productId } },
  });
  if (existing) {
    throw new ProductReviewError("You already reviewed this item", 409);
  }

  // (orderId, productId) is unique, so a double press that slipped past the
  // read above is refused by the database — answered in the usual words
  // rather than as a server error, as createReview does for bookings.
  const review = await db.productReview
    .create({
      data: {
        orderId,
        productId,
        reviewerId,
        shopId: order.shopId,
        rating,
        content,
      },
      include: { reviewer: { select: { firstName: true, name: true } } },
    })
    .catch((error: unknown) => {
      if (isUniqueViolation(error)) {
        throw new ProductReviewError("You already reviewed this item", 409);
      }
      throw error;
    });

  // Tell the shop, the way a provider hears about a booking review. Until
  // 17/12/2026 nothing did: a seller learned of a review only by opening the
  // listing. The link opens the listing, which is where the reply goes.
  const [emailT, nt] = await Promise.all([
    getTranslations("libServices.email"),
    getTranslations("libServices.notifications"),
  ]);
  const reviewerName = partyName(review.reviewer);
  await notify({
    userId: order.shopId,
    type: "NEW_REVIEW",
    title: nt("review.new.title"),
    message: nt("review.newProduct.message", {
      reviewerName,
      rating,
      productName: item.product.name,
    }),
    data: { productId, reviewId: review.id },
    email: {
      subject: emailT("newReview.subject"),
      html: newReviewEmailHtml({
        t: emailT,
        reviewerName,
        rating,
        bookingUrl: appUrl(`/shop/${productId}`),
      }),
      dedupe: [review.id, "NEW_REVIEW"],
    },
  });

  return review;
}

/**
 * The review a shop is replying to, if it is that shop's to answer: the
 * review was left on one of its orders AND the product is still its own.
 * Anything else reads as "not found", as respondToReview does for bookings,
 * so the endpoint does not confirm which review ids exist.
 */
async function reviewForShop(reviewId: string, shopId: string) {
  const review = await db.productReview.findUnique({
    where: { id: reviewId },
    select: {
      id: true,
      orderId: true,
      productId: true,
      reviewerId: true,
      shopId: true,
      response: true,
      respondedAt: true,
      product: { select: { name: true, userId: true } },
    },
  });
  if (!review || review.shopId !== shopId || review.product.userId !== shopId) {
    throw new ProductReviewError("Review not found", 404);
  }
  return review;
}

export async function respondToProductReview({
  reviewId,
  shopId,
  response,
}: {
  reviewId: string;
  shopId: string;
  response: string;
}) {
  const review = await reviewForShop(reviewId, shopId);
  if (review.response) {
    throw new ProductReviewError(
      "This review already has a response — use edit instead",
      400,
    );
  }

  // Written only where there is no reply yet, so two presses (or two tabs)
  // cannot both post: the second matches nothing and is refused like any
  // other second reply.
  const { count } = await db.productReview.updateMany({
    where: { id: reviewId, response: null },
    data: { response, respondedAt: new Date() },
  });
  if (count === 0) {
    throw new ProductReviewError(
      "This review already has a response — use edit instead",
      400,
    );
  }

  const [emailT, nt, shopName] = await Promise.all([
    getTranslations("libServices.email"),
    getTranslations("libServices.notifications"),
    shopDisplayName(shopId),
  ]);
  // The buyer's order page shows the review with the reply under it.
  await notify({
    userId: review.reviewerId,
    type: "REVIEW_RESPONSE",
    title: nt("review.response.title"),
    message: nt("review.productResponse.message", {
      shopName,
      productName: review.product.name,
    }),
    data: { orderId: review.orderId, productId: review.productId },
    email: {
      subject: emailT("reviewResponse.subject"),
      html: reviewResponseEmailHtml({
        t: emailT,
        providerName: shopName,
        bookingUrl: appUrl(`/dashboard/orders/${review.orderId}`),
      }),
      dedupe: [reviewId, "REVIEW_RESPONSE"],
    },
  });

  return db.productReview.findUniqueOrThrow({ where: { id: reviewId } });
}

/** Edit the shop's reply, within 24 hours of first posting it. */
export async function updateProductReviewResponse({
  reviewId,
  shopId,
  response,
}: {
  reviewId: string;
  shopId: string;
  response: string;
}) {
  const review = await reviewForShop(reviewId, shopId);
  if (!review.respondedAt) {
    throw new ProductReviewError("No response to edit yet", 400);
  }
  if (!isReplyEditable(review.respondedAt)) {
    throw new ProductReviewError(
      "Responses can only be edited within 24 hours",
      400,
    );
  }

  return db.productReview.update({
    where: { id: reviewId },
    data: { response },
  });
}

export async function listProductReviews(productId: string) {
  return db.productReview.findMany({
    where: { productId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      rating: true,
      content: true,
      response: true,
      respondedAt: true,
      createdAt: true,
      reviewer: { select: { name: true, firstName: true, avatar: true } },
    },
  });
}

/** Average and count for one product, for the card and the detail page. */
export async function getProductRating(productId: string) {
  const result = await db.productReview.aggregate({
    where: { productId },
    _avg: { rating: true },
    _count: { rating: true },
  });
  return {
    average: result._avg.rating ?? 0,
    count: result._count.rating,
  };
}

/**
 * The reviews already written on an order, with the shop's reply, for the
 * order page — which used to drop an item from its review list once it was
 * reviewed and show nothing in its place.
 */
export async function reviewsForOrder(orderId: string) {
  return db.productReview.findMany({
    where: { orderId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      productId: true,
      rating: true,
      content: true,
      response: true,
      respondedAt: true,
      createdAt: true,
    },
  });
}

/** Which items of an order this customer may still review. */
export async function pendingReviewsForOrder(orderId: string, userId: string) {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      customerId: true,
      status: true,
      items: {
        select: {
          productId: true,
          type: true,
          product: { select: { name: true } },
        },
      },
      reviews: { select: { productId: true } },
    },
  });
  if (!order || order.customerId !== userId) return [];

  const reviewed = new Set(order.reviews.map((r) => r.productId));
  return order.items
    .filter((item) => {
      if (reviewed.has(item.productId)) return false;
      const allowed =
        item.type === "RENT"
          ? (REVIEWABLE_RENTAL_STATUSES as readonly string[])
          : (REVIEWABLE_SALE_STATUSES as readonly string[]);
      return allowed.includes(order.status);
    })
    .map((item) => ({ productId: item.productId, name: item.product.name }));
}
