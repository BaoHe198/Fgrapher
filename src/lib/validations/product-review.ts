import { z } from "zod";

import { PRODUCT_REVIEW_REPLY_MAX_LENGTH } from "@/lib/product-review-reply";

export const createProductReviewSchema = z.object({
  orderId: z.string().min(1),
  productId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  content: z.string().max(1000).optional(),
});

export type CreateProductReviewInput = z.infer<
  typeof createProductReviewSchema
>;

// The shop's reply. Translated like the other schema factories; namespace
// "apiMessages.reviews", whose responseRequired names both limits ("tối đa
// 500 ký tự"). Trimmed, so a reply of only spaces is refused rather than
// posted as an empty box.
export function getRespondProductReviewSchema(t: (key: string) => string) {
  return z.object({
    response: z
      .string()
      .trim()
      .min(1, t("responseRequired"))
      .max(PRODUCT_REVIEW_REPLY_MAX_LENGTH, t("responseRequired")),
  });
}
