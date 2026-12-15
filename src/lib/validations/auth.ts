import { z } from "zod";

import { isAtLeast18, isPlausibleBirthDate } from "@/lib/account/age-gate";

const encoder = new TextEncoder();

export function getNewPasswordSchema(t?: (key: string) => string) {
  return z
    .string()
    .min(
      8,
      t?.("passwordMinLength") ?? "Password must be at least 8 characters",
    )
    .regex(
      /[A-Z]/,
      t?.("passwordUppercase") ??
        "Password must contain at least one uppercase letter",
    )
    .regex(
      /[0-9]/,
      t?.("passwordNumber") ?? "Password must contain at least one number",
    )
    .refine((password) => encoder.encode(password).length <= 72, {
      message: t?.("passwordMaxBytes") ?? "Password must be at most 72 bytes",
    });
}

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export type LoginInput = z.infer<typeof loginSchema>;

// Translated variant of loginSchema — Zod schemas are built at module scope
// (outside any request), so they can't call the async getTranslations()
// themselves. Route handlers that have a `t` instance (namespace
// "libServices.validation.auth") should call this factory instead of using
// the bare `loginSchema` export above, which keeps its English fallback
// text for any caller not yet wired up to it.
export function getLoginSchema(t: (key: string) => string) {
  return z.object({
    email: z.string().email(t("emailInvalid")),
    password: z.string().min(8, t("passwordMinLength")),
  });
}

// Kept in sync with PAID_ROLES in @/lib/constants — hardcoded here (rather
// than derived) since zod needs a literal tuple for z.enum. Exported so
// every other schema that needs to restrict a `roles` field to
// self-assignable values (e.g. updateRolesSchema in ./user) uses this same
// list instead of a second copy that could drift, or worse, the raw Role
// enum — which includes ADMIN and would let a user self-grant admin via
// the API (see the fix to updateRolesSchema for the incident this guards
// against).
export const PAID_ROLE_VALUES = [
  "PHOTOGRAPHER",
  "VIDEOGRAPHER",
  "MAKEUP_ARTIST",
  "STUDIO",
  "CAMERA_SHOP",
  "COSTUME_SHOP",
  "MODEL",
] as const;

export type ProviderRole = (typeof PAID_ROLE_VALUES)[number];

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name").max(100),
    // Stored in lower case from here on — see services/user-lookup.ts.
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    password: getNewPasswordSchema(),
    accountType: z.enum(["customer", "provider"]),
    // MVP scope decision — one provider role per account, to keep launch
    // simple (dashboard, billing, verification all assume a single active
    // provider identity for now). CUSTOMER isn't in this list at all (see
    // PAID_ROLE_VALUES), so this only caps provider roles.
    roles: z.array(z.enum(PAID_ROLE_VALUES)).max(1, "Select only one role"),
    // Age gate (Prompt B3, docs/guides/fgrapher-danh-gia-va-prompt-sua-doi.md)
    // — required for EVERY account as of B3, not just MODEL (was optional
    // before). Stored privately on User; never returned to the client or
    // displayed, only used to compute a public age range (see
    // lib/account/age-gate.ts's getAgeRangeLabel).
    dateOfBirth: z.string().min(1, "Date of birth is required"),
    // Content guidelines acceptance (§3b item 3) — required only when
    // MODEL is selected.
    acceptedContentGuidelines: z.boolean().optional(),
    // Personal-data consent (Prompt B2, docs/guides/
    // fgrapher-danh-gia-va-prompt-sua-doi.md) — three SEPARATE choices,
    // never pre-ticked, never gated together. consentService is the only
    // one required to register at all; the other two are genuinely
    // optional and must not block registration either way.
    consentService: z.boolean(),
    consentMarketing: z.boolean(),
    consentAnalytics: z.boolean(),
    // The billing period picked before signup (/login?interval=year).
    // Posted so it can ride the verification link — registration no longer
    // signs the user in, so it has nothing else to survive on, and the
    // server has nowhere to persist a preference for an account that has
    // no subscription yet. Optional: it is a preference, never a gate.
    interval: z.enum(["month", "year"]).optional(),
  })
  .refine((data) => data.accountType !== "provider" || data.roles.length > 0, {
    message: "Select at least one role",
    path: ["roles"],
  })
  .refine((data) => data.consentService === true, {
    message: "You must agree to data processing to create an account",
    path: ["consentService"],
  })
  .refine((data) => isAtLeast18(new Date(data.dateOfBirth)), {
    message: "You must be at least 18 years old to create a Fgrapher account",
    path: ["dateOfBirth"],
  })
  .refine((data) => isPlausibleBirthDate(new Date(data.dateOfBirth)), {
    message: "Please check your date of birth",
    path: ["dateOfBirth"],
  })
  .refine(
    (data) =>
      !data.roles.includes("MODEL") || data.acceptedContentGuidelines === true,
    {
      message: "You must accept the content guidelines to register as a Model",
      path: ["acceptedContentGuidelines"],
    },
  );

export type RegisterInput = z.infer<typeof registerSchema>;

// Google OAuth signups skip registerSchema entirely (NextAuth's
// PrismaAdapter creates the User row directly from the OAuth profile) —
// this is the equivalent age-gate + consent step for that path, collected
// on first dashboard visit instead of at signup. See
// src/app/onboarding/complete-profile/ and (dashboard)/layout.tsx's gate.
export const completeProfileSchema = z
  .object({
    dateOfBirth: z.string().min(1, "Date of birth is required"),
    consentService: z.boolean(),
    consentMarketing: z.boolean(),
    consentAnalytics: z.boolean(),
    // The billing period picked before signup (/login?interval=year).
    // Posted so it can ride the verification link — registration no longer
    // signs the user in, so it has nothing else to survive on, and the
    // server has nowhere to persist a preference for an account that has
    // no subscription yet. Optional: it is a preference, never a gate.
    interval: z.enum(["month", "year"]).optional(),
  })
  .refine((data) => data.consentService === true, {
    message: "You must agree to data processing to continue",
    path: ["consentService"],
  })
  .refine((data) => isAtLeast18(new Date(data.dateOfBirth)), {
    message: "You must be at least 18 years old to use Fgrapher",
    path: ["dateOfBirth"],
  })
  .refine((data) => isPlausibleBirthDate(new Date(data.dateOfBirth)), {
    message: "Please check your date of birth",
    path: ["dateOfBirth"],
  });

export type CompleteProfileInput = z.infer<typeof completeProfileSchema>;

// Translated variant of completeProfileSchema — see getLoginSchema's
// comment above. Namespace "libServices.validation.auth".
export function getCompleteProfileSchema(t: (key: string) => string) {
  return z
    .object({
      dateOfBirth: z
        .string({ error: t("dateOfBirthRequired") })
        .min(1, t("dateOfBirthRequired")),
      consentService: z.boolean(),
      consentMarketing: z.boolean(),
      consentAnalytics: z.boolean(),
    })
    .refine((data) => data.consentService === true, {
      message: t("consentServiceRequired"),
      path: ["consentService"],
    })
    .refine((data) => isAtLeast18(new Date(data.dateOfBirth)), {
      message: t("mustBe18"),
      path: ["dateOfBirth"],
    })
    .refine((data) => isPlausibleBirthDate(new Date(data.dateOfBirth)), {
      message: t("dateOfBirthImplausible"),
      path: ["dateOfBirth"],
    });
}

// Translated variant of registerSchema — see getLoginSchema's comment above
// for why this is a factory rather than a bare schema. Namespace
// "libServices.validation.auth".
export function getRegisterSchema(t: (key: string) => string) {
  return z
    .object({
      name: z.string().trim().min(2, t("nameRequired")).max(100),
      email: z.string().trim().toLowerCase().email(t("emailInvalid")),
      password: getNewPasswordSchema(t),
      accountType: z.enum(["customer", "provider"]),
      // MVP scope decision — one provider role per account (see the
      // matching comment on registerSchema above).
      roles: z.array(z.enum(PAID_ROLE_VALUES)).max(1, t("onlyOneRoleAllowed")),
      dateOfBirth: z
        .string({ error: t("dateOfBirthRequired") })
        .min(1, t("dateOfBirthRequired")),
      acceptedContentGuidelines: z.boolean().optional(),
      consentService: z.boolean(),
      consentMarketing: z.boolean(),
      consentAnalytics: z.boolean(),
      // See registerSchema above for why this is posted at all.
      interval: z.enum(["month", "year"]).optional(),
    })
    .refine(
      (data) => data.accountType !== "provider" || data.roles.length > 0,
      {
        message: t("roleRequired"),
        path: ["roles"],
      },
    )
    .refine((data) => data.consentService === true, {
      message: t("consentServiceRequired"),
      path: ["consentService"],
    })
    .refine((data) => isAtLeast18(new Date(data.dateOfBirth)), {
      message: t("mustBe18"),
      path: ["dateOfBirth"],
    })
    .refine((data) => isPlausibleBirthDate(new Date(data.dateOfBirth)), {
      message: t("dateOfBirthImplausible"),
      path: ["dateOfBirth"],
    })
    .refine(
      (data) =>
        !data.roles.includes("MODEL") ||
        data.acceptedContentGuidelines === true,
      {
        message: t("contentGuidelinesRequired"),
        path: ["acceptedContentGuidelines"],
      },
    );
}
