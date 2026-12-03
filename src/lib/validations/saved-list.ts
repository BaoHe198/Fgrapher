import { z } from "zod";

/** Long enough for "Kỷ yếu lớp 12A3 - tháng 5", short enough for a chip. */
export const SAVED_LIST_NAME_MAX = 60;

/** A list's name: trimmed, inner runs of spaces folded to one. */
export const savedListNameSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(z.string().min(1).max(SAVED_LIST_NAME_MAX));

export const createSavedListSchema = z.object({ name: savedListNameSchema });

/** Rename, or turn sharing on or off; at least one of the two. */
export const updateSavedListSchema = z
  .object({
    name: savedListNameSchema.optional(),
    shared: z.boolean().optional(),
  })
  .refine((value) => value.name !== undefined || value.shared !== undefined);

/** Put a saved artist in a list, or (null) take them out of every list. */
export const moveSavedProfileSchema = z.object({
  profileId: z.string().trim().min(1).max(64),
  listId: z.string().trim().min(1).max(64).nullable(),
});
