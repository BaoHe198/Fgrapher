import { DISCOVERABLE_ROLES } from "@/lib/constants";
import { features } from "@/lib/features";
import { z } from "zod";

// Prompt B4, VIỆC 4 — "báo tôi khi có nhà cung cấp ở khu vực này", captured
// from /browse's empty state when a province+role search comes up thin.
export const createWaitlistEntrySchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email("Enter a valid email"),
  provinceId: z.string().min(1, "Province is required").max(64),
  role: z
    .enum([...DISCOVERABLE_ROLES, "CAMERA_SHOP"])
    .refine((role) => role !== "CAMERA_SHOP" || features.marketplaceEnabled),
});

export type CreateWaitlistEntryInput = z.infer<
  typeof createWaitlistEntrySchema
>;
