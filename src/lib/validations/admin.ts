import { Role } from "@prisma/client";
import { z } from "zod";

import { PAID_ROLE_VALUES } from "@/lib/validations/auth";

export const adminUserActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("suspend"),
    reason: z.string().min(1),
    until: z.string().optional(),
  }),
  z.object({ action: z.literal("unsuspend") }),
  z.object({ action: z.literal("verify") }),
  z.object({ action: z.literal("delete") }),
  // Undoes a deactivation within CLOSED_ACCOUNT_RETENTION_DAYS (services/
  // closed-accounts.ts decides whether it still may).
  z.object({ action: z.literal("restore") }),
  z.object({ action: z.literal("notes"), notes: z.string().max(2000) }),
  // Recording a violation is a deliberate act taken AFTER the admin has
  // contacted and warned the provider — never a side effect of rejecting
  // a photo, and never something the automated scanner can trigger
  // (project owner's decision, 12/09/2026). The reason is required
  // precisely because a point that nobody can later explain is worthless
  // when the provider appeals — and the third point suspends the account.
  z.object({
    action: z.literal("add_violation"),
    reason: z.string().min(1).max(500),
  }),
  z.object({
    action: z.literal("clear_violations"),
    reason: z.string().max(500).optional(),
  }),
  // Manual plan assignment while BILLING_ENABLED=false — see CLAUDE.md
  // and services/subscription.ts's assignManualPlan.
  z.object({
    action: z.literal("assign_plan"),
    role: z.enum(Role),
    plan: z.string().min(1).max(40),
    expiresAt: z.string().min(1),
    note: z.string().max(1000).optional(),
  }),
  // Only an admin changes a provider role (project owner, 18/12/2026) —
  // see services/role-change-requests.ts's adminChangeProviderRole.
  z.object({
    action: z.literal("change_role"),
    toRole: z.enum(PAID_ROLE_VALUES),
    note: z.string().max(1000).optional(),
  }),
]);

export const resolveReportSchema = z.object({
  status: z.enum(["RESOLVED", "DISMISSED", "REVIEWING"]),
  note: z.string().max(1000).optional(),
});

export const reviewVerificationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reject"), reason: z.string().min(1) }),
]);

export const reviewRoleChangeRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({
    action: z.literal("reject"),
    reason: z.string().max(500).optional(),
  }),
]);

export const reviewServiceRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({
    action: z.literal("reject"),
    reason: z.string().trim().min(3).max(1000),
  }),
]);

export const processDataRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("complete") }),
  z.object({ action: z.literal("reject"), note: z.string().min(1) }),
]);

// The queue mixes portfolio photos (ProfileMedia) and marketplace listing
// photos (ProductImage), and an admin's "select all, approve" can span both.
// The route works out which table each id belongs to rather than asking the
// client to tag them — one less thing a caller can get wrong.
export const moderateMediaSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
    mediaIds: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    action: z.literal("reject"),
    mediaIds: z.array(z.string().min(1)).min(1),
    reason: z.string().min(1),
  }),
]);
