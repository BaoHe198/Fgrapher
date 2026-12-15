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
// their page is public. Neither flag leaves this file.
const LISTED_PARTY_SELECT = {
  ...PARTY_SELECT,
  isSuspended: true,
  deletedAt: true,
} as const;

export class MessagingError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404,
    /** Lets a route answer in the user's language instead of this English. */
    public code?: "blocked",
  ) {
    super(message);
    this.name = "MessagingError";
  }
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

export async function listConversations(userId: string, page = 1) {
  const participantRows = await db.conversationParticipant.findMany({
    where: { userId },
    include: {
      conversation: {
        include: {
          participants: {
            include: { user: { select: LISTED_PARTY_SELECT } },
          },
          messages: { orderBy: { createdAt: "desc" }, take: 1 },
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
  const unreadRows = await db.message.groupBy({
    by: ["conversationId"],
    where: {
      conversationId: { in: participantRows.map((row) => row.conversationId) },
      receiverId: userId,
      readAt: null,
    },
    _count: true,
  });
  const unreadByConversation = new Map(
    unreadRows.map((r) => [r.conversationId, r._count]),
  );

  const results = participantRows.map((row) => {
    const other = row.conversation.participants.find(
      (p) => p.userId !== userId,
    )?.user;
    const lastMessage = row.conversation.messages[0] ?? null;

    let otherUser = null;
    if (other) {
      const { isSuspended, deletedAt, ...party } = other;
      otherUser = {
        ...party,
        hasPublicPage: hasPublicPage({ ...party, isSuspended, deletedAt }),
      };
    }

    return {
      id: row.conversation.id,
      otherUser,
      lastMessage,
      lastMessageAt: row.conversation.lastMessageAt,
      unreadCount: unreadByConversation.get(row.conversationId) ?? 0,
    };
  });

  // A plain `!== null` filter doesn't narrow the element type on its own —
  // this type predicate lets callers (page.tsx passes this straight into
  // a ConversationSummary[]-typed prop) see that otherUser is guaranteed
  // non-null after filtering, matching what was already true at runtime.
  return results.filter(
    (r): r is typeof r & { otherUser: NonNullable<typeof r.otherUser> } =>
      r.otherUser !== null,
  );
}

export async function getUnreadConversationCount(userId: string) {
  const rows = await db.message.groupBy({
    by: ["conversationId"],
    where: { receiverId: userId, readAt: null },
  });
  return rows.length;
}

export async function getOrCreateConversation(
  userId: string,
  otherUserId: string,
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

  const existing = await db.conversationParticipant.findFirst({
    where: {
      userId,
      conversation: { participants: { some: { userId: otherUserId } } },
    },
    select: { conversationId: true },
  });

  if (existing) return existing.conversationId;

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
          conversation: { participants: { some: { userId: otherUserId } } },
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

async function requireParticipant(conversationId: string, userId: string) {
  const participant = await db.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  if (!participant) {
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
  await requireParticipant(conversationId, userId);

  const messages = await db.message.findMany({
    where: { conversationId },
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

  return messages.reverse().map((m) => ({
    ...m,
    booking: m.bookingId ? (bookingById.get(m.bookingId) ?? null) : null,
  }));
}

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
  await requireParticipant(conversationId, senderId);

  const conversation = await db.conversation.findUnique({
    where: { id: conversationId },
    include: { participants: true },
  });
  if (!conversation) throw new MessagingError("Conversation not found", 404);

  const receiverId = conversation.participants.find(
    (p) => p.userId !== senderId,
  )?.userId;
  if (!receiverId)
    throw new MessagingError("Conversation has no other participant", 400);

  if (await isBlocked(senderId, receiverId)) {
    throw new MessagingError("You can't message this user", 403, "blocked");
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
    if (!bookingParties?.has(senderId) || !bookingParties.has(receiverId)) {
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

  await notify({
    userId: receiverId,
    type: "NEW_MESSAGE",
    title: nt("message.title", { senderName }),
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

  return message;
}

export async function markConversationRead(
  conversationId: string,
  userId: string,
) {
  await requireParticipant(conversationId, userId);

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
