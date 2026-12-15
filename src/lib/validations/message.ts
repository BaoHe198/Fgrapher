import { z } from "zod";

export const startConversationSchema = z.object({
  userId: z.string().min(1),
});

// Translated variant — see validations/auth.ts's getLoginSchema comment.
// Namespace "libServices.validation.message".
export function getSendMessageSchema(t: (key: string) => string) {
  return z
    .object({
      conversationId: z.string().min(1),
      // Trimmed first: three spaces passed min(1) and arrived as an empty
      // bubble and a notification reading "An: ".
      content: z
        .string()
        .trim()
        .min(1, t("contentRequired"))
        .max(2000, t("contentTooLong")),
      // booking_link is reserved for the trusted booking service. Accepting
      // it from the public messages API would let a participant attach an
      // arbitrary booking ID and probe that booking through the chat response.
      type: z.enum(["text", "image"]).default("text"),
      mediaUrl: z.string().url().optional(),
      mediaPublicId: z.string().min(1).optional(),
      bookingId: z.string().optional(),
    })
    .superRefine((data, ctx) => {
      if (data.type === "image" && (!data.mediaUrl || !data.mediaPublicId)) {
        ctx.addIssue({
          code: "custom",
          message: t("imageUnverified"),
          path: ["mediaUrl"],
        });
      }
    });
}

// English messages for server logs and any caller without a translator.
const MESSAGE_MESSAGES_EN: Record<string, string> = {
  contentRequired: "Write a message",
  contentTooLong: "Messages are at most 2000 characters",
  imageUnverified: "Image messages require verified upload metadata",
};

export const sendMessageSchema = getSendMessageSchema(
  (key) => MESSAGE_MESSAGES_EN[key] ?? key,
);

export const blockUserSchema = z.object({
  userId: z.string().min(1),
  reason: z.string().max(300).optional(),
});
