import { z } from "zod";
import { MAX_VND_AMOUNT } from "@/lib/validations/money";

import { SERVICE_KINDS } from "@/lib/constants/service-matrix";

export const createServiceSchema = z.object({
  profileId: z.string().min(1),
  // WHAT this package is, as opposed to what the provider is called. The
  // route checks it against the role's allowed set — see service-matrix.ts.
  kind: z.enum(SERVICE_KINDS),
  name: z.string().min(2, "Enter a service name").max(100),
  description: z.string().max(500).optional(),
  // One booking holds this many minutes of the provider's calendar. The
  // form offers three lengths (SERVICE_HOLD_MINUTES in service-matrix.ts);
  // any positive value is still accepted, because older packages have others.
  duration: z.number().int().positive().default(60),
  price: z
    .number()
    .positive("Enter a price")
    .max(MAX_VND_AMOUNT, "That amount is too large"),
  isActive: z.boolean().default(true),
  // Redesign 09/2026: what the package delivers, shown on the package
  // card ("30 ảnh chỉnh sửa · giao sau 5 ngày"). null clears it.
  editedPhotoCount: z.number().int().min(0).max(5000).nullable().optional(),
  deliveryDays: z.number().int().min(0).max(365).nullable().optional(),
  // The photo on the package card: one of the profile's own photos (the
  // route checks). null goes back to a portfolio photo picked by position.
  coverMediaId: z.string().min(1).nullable().optional(),
});

export type CreateServiceInput = z.infer<typeof createServiceSchema>;

export const updateServiceSchema = createServiceSchema
  .omit({ profileId: true })
  .partial();

export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;

// Translated variants — see validations/auth.ts's getLoginSchema comment.
// Namespace "libServices.validation.service".
function getCreateServiceSchema(t: (key: string) => string) {
  return z.object({
    profileId: z.string().min(1),
    kind: z.enum(SERVICE_KINDS),
    name: z.string().min(2, t("nameRequired")).max(100),
    description: z.string().max(500).optional(),
    // See createServiceSchema above: the form offers three hold lengths.
    duration: z.number().int().positive().default(60),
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
