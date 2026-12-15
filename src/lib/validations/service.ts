import { z } from "zod";
import { MAX_VND_AMOUNT } from "@/lib/validations/money";

import { SERVICE_KINDS } from "@/lib/constants/service-matrix";

// Translated variants — see validations/auth.ts's getLoginSchema comment.
// Namespace "libServices.validation.service".
export function getCreateServiceSchema(t: (key: string) => string) {
  return z.object({
    profileId: z.string().min(1),
    // WHAT this package is, as opposed to what the provider is called. The
    // route checks it against the role's allowed set — see service-matrix.ts.
    kind: z.enum(SERVICE_KINDS),
    name: z.string().min(2, t("nameRequired")).max(100),
    description: z.string().max(500).optional(),
    // One booking holds this many minutes of the provider's calendar. The
    // form offers three lengths (SERVICE_HOLD_MINUTES in service-matrix.ts);
    // any positive value is still accepted, because older packages have others.
    duration: z
      .number()
      .int(t("durationRequired"))
      .positive(t("durationRequired"))
      .default(60),
    price: z
      .number()
      .positive(t("priceRequired"))
      .max(MAX_VND_AMOUNT, t("amountTooHigh")),
    isActive: z.boolean().default(true),
    // Redesign 09/2026: what the package delivers, shown on the package
    // card ("30 ảnh chỉnh sửa · giao sau 5 ngày"). null clears it.
    editedPhotoCount: z.number().int().min(0).max(5000).nullable().optional(),
    deliveryDays: z.number().int().min(0).max(365).nullable().optional(),
    // The photo on the package card: one of the profile's own photos (the
    // route checks). null goes back to a portfolio photo picked by position.
    coverMediaId: z.string().min(1).nullable().optional(),
  });
}

export function getUpdateServiceSchema(t: (key: string) => string) {
  return getCreateServiceSchema(t).omit({ profileId: true }).partial();
}

// English messages for server logs and any caller without a translator.
const SERVICE_MESSAGES_EN: Record<string, string> = {
  nameRequired: "Enter a service name",
  durationRequired: "Enter a duration (minutes)",
  priceRequired: "Enter a price",
  amountTooHigh: "That amount is too large",
};
const english = (key: string) => SERVICE_MESSAGES_EN[key] ?? key;

export const createServiceSchema = getCreateServiceSchema(english);

export type CreateServiceInput = z.infer<typeof createServiceSchema>;

export const updateServiceSchema = getUpdateServiceSchema(english);

export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
