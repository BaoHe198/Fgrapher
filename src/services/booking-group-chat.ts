import type { Prisma } from "@prisma/client";
import { getTranslations } from "next-intl/server";

import { db } from "@/lib/db";
import {
  isUniqueViolation,
  LOCKED_TRANSACTION,
  lockInTransaction,
} from "@/lib/db-lock";
import {
  addMemberRefusal,
  autoGroupMemberIds,
  BOOKED_PROVIDER_STATUSES,
  bookingHasGroupChat,
  CREW_GROUP_STATUSES,
  encodeGroupSystemMessage,
  GROUP_CHAT_MAX_MEMBERS,
  groupMemberRole,
  managesGroup,
  removeMemberRefusal,
  type AddMemberRefusal,
  type GroupMemberRole,
  type GroupSystemEvent,
  type RemoveMemberRefusal,
} from "@/lib/messaging/rules";
import {
  ACTIVE_MEMBER,
  GROUP_MEMBER_SELECT,
  MessagingError,
  requireParticipant,
} from "@/services/messaging";
import { notify } from "@/services/notification";
import { findUserIdByEmail } from "@/services/user-lookup";

/**
 * "Nhóm trao đổi": one group conversation per accepted booking (owner
 * decisions, task 54, 18/12/2026). The rules themselves are pure functions
 * in lib/messaging/rules.ts; this file reads the facts and writes the rows.
 *
 * The group is created the first time one of the booking's two parties
 * opens it. Its customer, its provider and the providers of its accepted
 * crew hires are members by themselves, and are brought in again each time
 * the group is opened or its members are listed, so crew hired later
 * appear. Nobody is taken out automatically.
 *
 * Contact details are never copied in: the group only exists after the
 * provider accepted, and members see each other's names and pictures only.
 */

const ACCOUNT_STATE = { id: true, isSuspended: true, deletedAt: true } as const;

const GROUP_BOOKING_SELECT = {
  id: true,
  status: true,
  date: true,
  customerId: true,
  providerId: true,
  parentBookingId: true,
  service: { select: { name: true } },
  customer: { select: ACCOUNT_STATE },
  provider: { select: ACCOUNT_STATE },
  // Only ever looked at for "was it accepted before it was cancelled".
  statusHistory: {
    where: { toStatus: "CONFIRMED" },
    select: { id: true },
    take: 1,
  },
  childBookings: {
    select: {
      status: true,
      providerId: true,
      provider: { select: ACCOUNT_STATE },
    },
  },
} satisfies Prisma.BookingSelect;

type GroupBooking = Prisma.BookingGetPayload<{
  select: typeof GROUP_BOOKING_SELECT;
}>;

function loadGroupBooking(bookingId: string) {
  return db.booking.findUnique({
    where: { id: bookingId },
    select: GROUP_BOOKING_SELECT,
  });
}

/** Every crew provider of the booking, whatever their hire's status. */
function crewProviderIds(booking: GroupBooking | null) {
  return booking?.childBookings.map((child) => child.providerId) ?? [];
}

function crewIsActive(booking: GroupBooking | null, userId: string) {
  return (
    booking?.childBookings.some(
      (child) => child.providerId === userId && child.status === "CONFIRMED",
    ) ?? false
  );
}

/**
 * Brings in the members the booking itself implies. Someone with a row
 * already — including one who left — is left as they are: a crew member
 * who left is not pulled back in.
 */
async function syncAutoMembers(conversationId: string, booking: GroupBooking) {
  const wanted = autoGroupMemberIds({
    customer: booking.customer,
    provider: booking.provider,
    crew: booking.childBookings,
  });
  const existing = await db.conversationParticipant.findMany({
    where: { conversationId, userId: { in: wanted } },
    select: { userId: true },
  });
  const have = new Set(existing.map((row) => row.userId));
  const missing = wanted.filter((id) => !have.has(id));
  if (missing.length === 0) return;
  await db.conversationParticipant.createMany({
    data: missing.map((userId) => ({ conversationId, userId })),
    skipDuplicates: true,
  });
}

/**
 * The id of a booking's group conversation, created if it has none yet,
 * with its automatic members brought up to date.
 *
 * Opened from a crew hire, it is the PARENT booking's group: the crew hire
 * is part of that occasion, and both its parties are in that group already
 * (the hirer as its provider, the crew member as crew).
 */
export async function openBookingGroup(bookingId: string, userId: string) {
  let booking = await loadGroupBooking(bookingId);
  if (
    !booking ||
    (booking.customerId !== userId && booking.providerId !== userId)
  ) {
    throw new MessagingError("Booking not found", 404);
  }

  if (booking.parentBookingId) {
    if (!CREW_GROUP_STATUSES.includes(booking.status)) {
      throw new MessagingError("This booking has no group chat yet", 400);
    }
    booking = await loadGroupBooking(booking.parentBookingId);
    if (!booking) throw new MessagingError("Booking not found", 404);
  }

  if (!bookingHasGroupChat(booking.status, booking.statusHistory.length > 0)) {
    throw new MessagingError("This booking has no group chat yet", 400);
  }

  const conversationId = await findOrCreateGroup(booking.id);
  await syncAutoMembers(conversationId, booking);
  // Someone who left (or was removed) is not let back in by reopening it.
  await requireParticipant(conversationId, userId);
  return conversationId;
}

async function findOrCreateGroup(bookingId: string) {
  const existing = await db.conversation.findUnique({
    where: { bookingId },
    select: { id: true },
  });
  if (existing) return existing.id;

  // Both parties pressing "Nhóm trao đổi" at once must get one group. The
  // lock serialises this path; the unique bookingId is the backstop.
  try {
    return await db.$transaction(async (tx) => {
      await lockInTransaction(tx, `booking-group:${bookingId}`);
      const again = await tx.conversation.findUnique({
        where: { bookingId },
        select: { id: true },
      });
      if (again) return again.id;
      const created = await tx.conversation.create({
        data: { kind: "BOOKING_GROUP", bookingId },
        select: { id: true },
      });
      return created.id;
    }, LOCKED_TRANSACTION);
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const winner = await db.conversation.findUnique({
      where: { bookingId },
      select: { id: true },
    });
    if (!winner) throw err;
    return winner.id;
  }
}

/** The caller's membership of a group, its booking and their role in it. */
async function requireGroupMember(conversationId: string, userId: string) {
  const membership = await requireParticipant(conversationId, userId);
  if (membership.conversation.kind !== "BOOKING_GROUP") {
    throw new MessagingError("This is not a group conversation", 400);
  }
  const booking = membership.conversation.bookingId
    ? await loadGroupBooking(membership.conversation.bookingId)
    : null;
  if (booking) await syncAutoMembers(conversationId, booking);
  const role = groupMemberRole(userId, booking, crewProviderIds(booking));
  return { booking, role };
}

export interface GroupMemberView {
  id: string;
  name: string | null;
  firstName: string | null;
  avatar: string | null;
  profiles: { displayName: string | null }[];
  role: GroupMemberRole;
  isMe: boolean;
  /** Whether the viewer may take this member out (or leave, for oneself). */
  canRemove: boolean;
}

/**
 * The group as one of its members sees it: the booking it belongs to, its
 * members by name and picture, and what the viewer may do. A customer also
 * gets the providers they could bring in from their other accepted
 * bookings.
 */
export async function getBookingGroup(conversationId: string, userId: string) {
  const { booking, role } = await requireGroupMember(conversationId, userId);
  const crewIds = crewProviderIds(booking);

  const rows = await db.conversationParticipant.findMany({
    where: { conversationId, ...ACTIVE_MEMBER },
    orderBy: { joinedAt: "asc" },
    select: { userId: true, user: { select: GROUP_MEMBER_SELECT } },
  });

  const members: GroupMemberView[] = rows.map(({ userId: memberId, user }) => {
    const memberRole = groupMemberRole(memberId, booking, crewIds);
    return {
      ...user,
      role: memberRole,
      isMe: memberId === userId,
      canRemove:
        removeMemberRefusal({
          actorId: userId,
          actorRole: role,
          targetId: memberId,
          targetRole: memberRole,
          targetCrewActive: crewIsActive(booking, memberId),
        }) === null,
    };
  });

  const memberIds = new Set(rows.map((row) => row.userId));
  let bookedProviders: Omit<GroupMemberView, "role" | "isMe" | "canRemove">[] =
    [];
  if (role === "customer") {
    const bookings = await db.booking.findMany({
      where: {
        customerId: userId,
        status: { in: [...BOOKED_PROVIDER_STATUSES] },
        providerId: { notIn: [...memberIds] },
        provider: { isSuspended: false, deletedAt: null },
      },
      orderBy: { date: "desc" },
      distinct: ["providerId"],
      take: 20,
      select: { provider: { select: GROUP_MEMBER_SELECT } },
    });
    bookedProviders = bookings.map((b) => b.provider);
  }

  return {
    id: conversationId,
    booking: booking
      ? {
          id: booking.id,
          serviceName: booking.service?.name ?? null,
          date: booking.date,
          status: booking.status,
        }
      : null,
    viewerRole: role,
    canManage: managesGroup(role),
    maxMembers: GROUP_CHAT_MAX_MEMBERS,
    members,
    bookedProviders,
  };
}

const ADD_REFUSAL_MESSAGES: Record<AddMemberRefusal, string> = {
  not_allowed: "Only the customer and the provider can add members",
  not_found: "No account that can be added has this email",
  already_member: "This person is already in the group",
  blocked: "This person can't be added to the group",
  group_full: "The group is full",
  not_booked: "You can only add providers you have an accepted booking with",
};

const REMOVE_REFUSAL_MESSAGES: Record<RemoveMemberRefusal, string> = {
  not_allowed: "You can't remove this member",
  cannot_leave: "The customer and the provider can't leave the group",
  crew_active: "Crew stay in the group while their booking is active",
};

/** Writes one "X added / removed Y" line into the thread. */
async function writeSystemLine(
  tx: Prisma.TransactionClient,
  conversationId: string,
  actorId: string,
  event: GroupSystemEvent,
  targetId: string,
) {
  const now = new Date();
  await tx.message.create({
    data: {
      conversationId,
      senderId: actorId,
      receiverId: null,
      type: "system",
      content: encodeGroupSystemMessage({ event, targetId }),
      createdAt: now,
    },
  });
  await tx.conversation.update({
    where: { id: conversationId },
    data: { lastMessageAt: now },
  });
}

/**
 * Adds someone to the group, found by exact email or — for the customer —
 * picked from the providers of their other accepted bookings.
 * `includeHistory` is the adder's choice: whether the new member reads the
 * messages from before they joined.
 */
export async function addBookingGroupMember({
  conversationId,
  actorId,
  email,
  userId: pickedUserId,
  includeHistory,
}: {
  conversationId: string;
  actorId: string;
  email?: string;
  userId?: string;
  includeHistory: boolean;
}) {
  const { booking, role } = await requireGroupMember(conversationId, actorId);
  const via = pickedUserId ? "booked_provider" : "email";

  const targetId =
    pickedUserId ?? (email ? await findUserIdByEmail(email) : null);
  const refuse = (refusal: AddMemberRefusal) =>
    new MessagingError(
      ADD_REFUSAL_MESSAGES[refusal],
      refusal === "not_allowed" ? 403 : 400,
    );

  const facts = {
    adderRole: role,
    via,
    blockedEitherWay: false,
    activeMemberCount: 0,
    hasAcceptedBookingWithTarget: false,
  } as const;
  if (!targetId) {
    throw refuse(addMemberRefusal({ ...facts, target: null }) ?? "not_found");
  }

  const [target, membership, block, activeMemberCount, acceptedBookings] =
    await Promise.all([
      db.user.findUnique({
        where: { id: targetId },
        select: { ...ACCOUNT_STATE, ...GROUP_MEMBER_SELECT },
      }),
      db.conversationParticipant.findUnique({
        where: { conversationId_userId: { conversationId, userId: targetId } },
        select: { leftAt: true },
      }),
      db.blockedUser.findFirst({
        where: {
          OR: [
            { blockerId: actorId, blockedId: targetId },
            { blockerId: targetId, blockedId: actorId },
          ],
        },
        select: { id: true },
      }),
      db.conversationParticipant.count({
        where: { conversationId, ...ACTIVE_MEMBER },
      }),
      via === "booked_provider"
        ? db.booking.count({
            where: {
              customerId: actorId,
              providerId: targetId,
              status: { in: [...BOOKED_PROVIDER_STATUSES] },
            },
          })
        : Promise.resolve(0),
    ]);

  const refusal = addMemberRefusal({
    ...facts,
    target: target
      ? {
          isSuspended: target.isSuspended,
          deletedAt: target.deletedAt,
          isActiveMember: Boolean(membership && !membership.leftAt),
        }
      : null,
    blockedEitherWay: Boolean(block),
    activeMemberCount,
    hasAcceptedBookingWithTarget: acceptedBookings > 0,
  });
  if (refusal || !target) throw refuse(refusal ?? "not_found");

  await db.$transaction(async (tx) => {
    // Two adds at once must not take the group past its size.
    await lockInTransaction(tx, `booking-group-members:${conversationId}`);
    const count = await tx.conversationParticipant.count({
      where: { conversationId, ...ACTIVE_MEMBER },
    });
    if (count >= GROUP_CHAT_MAX_MEMBERS) {
      throw refuse("group_full");
    }
    const now = new Date();
    const membershipData = {
      addedById: actorId,
      joinedAt: now,
      leftAt: null,
      lastReadAt: null,
      historyVisibleFrom: includeHistory ? null : now,
    };
    await tx.conversationParticipant.upsert({
      where: { conversationId_userId: { conversationId, userId: target.id } },
      create: { conversationId, userId: target.id, ...membershipData },
      update: membershipData,
    });
    await writeSystemLine(tx, conversationId, actorId, "added", target.id);
  }, LOCKED_TRANSACTION);

  // Told in the app, like a message: the notification opens the group.
  const [actor, nt] = await Promise.all([
    db.user.findUnique({
      where: { id: actorId },
      select: { name: true, firstName: true },
    }),
    getTranslations("libServices.notifications"),
  ]);
  const actorName = actor?.firstName ?? actor?.name ?? nt("fallback.person");
  await notify({
    userId: target.id,
    type: "NEW_MESSAGE",
    title: nt("message.groupAddedTitle", { actorName }),
    message: nt("message.groupAddedBody", {
      actorName,
      serviceName: booking?.service?.name ?? nt("message.groupFallbackName"),
    }),
    data: { conversationId },
  });

  return { id: target.id };
}

/**
 * Takes a member out of the group — or, when they are the same person,
 * lets a member leave. The row stays with leftAt set (see the schema).
 */
export async function removeBookingGroupMember({
  conversationId,
  actorId,
  targetId,
}: {
  conversationId: string;
  actorId: string;
  targetId: string;
}) {
  const { booking, role } = await requireGroupMember(conversationId, actorId);
  const target = await db.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId: targetId } },
    select: { leftAt: true },
  });
  if (!target || target.leftAt) {
    throw new MessagingError("This person is not in the group", 404);
  }

  const refusal = removeMemberRefusal({
    actorId,
    actorRole: role,
    targetId,
    targetRole: groupMemberRole(targetId, booking, crewProviderIds(booking)),
    targetCrewActive: crewIsActive(booking, targetId),
  });
  if (refusal) {
    throw new MessagingError(REMOVE_REFUSAL_MESSAGES[refusal], 403);
  }

  await db.$transaction(async (tx) => {
    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId: targetId } },
      data: { leftAt: new Date() },
    });
    await writeSystemLine(
      tx,
      conversationId,
      actorId,
      actorId === targetId ? "left" : "removed",
      targetId,
    );
  });
}
