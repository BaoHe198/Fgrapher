import type { BookingStatus, Role } from "@prisma/client";

import { PAID_ROLES } from "@/lib/constants";

/**
 * Who may message whom, and who may be in a booking's group chat. Pure
 * functions over facts the services read, so the rules can be tested
 * without a database (src/lib/__tests__/messaging-rules.test.ts).
 *
 * Owner decisions, task 54 (18/12/2026):
 * - nobody starts a conversation with, or sends a new message to, a
 *   suspended or deleted account; admins are exempt as senders;
 * - two customer-only accounts cannot talk one to one — their only way to
 *   talk is a booking's group chat, where the customer adds a friend;
 * - every accepted booking can have one group chat ("Nhóm trao đổi").
 */

/** A booking group holds at most this many active members. */
export const GROUP_CHAT_MAX_MEMBERS = 15;

/**
 * A crew hire brings its provider into the parent booking's group while it
 * is in one of these. A crew booking cancelled before the group was opened
 * does not; one already in the group is not taken out when it ends.
 */
export const CREW_GROUP_STATUSES: readonly BookingStatus[] = [
  "CONFIRMED",
  "COMPLETED",
];

/**
 * The bookings a customer may bring a provider in through: the provider
 * accepted it and it was not called off.
 */
export const BOOKED_PROVIDER_STATUSES: readonly BookingStatus[] = [
  "CONFIRMED",
  "COMPLETED",
];

export interface AccountFacts {
  /** Active roles only. */
  roles: readonly Role[];
  isSuspended: boolean;
  deletedAt: Date | string | null;
}

/** Suspended or deleted: takes no new conversations and no new messages. */
export function isAccountUnavailable(account: {
  isSuspended: boolean;
  deletedAt: Date | string | null;
}): boolean {
  return account.isSuspended || account.deletedAt !== null;
}

/**
 * No provider or shop role, and not an admin. A role counts once it is
 * active, verified or not.
 */
export function isCustomerOnly(roles: readonly Role[]): boolean {
  return !roles.some((role) => role === "ADMIN" || PAID_ROLES.includes(role));
}

export type DirectMessageRefusal =
  "recipient_unavailable" | "customer_to_customer";

/**
 * Why `sender` may not start a one-to-one conversation with, or send a new
 * one-to-one message to, `recipient` — or null if they may.
 */
export function directMessageRefusal(
  sender: AccountFacts,
  recipient: AccountFacts,
): DirectMessageRefusal | null {
  if (sender.roles.includes("ADMIN")) return null;
  if (isAccountUnavailable(recipient)) return "recipient_unavailable";
  if (isCustomerOnly(sender.roles) && isCustomerOnly(recipient.roles)) {
    return "customer_to_customer";
  }
  return null;
}

/**
 * Whether a booking can have a group chat: accepted, or past acceptance.
 * A cancelled booking qualifies only if it had been accepted first — a
 * request withdrawn while pending never brought anyone together.
 */
export function bookingHasGroupChat(
  status: BookingStatus,
  wasConfirmed: boolean,
): boolean {
  if (status === "CONFIRMED" || status === "COMPLETED") return true;
  if (status === "NO_SHOW") return true;
  if (status === "CANCELLED") return wasConfirmed;
  return false;
}

interface AutoMemberCandidate {
  id: string;
  isSuspended: boolean;
  deletedAt: Date | string | null;
}

/**
 * The members a booking brings into its group by itself: its customer, its
 * provider, and the provider of every crew hire made for it that is
 * accepted. Suspended and deleted accounts are left out. Order: customer,
 * provider, crew.
 */
export function autoGroupMemberIds({
  customer,
  provider,
  crew,
}: {
  customer: AutoMemberCandidate;
  provider: AutoMemberCandidate;
  crew: readonly { status: BookingStatus; provider: AutoMemberCandidate }[];
}): string[] {
  const ids: string[] = [];
  const take = (candidate: AutoMemberCandidate) => {
    if (isAccountUnavailable(candidate)) return;
    if (!ids.includes(candidate.id)) ids.push(candidate.id);
  };
  take(customer);
  take(provider);
  for (const hire of crew) {
    if (CREW_GROUP_STATUSES.includes(hire.status)) take(hire.provider);
  }
  return ids;
}

/** A member's place in the group, which decides what they may do. */
export type GroupMemberRole = "customer" | "provider" | "crew" | "added";

export function groupMemberRole(
  userId: string,
  booking: { customerId: string; providerId: string } | null,
  crewProviderIds: readonly string[],
): GroupMemberRole {
  if (booking?.customerId === userId) return "customer";
  if (booking?.providerId === userId) return "provider";
  if (crewProviderIds.includes(userId)) return "crew";
  return "added";
}

/** The two who run a group: they may add and remove members. */
export function managesGroup(role: GroupMemberRole): boolean {
  return role === "customer" || role === "provider";
}

export type AddMemberRefusal =
  | "not_allowed"
  | "not_found"
  | "already_member"
  | "blocked"
  | "group_full"
  | "not_booked";

/**
 * Why `adder` may not add someone to the group, or null if they may.
 *
 * - by email: the customer (a friend, the only way two customers talk) or
 *   the main provider (an assistant, say);
 * - as a booked provider: the customer only, and only someone they have an
 *   accepted booking with.
 *
 * A missing, suspended or deleted account all read "not_found", so the
 * form never tells the adder which of the three it was.
 */
export function addMemberRefusal({
  adderRole,
  via,
  target,
  blockedEitherWay,
  activeMemberCount,
  hasAcceptedBookingWithTarget,
}: {
  adderRole: GroupMemberRole;
  via: "email" | "booked_provider";
  /** The account found, or null if there is none. */
  target: {
    isSuspended: boolean;
    deletedAt: Date | string | null;
    /** Already an active member of this group. */
    isActiveMember: boolean;
  } | null;
  /** The adder blocked the target, or the target blocked the adder. */
  blockedEitherWay: boolean;
  activeMemberCount: number;
  hasAcceptedBookingWithTarget: boolean;
}): AddMemberRefusal | null {
  if (!managesGroup(adderRole)) return "not_allowed";
  if (via === "booked_provider" && adderRole !== "customer") {
    return "not_allowed";
  }
  if (!target || isAccountUnavailable(target)) return "not_found";
  if (target.isActiveMember) return "already_member";
  if (blockedEitherWay) return "blocked";
  if (activeMemberCount >= GROUP_CHAT_MAX_MEMBERS) return "group_full";
  if (via === "booked_provider" && !hasAcceptedBookingWithTarget) {
    return "not_booked";
  }
  return null;
}

export type RemoveMemberRefusal =
  "not_allowed" | "cannot_leave" | "crew_active";

/**
 * Why `actor` may not take `target` out of the group, or null if they may.
 * Taking oneself out is leaving: anyone but the customer and the main
 * provider may. Otherwise only those two remove, never each other, and
 * never a crew member whose hire is still active.
 */
export function removeMemberRefusal({
  actorId,
  actorRole,
  targetId,
  targetRole,
  targetCrewActive,
}: {
  actorId: string;
  actorRole: GroupMemberRole;
  targetId: string;
  targetRole: GroupMemberRole;
  /** A crew member whose hire for this booking is still CONFIRMED. */
  targetCrewActive: boolean;
}): RemoveMemberRefusal | null {
  if (actorId === targetId) {
    return managesGroup(actorRole) ? "cannot_leave" : null;
  }
  if (!managesGroup(actorRole)) return "not_allowed";
  if (managesGroup(targetRole)) return "not_allowed";
  if (targetRole === "crew" && targetCrewActive) return "crew_active";
  return null;
}

/**
 * The earliest moment a member may read. A member added with "only from
 * now on" sees nothing older than when they were added.
 */
export function canSeeMessage(
  createdAt: Date,
  historyVisibleFrom: Date | null,
): boolean {
  return !historyVisibleFrom || createdAt >= historyVisibleFrom;
}

/**
 * Messages after this moment count as unread for a group member: what they
 * have read up to, or when they joined if they have read nothing yet — and
 * never anything before what they may see.
 */
export function groupUnreadSince(member: {
  lastReadAt: Date | null;
  joinedAt: Date;
  historyVisibleFrom: Date | null;
}): Date {
  const read = member.lastReadAt ?? member.joinedAt;
  const floor = member.historyVisibleFrom;
  return floor && floor > read ? floor : read;
}

/** What a group "system" message says happened. */
export type GroupSystemEvent = "added" | "removed" | "left";

export interface GroupSystemPayload {
  event: GroupSystemEvent;
  targetId: string;
}

export function encodeGroupSystemMessage(payload: GroupSystemPayload): string {
  return JSON.stringify(payload);
}

/** The payload of a system message, or null if it is not one we wrote. */
export function decodeGroupSystemMessage(
  content: string,
): GroupSystemPayload | null {
  try {
    const parsed: unknown = JSON.parse(content);
    if (
      parsed &&
      typeof parsed === "object" &&
      "event" in parsed &&
      "targetId" in parsed &&
      (parsed.event === "added" ||
        parsed.event === "removed" ||
        parsed.event === "left") &&
      typeof parsed.targetId === "string"
    ) {
      return { event: parsed.event, targetId: parsed.targetId };
    }
  } catch {
    // Not JSON: not a system message we wrote.
  }
  return null;
}
