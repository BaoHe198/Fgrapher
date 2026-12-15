import { ProfileCategory } from "@prisma/client";
import { z } from "zod";

// Translated variants — see validations/auth.ts's getLoginSchema comment.
// Namespace "libServices.validation.album". The category carries its own
// message: zod's default lists every raw enum code ("WEDDING" | ...).
export function getCreateAlbumSchema(t: (key: string) => string) {
  return z.object({
    profileId: z.string(),
    // Optional since 19/11/2026 (owner): left blank, POST /api/albums names
    // the album after its category. A single character is still refused —
    // that is a slip, not a title.
    title: z
      .string()
      .trim()
      .max(120, t("titleTooLong"))
      .refine((value) => value.length !== 1, t("titleRequired"))
      .optional(),
    description: z.string().max(1000, t("descriptionTooLong")).optional(),
    // Required for every NEW album (Prompt G3, VIỆC 1's comment on
    // Album.category — only the one legacy migrated "Ảnh chưa phân loại"
    // album is allowed to have none).
    category: z.enum(ProfileCategory, { error: t("categoryRequired") }),
    shootDate: z.string().optional(),
    // "Chụp tại" - an approved photo spot (services/places.ts).
    placeId: z.string().min(1).max(64).nullable().optional(),
  });
}

export function getUpdateAlbumSchema(t: (key: string) => string) {
  return z.object({
    title: z
      .string()
      .min(2, t("titleRequired"))
      .max(120, t("titleTooLong"))
      .optional(),
    description: z
      .string()
      .max(1000, t("descriptionTooLong"))
      .nullable()
      .optional(),
    category: z
      .enum(ProfileCategory, { error: t("categoryRequired") })
      .optional(),
    shootDate: z.string().nullable().optional(),
    coverMediaId: z.string().nullable().optional(),
    isPublished: z.boolean().optional(),
    placeId: z.string().min(1).max(64).nullable().optional(),
  });
}

// English messages for server logs and any caller without a translator.
const ALBUM_MESSAGES_EN: Record<string, string> = {
  titleRequired: "Album titles need at least 2 characters",
  titleTooLong: "Album titles are at most 120 characters",
  descriptionTooLong: "Descriptions are at most 1000 characters",
  categoryRequired: "Choose a category for this album",
};
const english = (key: string) => ALBUM_MESSAGES_EN[key] ?? key;

export const createAlbumSchema = getCreateAlbumSchema(english);

export type CreateAlbumInput = z.infer<typeof createAlbumSchema>;

export const updateAlbumSchema = getUpdateAlbumSchema(english);

export type UpdateAlbumInput = z.infer<typeof updateAlbumSchema>;

export const reorderAlbumsSchema = z.object({
  order: z.array(z.string()),
});
