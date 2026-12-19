import { getTranslations } from "next-intl/server";

// MESSAGES_PAGE_SIZE is shared with the chat panel, which reads a full page
// as the sign that older messages exist.
import { MESSAGES_PAGE_SIZE } from "@/hooks/polling-policy";
import { appUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import {
  isUniqueViolation,
  LOCKED_TRANSACTION,
  lockInTransaction,
} from "@/lib/db-lock";
import {
  UploadVerificationError,
  verifyPurposeImageUpload,
} from "@/lib/media/cloudinary";
import { newMessageEmailHtml } from "@/lib/email";
import {
  canSeeMessage,
  decodeGroupSystemMessage,
  directMessageRefusal,
  groupUnreadSince,
  isAccountUnavailable,
  type AccountFacts,
  type DirectMessageRefusal,
} from "@/lib/messaging/rules";
import { hasPublicPage, PUBLIC_PAGE_PROFILES } from "@/lib/public-page";
import { messagePreview } from "@/lib/notifications";
import { notify } from "@/services/notification";

const PAGE_SIZE = 20;

const PARTY_SELECT = {
  id: true,
  name: true,
  firstName: true,
  avatar: true,
  username: true,
  // A provider's public identity is their Profile.displayName, which is what
  // /profile/[username] shows. Without it the chat UI fell back to the
  // account holder's personal name and disagreed with their own profile —
  // see lib/party-name.ts.
  // The same rows decide whether "Xem hồ sơ" has a page to open: a customer
  // has a username and none of these (lib/public-page.ts).
  profiles: {
    where: PUBLIC_PAGE_PROFILES,
    select: { displayName: true },
    orderBy: { role: "asc" },
    take: 1,
  },
} as const;

// The other person in a conversation, with what it takes to know whether
// their page is public and whether they may still be written to. None of
// the three account facts leaves this file.
const LISTED_PARTY_SELECT = {
  ...PARTY_SELECT,
  isSuspended: true,
  deletedAt: true,
  roles: { where: { active: true }, select: { role: true } },
} as const;

/**
 * What the other members of a booking group see of each other: a name and a
 * picture. Never an email, a phone or a handle — some of them were added by
 * email by someone else and know nobody else in the group (task 54).
 */
export const GROUP_MEMBER_SELECT = {
  id: true,
  name: true,
  firstName: true,
  avatar: true,
  profiles: {
    where: PUBLIC_PAGE_PROFILES,
    select: { displayName: true },
    orderBy: { role: "asc" },
    take: 1,
  },
} as const;

/** A participant row that is still in the conversation. */
export const ACTIVE_MEMBER = { leftAt: null } as const;

export class MessagingError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404,
    /** Lets a route answer in the user's language instead of this English. */
    public code?: "blocked" | DirectMessageRefusal,
  ) {
    super(message);
    this.name = "MessagingError";
  }
}

/** The account facts the messaging rules need, for each id given. */
export async function loadAccountFacts(userIds: readonly string[]) {
  const users = await db.user.findMany({
    where: { id: { in: [...new Set(userIds)] } },
    select: {
      id: true,
      isSuspended: true,
      deletedAt: true,
      roles: { where: { active: true }, select: { role: true } },
    },
  });
  return new Map<string, AccountFacts>(
    users.map((user) => [
      user.id,
      {
        roles: user.roles.map((row) => row.role),
        isSuspended: user.isSuspended,
        deletedAt: user.deletedAt,
      },
    ]),
  );
}

const DIRECT_REFUSAL_MESSAGES: Record<DirectMessageRefusal, string> = {
  recipient_unavailable: "This account can no longer receive messages",
  customer_to_customer: "Customers can't message each other one to one",
};

function directRefusalError(refusal: DirectMessageRefusal) {
  return new MessagingError(DIRECT_REFUSAL_MESSAGES[refusal], 403, refusal);
}

/** Whether `blockerId` has blocked `blockedId` — one direction only. */
export async function hasBlocked(blockerId: string, blockedId: string) {
  const block = await db.blockedUser.findUnique({
    where: { blockerId_blockedId: { blockerId, blockedId } },
    select: { id: true },
  });
  return Boolean(block);
}

async function isBlocked(userId: string, otherUserId: string) {
  const block = await db.blockedUser.findFirst({
    where: {
      OR: [
        { blockerId: userId, blockedId: otherUserId },
        { blockerId: otherUserId, blockedId: userId },
      ],
    },
  });
  return Boolean(block);
}

/**
 * Unread messages per booking group for this member: newer than what they
 * have read (or than when they joined), and never older than what they may
 * see. One query for every group they are in. A group message has no
 * receiver, so Message.readAt says nothing here.
 */
async function groupUnreadByConversation(
  userId: string,
  conversationIds?: readonly string[],
) {
  const memberships = await db.conversationParticipant.findMany({
    where: {
      userId,
      ...ACTIVE_MEMBER,
      conversation: { kind: "BOOKING_GROUP" },
      ...(conversationIds
        ? { conversationId: { in: [...conversationIds] } }
        : {}),
    },
    select: {
      conversationId: true,
      lastReadAt: true,
      joinedAt: true,
      historyVisibleFrom: true,
    },
  });
  if (memberships.length === 0) return new Map<string, number>();
  const rows = await db.message.groupBy({
    by: ["conversationId"],
    where: {
      senderId: { not: userId },
      // "X added Y" is not something to read.
      type: { not: "system" },
      OR: memberships.map((member) => ({
        conversationId: member.conversationId,
        createdAt: { gt: groupUnreadSince(member) },
      })),
    },
    _count: true,
  });
  return new Map(rows.map((row) => [row.conversationId, row._count]));
}

export async function listConversations(userId: string, page = 1) {
  const participantRows = await db.conversationParticipant.findMany({
    where: { userId, ...ACTIVE_MEMBER },
    include: {
      conversation: {
        include: {
          participants: {
            where: ACTIVE_MEMBER,
            include: { user: { select: LISTED_PARTY_SELECT } },
          },
          messages: { orderBy: { createdAt: "desc" }, take: 1 },
          booking: {
            select: {
              id: true,
              date: true,
              service: { select: { name: true } },
            },
          },
        },
      },
    },
    orderBy: { conversation: { lastMessageAt: "desc" } },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  // One batched groupBy for the whole page instead of a per-conversation
  // db.message.count() in the loop below — this list is polled from
  // /dashboard/messages, so avoiding N+1 here matters more than most reads.
  const conversationIds = participantRows.map((row) => row.conversationId);
  const [unreadRows, groupUnread, viewerFacts] = await Promise.all([
    db.message.groupBy({
      by: ["conversationId"],
      where: {
        conversationId: { in: conversationIds },
        receiverId: userId,
        readAt: null,
      },
      _count: true,
    }),
    groupUnreadByConversation(userId, conversationIds),
    loadAccountFacts([userId]),
  ]);
  const unreadByConversation = new Map(
    unreadRows.map((r) => [r.conversationId, r._count]),
  );
  const viewer = viewerFacts.get(userId) ?? {
    roles: [],
    isSuspended: false,
    deletedAt: null,
  };

  const results = participantRows.map((row) => {
    const { conversation } = row;
    const newest = conversation.messages[0] ?? null;

    if (conversation.kind === "BOOKING_GROUP") {
      const members = conversation.participants
        .filter((p) => p.userId !== userId)
        .map(({ user }) => ({
          id: user.id,
          name: user.name,
          firstName: user.firstName,
          avatar: user.avatar,
          profiles: user.profiles,
        }));
      return {
        id: conversation.id,
        kind: "BOOKING_GROUP" as const,
        otherUser: null,
        group: {
          bookingId: conversation.booking?.id ?? null,
          serviceName: conversation.booking?.service?.name ?? null,
          date: conversation.booking?.date ?? null,
          members,
          memberCount: conversation.participants.length,
        },
        readOnlyReason: null,
        // A member added "from now on" must not read the thread's last
        // line from before they came in, even as a preview.
        lastMessage:
          newest && canSeeMessage(newest.createdAt, row.historyVisibleFrom)
            ? newest
            : null,
        lastMessageAt: conversation.lastMessageAt,
        unreadCount: groupUnread.get(row.conversationId) ?? 0,
      };
    }

    const other = conversation.participants.find(
      (p) => p.userId !== userId,
    )?.user;

    let otherUser = null;
    let readOnlyReason: DirectMessageRefusal | null = null;
    if (other) {
      const { isSuspended, deletedAt, roles, ...party } = other;
      otherUser = {
        ...party,
        hasPublicPage: hasPublicPage({ ...party, isSuspended, deletedAt }),
      };
      // An existing thread stays readable; this replaces its composer with
      // the reason a new message would be refused.
      readOnlyReason = directMessageRefusal(viewer, {
        roles: roles.map((r) => r.role),
        isSuspended,
        deletedAt,
      });
    }

    return {
      id: conversation.id,
      kind: "DIRECT" as const,
      otherUser,
      group: null,
      readOnlyReason,
      lastMessage: newest,
      lastMessageAt: conversation.lastMessageAt,
      unreadCount: unreadByConversation.get(row.conversationId) ?? 0,
    };
  });

  // A direct conversation whose other side is gone has nothing to show.
  return results.filter(
    (r) => r.kind === "BOOKING_GROUP" || r.otherUser !== null,
  );
}

export async function getUnreadConversationCount(userId: string) {
  const [rows, groupUnread] = await Promise.all([
    db.message.groupBy({
      by: ["conversationId"],
      where: { receiverId: userId, readAt: null },
    }),
    groupUnreadByConversation(userId),
  ]);
  return rows.length + groupUnread.size;
}

/**
 * Unread messages, one to one and in booking groups together — the number
 * the dashboard cards show.
 */
export async function countUnreadMessages(userId: string) {
  const [direct, groupUnread] = await Promise.all([
    db.message.count({ where: { receiverId: userId, readAt: null } }),
    groupUnreadByConversation(userId),
  ]);
  let total = direct;
  for (const count of groupUnread.values()) total += count;
  return total;
}

/**
 * The one direct conversation between two people, created if there is none.
 *
 * An existing thread is always handed back, so it can be read; only a new
 * one is subject to the messaging rules (lib/messaging/rules.ts). `trusted`
 * is for the booking service, which posts the booking card itself.
 */
export async function getOrCreateConversation(
  userId: string,
  otherUserId: string,
  { trusted = false }: { trusted?: boolean } = {},
) {
  if (userId === otherUserId) {
    throw new MessagingError("You can't message yourself", 400);
  }

  const otherUser = await db.user.findUnique({
    where: { id: otherUserId, deletedAt: null },
  });
  if (!otherUser) {
    throw new MessagingError("User not found", 404);
  }

  if (await isBlocked(userId, otherUserId)) {
    throw new MessagingError("You can't message this user", 403, "blocked");
  }

  // DIRECT only: two people who share a booking group are not thereby in
  // a one-to-one conversation.
  const existing = await db.conversationParticipant.findFirst({
    where: {
      userId,
      conversation: {
        kind: "DIRECT",
        participants: { some: { userId: otherUserId } },
      },
    },
    select: { conversationId: true },
  });

  if (existing) return existing.conversationId;

  if (!trusted) {
    const facts = await loadAccountFacts([userId, otherUserId]);
    const sender = facts.get(userId);
    const recipient = facts.get(otherUserId);
    const refusal =
      sender && recipient ? directMessageRefusal(sender, recipient) : null;
    if (refusal) throw directRefusalError(refusal);
  }

  // Nothing in the schema says "one conversation per pair", so the look-up
  // and the insert have to happen as one step: both people pressing "Nhắn
  // tin" on each other at the same moment (or one person pressing twice)
  // each found nothing and each created one, and the two halves of the chat
  // then lived in different threads. The pair's key is the same whichever
  // side asks.
  //
  // The lock serialises this path; Conversation.pairKey (unique) makes the
  // database refuse a second thread for the pair even if something skips
  // it. Should that ever happen, the loser reads the winner's thread.
  const pairKey = conversationPairKey(userId, otherUserId);
  try {
    return await db.$transaction(async (tx) => {
      await lockInTransaction(tx, `conversation:${pairKey}`);
      const again = await tx.conversationParticipant.findFirst({
        where: {
          userId,
          conversation: {
            kind: "DIRECT",
            participants: { some: { userId: otherUserId } },
          },
        },
        select: { conversationId: true },
      });
      if (again) return again.conversationId;

      const conversation = await tx.conversation.create({
        data: {
          pairKey,
          participants: {
            createMany: { data: [{ userId }, { userId: otherUserId }] },
          },
        },
      });
      return conversation.id;
    }, LOCKED_TRANSACTION);
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const winner = await db.conversation.findUnique({
      where: { pairKey },
      select: { id: true },
    });
    if (!winner) throw err;
    return winner.id;
  }
}

/** One direct conversation per pair: the same key whichever side asks. */
export function conversationPairKey(userId: string, otherUserId: string) {
  return [userId, otherUserId].sort().join(":");
}

/**
 * The caller's membership of a conversation, with the conversation's kind.
 * A member who left or was removed from a group is no longer part of it.
 */
export async function requireParticipant(
  conversationId: string,
  userId: string,
) {
  const participant = await db.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    include: { conversation: { select: { kind: true, bookingId: true } } },
  });
  if (!participant || participant.leftAt) {
    throw new MessagingError("You are not part of this conversation", 403);
  }
  return participant;
}

export async function listMessages({
  conversationId,
  userId,
  cursor,
}: {
  conversationId: string;
  userId: string;
  cursor?: string;
}) {
  const membership = await requireParticipant(conversationId, userId);
  const isGroup = membership.conversation.kind === "BOOKING_GROUP";

  const messages = await db.message.findMany({
    where: {
      conversationId,
      // A member added "from now on" reads nothing from before that.
      ...(membership.historyVisibleFrom
        ? { createdAt: { gte: membership.historyVisibleFrom } }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: MESSAGES_PAGE_SIZE,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  // Message.bookingId is a loose scalar reference (no formal Prisma
  // relation to Booking, to avoid coupling the two models together) — so
  // booking_link summaries are fetched separately and merged in.
  const bookingIds = messages
    .map((m) => m.bookingId)
    .filter((id): id is string => Boolean(id));
  const bookings = bookingIds.length
    ? await db.booking.findMany({
        where: {
          id: { in: bookingIds },
          // A legacy or malformed message must not turn chat into an IDOR
          // oracle. Only hydrate summaries for bookings the current viewer
          // participates in, even though the conversation itself is valid.
          OR: [{ customerId: userId }, { providerId: userId }],
        },
        select: {
          id: true,
          date: true,
          startTime: true,
          status: true,
          service: { select: { name: true } },
        },
      })
    : [];
  const bookingById = new Map(bookings.map((b) => [b.id, b]));

  // In a group the panel shows who wrote each message, and "X added Y" for
  // the system lines — both by name only (GROUP_MEMBER_SELECT). Looked up
  // here rather than stored, so a later name change or a deleted account
  // reads the same everywhere.
  const people = new Map<string, GroupPerson>();
  if (isGroup) {
    const ids = new Set<string>();
    for (const m of messages) {
      ids.add(m.senderId);
      if (m.type === "system") {
        const payload = decodeGroupSystemMessage(m.content);
        if (payload) ids.add(payload.targetId);
      }
    }
    const users = await db.user.findMany({
      where: { id: { in: [...ids] } },
      select: GROUP_MEMBER_SELECT,
    });
    for (const user of users) people.set(user.id, user);
  }

  return messages.reverse().map((m) => {
    const system =
      isGroup && m.type === "system"
        ? decodeGroupSystemMessage(m.content)
        : null;
    return {
      ...m,
      booking: m.bookingId ? (bookingById.get(m.bookingId) ?? null) : null,
      sender: isGroup ? (people.get(m.senderId) ?? null) : null,
      system: system
        ? {
            event: system.event,
            target: people.get(system.targetId) ?? null,
          }
        : null,
    };
  });
}

type GroupPerson = {
  id: string;
  name: string | null;
  firstName: string | null;
  avatar: string | null;
  profiles: { displayName: string | null }[];
};

export async function sendMessage({
  conversationId,
  senderId,
  content,
  type = "text",
  mediaUrl,
  mediaPublicId,
  bookingId,
}: {
  conversationId: string;
  senderId: string;
  content: string;
  type?: string;
  mediaUrl?: string;
  mediaPublicId?: string;
  bookingId?: string;
}) {
  const membership = await requireParticipant(conversationId, senderId);
  const isGroup = membership.conversation.kind === "BOOKING_GROUP";

  const conversation = await db.conversation.findUnique({
    where: { id: conversationId },
    include: { participants: { where: ACTIVE_MEMBER } },
  });
  if (!conversation) throw new MessagingError("Conversation not found", 404);

  // A group message goes to every member and has no single receiver. Block
  // lists do not silence a group: someone who blocked another member can
  // leave, or ask the customer or provider to remove them (task 54).
  let receiverId: string | null = null;
  if (!isGroup) {
    receiverId =
      conversation.participants.find((p) => p.userId !== senderId)?.userId ??
      null;
    if (!receiverId)
      throw new MessagingError("Conversation has no other participant", 400);

    if (await isBlocked(senderId, receiverId)) {
      throw new MessagingError("You can't message this user", 403, "blocked");
    }

    // The booking card is posted by the booking service when a request is
    // made, which has already decided the two may deal with each other.
    if (type !== "booking_link") {
      const facts = await loadAccountFacts([senderId, receiverId]);
      const sender = facts.get(senderId);
      const recipient = facts.get(receiverId);
      const refusal =
        sender && recipient ? directMessageRefusal(sender, recipient) : null;
      if (refusal) throw directRefusalError(refusal);
    }
  }

  if (type === "booking_link") {
    if (!bookingId) {
      throw new MessagingError("Booking link is missing a booking", 400);
    }

    const booking = await db.booking.findUnique({
      where: { id: bookingId },
      select: { customerId: true, providerId: true },
    });
    const bookingParties = booking
      ? new Set([booking.customerId, booking.providerId])
      : null;
    if (
      !receiverId ||
      !bookingParties?.has(senderId) ||
      !bookingParties.has(receiverId)
    ) {
      throw new MessagingError("Booking is not part of this conversation", 403);
    }
  }

  if (type === "image") {
    if (!mediaUrl || !mediaPublicId) {
      throw new MessagingError("Uploaded media could not be verified", 400);
    }
    try {
      await verifyPurposeImageUpload({
        publicId: mediaPublicId,
        url: mediaUrl,
        userId: senderId,
        purpose: "chat",
      });
    } catch (error) {
      if (error instanceof UploadVerificationError) {
        throw new MessagingError("Uploaded media could not be verified", 400);
      }
      throw error;
    }
  }

  const [message] = await db.$transaction([
    db.message.create({
      data: {
        conversationId,
        senderId,
        receiverId,
        content,
        type,
        mediaUrl,
        bookingId,
      },
      include: { sender: { select: PARTY_SELECT } },
    }),
    db.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    }),
  ]);

  const sender = await db.user.findUnique({
    where: { id: senderId },
    select: PARTY_SELECT,
  });

  // No live real-time transport in this environment (Pusher/Socket.io need
  // credentials this project doesn't have) — the chat panel polls for new
  // messages instead. This just handles the "recipient isn't looking"
  // case: in-app + email notification, same as any other notify() call.
  const nt = await getTranslations("libServices.notifications");
  const senderName = sender?.firstName ?? sender?.name ?? nt("fallback.person");
  const preview =
    type === "image" ? nt("message.imagePreview") : messagePreview(content);

  // Email only for real person-to-person messages, and at most once per
  // conversation per recipient per 15 minutes (NOTIFICATION_POLICY's
  // throttleMs) so a rapid back-and-forth doesn't become an inbox flood.
  // System "booking_link" messages are covered by the booking email.
  const emailable = type === "text" || type === "image";
  const emailT = emailable ? await getTranslations("libServices.email") : null;

  // Every other member of a group who can still be reached; the one
  // receiver of a direct message.
  let recipients: string[] = receiverId ? [receiverId] : [];
  if (isGroup) {
    const others = conversation.participants
      .map((p) => p.userId)
      .filter((id) => id !== senderId);
    const reachable = await db.user.findMany({
      where: { id: { in: others } },
      select: { id: true, isSuspended: true, deletedAt: true },
    });
    recipients = reachable
      .filter((user) => !isAccountUnavailable(user))
      .map((user) => user.id);
  }

  for (const recipientId of recipients) {
    await notify({
      userId: recipientId,
      type: "NEW_MESSAGE",
      title: isGroup
        ? nt("message.groupTitle", { senderName })
        : nt("message.title", { senderName }),
      message: nt("message.body", { senderName, preview }),
      data: { conversationId },
      email:
        emailable && emailT
          ? {
              subject: emailT("newMessage.subject"),
              html: newMessageEmailHtml({
                t: emailT,
                senderName,
                preview,
                conversationUrl: appUrl(
                  `/dashboard/messages?c=${conversationId}`,
                ),
              }),
              dedupe: [conversationId],
            }
          : undefined,
    });
  }

  return message;
}

export async function markConversationRead(
  conversationId: string,
  userId: string,
) {
  await requireParticipant(conversationId, userId);

  // In a group only lastReadAt moves: its messages have no receiver, and
  // the updateMany below simply finds nothing there.
  await db.$transaction([
    db.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt: new Date() },
    }),
    db.message.updateMany({
      where: { conversationId, receiverId: userId, readAt: null },
      data: { readAt: new Date() },
    }),
  ]);
}

export async function blockUser(
  blockerId: string,
  blockedId: string,
  reason?: string,
) {
  if (blockerId === blockedId)
    throw new MessagingError("You can't block yourself", 400);
  await db.blockedUser
    .upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      create: { blockerId, blockedId, reason },
      update: { reason },
    })
    // A double press: the other request inserted the row first. The person
    // is blocked, which is what was asked for.
    .catch((error: unknown) => {
      if (!isUniqueViolation(error)) throw error;
    });
}

export async function unblockUser(blockerId: string, blockedId: string) {
  await db.blockedUser.deleteMany({ where: { blockerId, blockedId } });
}
