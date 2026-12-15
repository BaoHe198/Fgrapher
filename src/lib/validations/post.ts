import { z } from "zod";

import { referenceMediaUrlSchema } from "@/lib/validations/reference-media";

const MAX_POST_MEDIA = 6;

export const createPostSchema = z.object({
  caption: z.string().max(2000).optional(),
  media: z
    .array(
      z.object({
        url: referenceMediaUrlSchema,
        publicId: z.string().min(1),
        type: z.enum(["IMAGE", "VIDEO"]).default("IMAGE"),
      }),
    )
    .max(MAX_POST_MEDIA)
    .default([]),
});

// Translated variant — see validations/auth.ts's getLoginSchema comment.
// Namespace "libServices.validation.post".
export function getCreateCommentSchema(t: (key: string) => string) {
  return z.object({
    content: z
      .string()
      .trim()
      .min(1, t("commentRequired"))
      .max(1000, t("commentTooLong")),
  });
}

// English messages for server logs and any caller without a translator.
const POST_MESSAGES_EN: Record<string, string> = {
  commentRequired: "Write something",
  commentTooLong: "Comments are at most 1000 characters",
};

export const createCommentSchema = getCreateCommentSchema(
  (key) => POST_MESSAGES_EN[key] ?? key,
);
