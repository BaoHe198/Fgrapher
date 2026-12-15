import { Role } from "@prisma/client";
import { z } from "zod";

// Prompt B4, VIỆC 4 — "báo tôi khi có nhà cung cấp ở khu vực này", captured
// from /browse's empty state when a province+role search comes up thin.
// Translated variant — see validations/auth.ts's getLoginSchema comment.
// Namespace "apiMessages.waitlist".
export function getCreateWaitlistEntrySchema(t: (key: string) => string) {
  return z.object({
    email: z.string().email(t("emailInvalid")),
    provinceId: z.string().min(1, t("provinceRequired")),
    role: z.enum(Role, { error: t("invalidInput") }),
  });
}

// English messages for server logs and any caller without a translator.
const WAITLIST_MESSAGES_EN: Record<string, string> = {
  emailInvalid: "Enter a valid email",
  provinceRequired: "Province is required",
  invalidInput: "Invalid input",
};

export const createWaitlistEntrySchema = getCreateWaitlistEntrySchema(
  (key) => WAITLIST_MESSAGES_EN[key] ?? key,
);

export type CreateWaitlistEntryInput = z.infer<
  typeof createWaitlistEntrySchema
>;
