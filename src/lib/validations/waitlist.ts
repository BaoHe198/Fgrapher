import { DISCOVERABLE_ROLES } from "@/lib/constants";
import { features } from "@/lib/features";
import { z } from "zod";

// Prompt B4, VIỆC 4 — "báo tôi khi có nhà cung cấp ở khu vực này", captured
// from /browse's empty state when a province+role search comes up thin.
// Translated variant — see validations/auth.ts's getLoginSchema comment.
// Namespace "apiMessages.waitlist". Only roles a visitor can search for
// (plus camera shops while Chợ F is on), and lengths capped: the entry is
// stored and later read back by services/waitlist.ts.
export function getCreateWaitlistEntrySchema(t: (key: string) => string) {
  return z.object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254, t("emailInvalid"))
      .email(t("emailInvalid")),
    provinceId: z.string().min(1, t("provinceRequired")).max(64),
    role: z
      .enum([...DISCOVERABLE_ROLES, "CAMERA_SHOP"], {
        error: t("invalidInput"),
      })
      .refine((role) => role !== "CAMERA_SHOP" || features.marketplaceEnabled, {
        message: t("invalidInput"),
      }),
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
