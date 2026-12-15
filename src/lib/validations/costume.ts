import { z } from "zod";
import { MAX_VND_AMOUNT } from "@/lib/validations/money";

// The eight costume categories a costume shop can tag an outfit with. Same
// values as the COSTUME_SHOP entry of CATEGORIES_BY_ROLE — they are
// ProfileCategory enum members, so the shop's profile categories and its
// catalogue speak the same language.
export const COSTUME_CATEGORIES = [
  "AO_DAI",
  "WEDDING_DRESS",
  "MENSWEAR",
  "EVENING_GOWN",
  "HISTORICAL",
  "COSPLAY",
  "KIDSWEAR",
  "ACCESSORIES",
] as const;

/** Further photos of one outfit, after its main photo. */
export const MAX_COSTUME_EXTRA_PHOTOS = 4;

// English messages for server logs and any caller without a translator.
const COSTUME_MESSAGES_EN: Record<string, string> = {
  nameRequired: "Enter an outfit name",
  priceRequired: "Enter a daily rental price",
  amountTooHigh: "That amount is too large",
};

// Translated variant — see validations/auth.ts's getLoginSchema comment.
// Namespace "libServices.validation.costume".
export function getCreateCostumeSchema(t: (key: string) => string) {
  return z.object({
    profileId: z.string().min(1),
    mediaId: z.string().min(1).nullish(),
    // Not a column: the ids of the outfit's further photos (back, detail).
    // The route links each ProfileMedia row to the outfit. Left out of an
    // update, the photos already linked stay as they are.
    galleryMediaIds: z
      .array(z.string().min(1))
      .max(MAX_COSTUME_EXTRA_PHOTOS)
      .optional(),
    name: z.string().min(2, t("nameRequired")),
    description: z.string().max(1000).optional(),
    category: z.enum(COSTUME_CATEGORIES).nullish(),
    rentalPricePerDay: z
      .number()
      .positive(t("priceRequired"))
      .max(MAX_VND_AMOUNT, t("amountTooHigh")),
    // Optional: a shop may take no deposit at all. 0 and null both mean "no
    // deposit"; the shop collects whatever it sets directly.
    depositAmount: z.number().nonnegative().max(1_000_000_000).nullish(),
    size: z.string().max(60).optional(),
    color: z.string().max(60).optional(),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(9999).default(0),
  });
}

export function getUpdateCostumeSchema(t: (key: string) => string) {
  return getCreateCostumeSchema(t).omit({ profileId: true }).partial();
}

export const createCostumeSchema = getCreateCostumeSchema(
  (key) => COSTUME_MESSAGES_EN[key] ?? key,
);

export type CreateCostumeInput = z.infer<typeof createCostumeSchema>;

export const updateCostumeSchema = getUpdateCostumeSchema(
  (key) => COSTUME_MESSAGES_EN[key] ?? key,
);

export type UpdateCostumeInput = z.infer<typeof updateCostumeSchema>;
