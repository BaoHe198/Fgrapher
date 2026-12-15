import { isReservedUsername } from "@/lib/account/username";
import { z } from "zod";

import { PAID_ROLE_VALUES } from "@/lib/validations/auth";

// A verified role can't be self-removed (see UserRole.verificationStatus),
// so switching roles instead goes through this admin-approved request —
// see services/role-change-requests.ts.
export const createRoleChangeRequestSchema = z.object({
  toRole: z.enum(PAID_ROLE_VALUES),
  reason: z.string().max(500).optional(),
  // Required when toRole is MODEL — see createRoleChangeRequest.
  acceptedContentGuidelines: z.boolean().optional(),
});

export type CreateRoleChangeRequestInput = z.infer<
  typeof createRoleChangeRequestSchema
>;

const notificationChannelsSchema = z.object({
  email: z.boolean(),
  inApp: z.boolean(),
});

export const NOTIFICATION_KEYS = [
  "bookingRequest",
  "bookingConfirmed",
  "bookingCancelled",
  "bookingReminder",
  "availabilityReminder",
  "newMessage",
  // Reverse-marketplace: new matching request, a new offer on your
  // request, an offer accepted/declined, the 48h no-offers nudge. See
  // lib/notifications/index.ts's NOTIFICATION_POLICY.
  "serviceRequests",
  "newFollower",
  "newReview",
  "productUpdates",
  "tips",
] as const;

export const notificationPreferencesSchema = z.object(
  Object.fromEntries(
    NOTIFICATION_KEYS.map((key) => [key, notificationChannelsSchema]),
  ) as Record<
    (typeof NOTIFICATION_KEYS)[number],
    typeof notificationChannelsSchema
  >,
);

export type NotificationPreferences = z.infer<
  typeof notificationPreferencesSchema
>;

export const updateMeSchema = z.object({
  acceptingBookings: z.boolean().optional(),
  notificationPreferences: notificationPreferencesSchema.optional(),
  avatar: z.string().url().nullable().optional(),
  avatarPublicId: z.string().min(1).optional(),
  coverImage: z.string().url().nullable().optional(),
  coverImagePublicId: z.string().min(1).optional(),
  bio: z.string().max(500, "Bio must be 500 characters or fewer").optional(),
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(30)
    .regex(/^[a-z0-9_]+$/, "Lowercase letters, numbers, and underscores only")
    .refine((value) => !isReservedUsername(value), "That username is reserved")
    .optional(),
  // A display name, not a paragraph: 5,000 characters used to be accepted.
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().max(30).optional(),
  location: z.string().max(120).optional(),
  // Prompt B4/B8 — real Ward row id (see services/geography.ts). Nullable
  // so a user can explicitly clear it; existence is checked server-side in
  // the route, not here, since Zod has no DB access.
  wardId: z.string().min(1).nullable().optional(),
  // Stored in lower case — see services/user-lookup.ts.
  email: z.string().trim().toLowerCase().email().optional(),
  // Only required when `email` is actually changing from the account's
  // current value — enforced in the route handler (needs an async
  // bcrypt.compare against the DB, which a Zod refine can't cleanly do
  // here without duplicating the DB read). See src/app/api/users/me/
  // route.ts's comment for why this exists: without it, anyone who got
  // hold of a valid session (however briefly — a stolen cookie, an XSS
  // payload, a shared device) could silently redirect the account's
  // email to one they control, then use "forgot password" to take over
  // the account permanently, long after the original session was gone.
  currentPassword: z.string().min(1).optional(),
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
      .regex(/[0-9]/, "Password must contain at least one number"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// Translated variants — see validations/auth.ts's getLoginSchema comment.
// Namespace "libServices.validation.user".
export function getUpdateRolesSchema(t: (key: string) => string) {
  return z.object({
    // MVP scope decision — one provider role per account. The route handler
    // additionally checks the caller's existing active roles in the DB,
    // since this only bounds what's in THIS request (relevant for the
    // self-service "add a role" flow, which sends just the one new role and
    // relies on an existing active role already being in the database).
    roles: z
      .array(z.enum(PAID_ROLE_VALUES))
      .min(1, t("roleRequired"))
      .max(1, t("onlyOneRole")),
    // Required for MODEL, as it is at sign-up (registerSchema): the route
    // refuses the role without it. See /api/users/roles.
    acceptedContentGuidelines: z.boolean().optional(),
  });
}

// PAID_ROLE_VALUES, not the raw Prisma Role enum — this schema gates a
// self-service endpoint (POST /api/users/roles) that lets a user grant
// themselves whatever roles pass validation here. The full Role enum
// includes ADMIN and CUSTOMER; CUSTOMER is force-added server-side
// regardless of input (see the route), and ADMIN must never be
// self-assignable — only PAID_ROLE_VALUES' six provider roles are.
export const updateRolesSchema = getUpdateRolesSchema((key) =>
  key === "onlyOneRole" ? "Select only one role" : "Select at least one role",
);

export type UpdateRolesInput = z.infer<typeof updateRolesSchema>;

export function getUpdateMeSchema(t: (key: string) => string) {
  return z.object({
    acceptingBookings: z.boolean().optional(),
    notificationPreferences: notificationPreferencesSchema.optional(),
    avatar: z.string().url().nullable().optional(),
    avatarPublicId: z.string().min(1).optional(),
    coverImage: z.string().url().nullable().optional(),
    coverImagePublicId: z.string().min(1).optional(),
    bio: z.string().max(500, t("bioTooLong")).optional(),
    username: z
      .string()
      .min(3, t("usernameTooShort"))
      .max(30)
      .regex(/^[a-z0-9_]+$/, t("usernameInvalidChars"))
      .refine((value) => !isReservedUsername(value), t("usernameReserved"))
      .optional(),
    // A display name, not a paragraph: 5,000 characters used to be accepted.
    name: z.string().trim().min(2).max(100).optional(),
    phone: z.string().max(30).optional(),
    location: z.string().max(120).optional(),
    // See updateMeSchema: existence is checked in the route.
    wardId: z.string().min(1).nullable().optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    currentPassword: z.string().min(1, t("currentPasswordRequired")).optional(),
  });
}

export function getChangePasswordSchema(t: (key: string) => string) {
  return z
    .object({
      currentPassword: z.string().min(1, t("currentPasswordRequired")),
      newPassword: z
        .string()
        .min(8, t("passwordMinLength"))
        .regex(/[A-Z]/, t("passwordUppercase"))
        .regex(/[0-9]/, t("passwordNumber")),
      confirmPassword: z.string().min(1, t("confirmPasswordRequired")),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: t("passwordsDoNotMatch"),
      path: ["confirmPassword"],
    });
}
