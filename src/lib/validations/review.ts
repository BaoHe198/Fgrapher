import { z } from "zod";

import { REPORT_REASONS } from "@/lib/constants";

export const respondSchema = z.object({
  response: z.string().min(1).max(500),
});

export const reportSchema = z.object({
  targetType: z.enum(["review", "user", "message", "product", "post", "place"]),
  targetId: z.string().min(1),
  reason: z.enum(REPORT_REASONS),
  description: z.string().max(1000).optional(),
});

// Translated variants — see validations/auth.ts's getLoginSchema comment.
// Namespace "libServices.validation.review".
function reviewFields(t: (key: string) => string) {
  return {
    rating: z
      .number({ error: t("ratingRequired") })
      .int(t("ratingRequired"))
      .min(1, t("ratingRequired"))
      .max(5, t("ratingRequired")),
    content: z
      .string()
      .min(20, t("contentTooShort"))
      .max(1000, t("contentTooLong")),
  };
}

export function getCreateReviewSchema(t: (key: string) => string) {
  return z.object({ bookingId: z.string().min(1), ...reviewFields(t) });
}

export function getUpdateReviewSchema(t: (key: string) => string) {
  return z.object(reviewFields(t));
}

// English messages for server logs and any caller without a translator.
const REVIEW_MESSAGES_EN: Record<string, string> = {
  ratingRequired: "Choose a rating from 1 to 5 stars",
  contentTooShort: "Share a bit more detail (at least 20 characters)",
  contentTooLong: "Keep it to 1000 characters or fewer",
};
const english = (key: string) => REVIEW_MESSAGES_EN[key] ?? key;

export const createReviewSchema = getCreateReviewSchema(english);
export const updateReviewSchema = getUpdateReviewSchema(english);
