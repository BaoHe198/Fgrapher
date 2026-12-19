import { redactContactInfo } from "@/lib/privacy/booking-contact";
import type { ConsentPurpose } from "@prisma/client";

import {
  revalidatePublicProfile,
  revalidateProfileUsername,
} from "@/lib/cache";
import { anonymisedEmailFor } from "@/lib/account/closure";
import { db } from "@/lib/db";
import { LOCKED_TRANSACTION, lockInTransaction } from "@/lib/db-lock";
import {
  accountMediaAssets,
  queueCloudDeletion,
} from "@/services/media-cleanup";

interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

// Always inserts a NEW row — never updates a previous one — so the full
// grant/revoke history for a user/purpose is always reconstructable (see
// prisma/schema.prisma's ConsentRecord comment). `granted` decides
// whether this row represents a grant event (grantedAt set) or a revoke
// event (revokedAt set), never both.
export async function recordConsent({
  userId,
  purpose,
  granted,
  policyVersion,
  ipAddress,
  userAgent,
}: {
  userId: string;
  purpose: ConsentPurpose;
  granted: boolean;
  policyVersion: string;
} & RequestMeta) {
  const now = new Date();
  return db.consentRecord.create({
    data: {
      userId,
      purpose,
      granted,
      policyVersion,
      grantedAt: granted ? now : null,
      revokedAt: granted ? null : now,
      ipAddress,
      userAgent,
    },
  });
}

// The most recent ConsentRecord row for this (userId, purpose) decides
// current status — false if none exists yet (never granted).
export async function hasConsent(
  userId: string,
  purpose: ConsentPurpose,
): Promise<boolean> {
  const latest = await db.consentRecord.findFirst({
    where: { userId, purpose },
    orderBy: { createdAt: "desc" },
    select: { granted: true },
  });
  return latest?.granted ?? false;
}

export async function logAudit({
  actorId,
  action,
  targetType,
  targetId,
  metadata,
  ipAddress,
  userAgent,
}: {
  actorId?: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
} & RequestMeta) {
  return db.auditLog.create({
    data: {
      actorId,
      action,
      targetType,
      targetId,
      metadata: metadata as never,
      ipAddress,
      userAgent,
    },
  });
}

// Gathers every personally-identifying / user-generated record into one
// JSON export — the "tải về dữ liệu của tôi" feature. passwordHash is
// deliberately excluded even though it's technically "about" the user;
// exporting a hash serves no purpose for the user and is one less place
// a leak of the export file would matter.
export async function exportUserData(userId: string) {
  const [
    user,
    roles,
    profiles,
    bookingsAsCustomer,
    bookingsAsProvider,
    reviewsWritten,
    reviewsReceived,
    consentRecords,
    orders,
    stockAlerts,
    savedPhotos,
    serviceRequests,
    requestOffers,
    posts,
    comments,
    products,
    productReviews,
    savedProfiles,
    savedLists,
    following,
    calendarEntries,
    bookingNotes,
    placesProposed,
    placePhotos,
  ] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        firstName: true,
        lastName: true,
        username: true,
        phone: true,
        location: true,
        bio: true,
        dateOfBirth: true,
        createdAt: true,
      },
    }),
    db.userRole.findMany({
      where: { userId },
      select: { role: true, active: true, createdAt: true },
    }),
    db.profile.findMany({ where: { userId } }),
    db.booking.findMany({ where: { customerId: userId } }),
    db.booking.findMany({ where: { providerId: userId } }),
    db.review.findMany({ where: { reviewerId: userId } }),
    db.review.findMany({ where: { reviewedId: userId } }),
    db.consentRecord.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
    }),
    db.order.findMany({ where: { customerId: userId } }),
    // "Báo cho tôi khi có hàng" requests: what this person wanted to buy.
    db.stockAlert.findMany({
      where: { userId },
      select: {
        productId: true,
        notifiedAt: true,
        createdAt: true,
        product: { select: { name: true } },
      },
    }),
    // "Bảng ý tưởng": the photos this person pinned, and whose they are.
    db.savedMedia.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        mediaId: true,
        createdAt: true,
        media: {
          select: {
            url: true,
            profile: { select: { displayName: true, role: true } },
          },
        },
      },
    }),
    // Everything below is content this person wrote or a choice they made,
    // and none of it was in the export: F Booking requests and offers,
    // community posts and comments, Chợ F listings and product reviews, the
    // artists they saved and the people they follow.
    db.serviceRequest.findMany({
      where: { customerId: userId },
      include: { references: { select: { mediaUrl: true } } },
    }),
    db.requestOffer.findMany({
      where: { providerId: userId },
      include: { request: { select: { code: true, title: true } } },
    }),
    db.post.findMany({
      where: { userId, deletedAt: null },
      include: { media: { select: { url: true } } },
    }),
    db.comment.findMany({
      where: { userId, deletedAt: null },
      select: { postId: true, content: true, createdAt: true },
    }),
    db.product.findMany({
      where: { userId, deletedAt: null },
      include: { images: { select: { url: true } } },
    }),
    db.productReview.findMany({ where: { reviewerId: userId } }),
    db.savedProfile.findMany({
      where: { userId },
      select: {
        profileId: true,
        createdAt: true,
        // Which of their own lists it is in, by the name they gave it.
        list: { select: { name: true } },
      },
    }),
    // The lists themselves: the names are the person's own words. Whether a
    // list is shared by link and since when, but not the link's token.
    db.savedList.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: { name: true, createdAt: true, sharedAt: true },
    }),
    db.follow.findMany({
      where: { followerId: userId },
      select: {
        createdAt: true,
        following: { select: { username: true, name: true } },
      },
    }),
    // The provider's own calendar: jobs they wrote in (with whatever they
    // recorded about the client) and their private notes on bookings.
    db.calendarEntry.findMany({
      where: { userId },
      orderBy: { startAt: "asc" },
    }),
    db.bookingNote.findMany({
      where: { userId },
      select: { bookingId: true, note: true, updatedAt: true },
    }),
    // Photo spots they proposed and the photos they uploaded for them.
    db.place.findMany({
      where: { submittedById: userId },
      select: {
        id: true,
        name: true,
        description: true,
        reviewStatus: true,
        moderationNote: true,
        createdAt: true,
        deletedAt: true,
      },
    }),
    db.placeMedia.findMany({
      where: { uploaderId: userId },
      select: {
        placeId: true,
        url: true,
        caption: true,
        moderationStatus: true,
        rightsConfirmedAt: true,
        createdAt: true,
        deletedAt: true,
      },
    }),
  ]);

  // Booking group chats (task 54, 18/12/2026): the groups this person is or
  // was in, and what they wrote there. Only their own messages, so a
  // member added "from now on" gets nothing from before they joined.
  const groupChats = await db.conversationParticipant.findMany({
    where: { userId, conversation: { kind: "BOOKING_GROUP" } },
    select: {
      joinedAt: true,
      leftAt: true,
      historyVisibleFrom: true,
      conversation: {
        select: {
          bookingId: true,
          messages: {
            where: { senderId: userId, type: { in: ["text", "image"] } },
            orderBy: { createdAt: "asc" },
            select: {
              content: true,
              type: true,
              mediaUrl: true,
              createdAt: true,
            },
          },
        },
      },
    },
  });

  // One-to-one messages this person wrote (18/12/2026: they had never been
  // in the export). Same rule as the groups above: only their own words,
  // since the other side's messages are that person's data. The
  // conversation id lets them group the messages by thread.
  const directMessagesSent = await db.message.findMany({
    where: {
      senderId: userId,
      type: { in: ["text", "image"] },
      conversation: { kind: "DIRECT" },
    },
    orderBy: { createdAt: "asc" },
    select: {
      conversationId: true,
      content: true,
      type: true,
      mediaUrl: true,
      createdAt: true,
    },
  });

  return {
    exportedAt: new Date().toISOString(),
    user,
    roles,
    profiles,
    bookingsAsCustomer,
    bookingsAsProvider: bookingsAsProvider.map((booking) =>
      redactContactInfo(booking, userId),
    ),
    reviewsWritten,
    reviewsReceived,
    consentHistory: consentRecords,
    orders,
    stockAlerts,
    savedPhotos,
    serviceRequests,
    requestOffers,
    posts,
    comments,
    products,
    productReviews,
    savedProfiles,
    savedLists,
    following,
    calendarEntries,
    bookingNotes,
    placesProposed,
    placePhotos,
    groupChats: groupChats.map(({ conversation, ...membership }) => ({
      bookingId: conversation.bookingId,
      ...membership,
      messagesSent: conversation.messages,
    })),
    directMessagesSent,
  };
}

export async function requestDataExport(userId: string) {
  return db.dataRequest.create({
    data: { userId, type: "EXPORT", status: "PENDING" },
  });
}

/**
 * The account's open deletion request, creating it if there is none.
 * `created` says which. Look-up and insert are one step: the route used to
 * look first and insert after, and two presses on "Yêu cầu xóa tài khoản"
 * filed two requests for an admin to process.
 */
export async function requestDeletion(userId: string) {
  return db.$transaction(async (tx) => {
    await lockInTransaction(tx, `deletion-request:${userId}`);
    const pending = await tx.dataRequest.findFirst({
      where: {
        userId,
        type: "DELETION",
        status: { in: ["PENDING", "PROCESSING"] },
      },
    });
    if (pending) return { request: pending, created: false };
    const request = await tx.dataRequest.create({
      data: { userId, type: "DELETION", status: "PENDING" },
    });
    return { request, created: true };
  }, LOCKED_TRANSACTION);
}

const DELETED_USER_LABEL = "Người dùng đã xóa";

// Anonymizes rather than hard-deletes the User row itself, and anything
// the OTHER party in a relationship needs to keep (completed bookings,
// written reviews) — only the row's PII is stripped, id and the rows
// that reference it stay valid. Hard-deletes what's unambiguously this
// user's own content: portfolio media (cascades from deleting Profile),
// services (same cascade), and every message they sent or received. The
// Cloudinary files behind what is removed are queued for deletion in the
// same transaction (services/media-cleanup.ts).
//
// Anything added to this function that holds personal data must be added to
// exportUserData() above as well, and the other way round.
export async function processDeletion(userId: string, requestId?: string) {
  // Captured before the transaction nulls it — the reviver in
  // revalidatePublicProfile can't resolve a username that no longer exists.
  const before = await db.user.findUnique({
    where: { id: userId },
    select: {
      username: true,
      email: true,
      profiles: { select: { id: true } },
    },
  });

  // First, close whatever is still in motion with other people (upcoming
  // bookings, open requests, pending offers) through the functions that own
  // those changes, so the other side is told by name — see
  // services/account-closure.ts. Imported here, not at the top: that module
  // reaches bookings and offers, which import logAudit from this one.
  const { windDownAccount } = await import("@/services/account-closure");
  await windDownAccount(userId);

  // Identity documents do not wait out their 90 days once the person has
  // asked to be erased. The verification outcome itself (status, date,
  // reviewer, ID-number hash) stays on the role rows as the audit trail.
  const { purgeKycDocumentsNow } = await import("@/services/verification");
  await purgeKycDocumentsNow({ userId }, "account_deleted");

  // Read while the rows still name them; queued inside the transaction
  // below, which removes those rows.
  const files = await accountMediaAssets(userId);

  const now = new Date();
  // Posts whose like/comment counters must be recounted afterwards.
  const [likedPosts, commentedPosts] = await Promise.all([
    db.like.findMany({ where: { userId }, select: { postId: true } }),
    db.comment.findMany({
      where: { userId, deletedAt: null },
      select: { postId: true },
    }),
  ]);
  const touchedPostIds = [
    ...new Set([...likedPosts, ...commentedPosts].map((row) => row.postId)),
  ];

  await db.$transaction([
    db.message.deleteMany({
      where: { OR: [{ senderId: userId }, { receiverId: userId }] },
    }),
    db.conversationParticipant.deleteMany({ where: { userId } }),
    // Booking group chats: the members this person added no longer point
    // at them. Their own messages and memberships go with the two lines
    // above, as in a one-to-one conversation.
    db.conversationParticipant.updateMany({
      where: { addedById: userId },
      data: { addedById: null },
    }),
    // Back-in-stock requests say what this person wanted to buy.
    db.stockAlert.deleteMany({ where: { userId } }),
    // The mood board says whose work this person liked.
    db.savedMedia.deleteMany({ where: { userId } }),
    // ProfileMedia + Service cascade-delete from their parent Profile —
    // see those models' onDelete: Cascade in the schema.
    db.profile.deleteMany({ where: { userId } }),
    // Reference photos/videos the customer attached — their own content,
    // very often pictures of people. The bookings themselves are kept (see
    // this function's header: the provider needs the record of the job),
    // which used to mean the attached media stayed with them too, linked
    // and viewable, after the account that uploaded it was deleted. The
    // booking survives; the customer's media does not.
    db.booking.updateMany({
      where: { customerId: userId },
      data: { referenceImages: [] },
    }),
    db.serviceRequestReference.deleteMany({
      where: { request: { customerId: userId } },
    }),
    // The same reasoning for the words of a request. One that became a
    // booking keeps its text (the booking carries a copy the provider needs
    // anyway); every other one loses the street address and the free text,
    // and an unposted draft goes entirely.
    db.serviceRequest.deleteMany({
      where: { customerId: userId, isDraft: true },
    }),
    db.serviceRequest.updateMany({
      where: { customerId: userId, bookingId: null },
      data: { detailedAddress: null, areaNote: null, description: null },
    }),
    // Listings and posts are this person's own content, on public pages. A
    // deleted seller's listing stayed for sale and their posts stayed in the
    // feed under "Người dùng đã xóa". Soft-deleted like everywhere else, so
    // an order that already bought the item keeps its line.
    db.product.updateMany({
      where: { userId, deletedAt: null },
      data: { isActive: false, deletedAt: now },
    }),
    db.cartItem.deleteMany({ where: { userId } }),
    db.post.updateMany({
      where: { userId, deletedAt: null },
      data: { deletedAt: now },
    }),
    // The post rows stay (other people's comments hang off them); the
    // photos are this person's alone and go, so their files can.
    db.postMedia.deleteMany({ where: { post: { userId } } }),
    db.comment.updateMany({
      where: { userId, deletedAt: null },
      data: { deletedAt: now },
    }),
    db.like.deleteMany({ where: { userId } }),
    // Their own calendar entries carry other people's names and phone
    // numbers — people who never dealt with Fgrapher at all — and their
    // private notes on bookings are theirs alone. Both go, along with the
    // address a phone used to subscribe to the calendar.
    db.calendarEntry.deleteMany({ where: { userId } }),
    db.bookingNote.deleteMany({ where: { userId } }),
    // Photo spots. The photos they uploaded are their own work and leave
    // the spot's page, rows and files both (a cover that was one of them
    // is cleared first; the spot falls back to its next photo). A spot
    // they proposed that is not public yet is their draft and goes; an
    // approved spot is public information and stays, no longer linked to
    // them.
    db.place.updateMany({
      where: { coverMedia: { uploaderId: userId } },
      data: { coverMediaId: null },
    }),
    db.placeMedia.deleteMany({ where: { uploaderId: userId } }),
    db.place.updateMany({
      where: {
        submittedById: userId,
        deletedAt: null,
        reviewStatus: { not: "APPROVED" },
      },
      data: { deletedAt: now },
    }),
    db.place.updateMany({
      where: { submittedById: userId },
      data: { submittedById: null },
    }),
    // Who they followed and saved says whose work this person liked; who
    // followed them is a list pointing at an account that no longer exists.
    db.follow.deleteMany({
      where: { OR: [{ followerId: userId }, { followingId: userId }] },
    }),
    db.savedProfile.deleteMany({
      where: {
        OR: [
          { userId },
          { profileId: { in: (before?.profiles ?? []).map((p) => p.id) } },
        ],
      },
    }),
    // The lists they grouped their saves under: the names are their own
    // words, and a list shared by link stops opening with this.
    db.savedList.deleteMany({ where: { userId } }),
    // Their inbox of notifications (other people's names and what they
    // did), the sign-in links to Google, and mail still queued for or
    // recorded against the address being erased.
    db.notification.deleteMany({ where: { userId } }),
    db.account.deleteMany({ where: { userId } }),
    ...(before?.email
      ? [
          db.emailOutbox.deleteMany({ where: { to: before.email } }),
          db.verificationToken.deleteMany({
            where: {
              identifier: {
                startsWith: `waitlist:${before.email.toLowerCase()}\n`,
              },
            },
          }),
          db.waitlistEntry.deleteMany({
            where: { email: { equals: before.email, mode: "insensitive" } },
          }),
        ]
      : []),
    db.user.update({
      where: { id: userId },
      data: {
        name: DELETED_USER_LABEL,
        firstName: DELETED_USER_LABEL,
        lastName: null,
        // Keeps the unique constraint satisfied without leaking the real
        // address anywhere, including in an admin's own UI.
        email: anonymisedEmailFor(userId),
        username: null,
        phone: null,
        avatar: null,
        avatarPublicId: null,
        image: null,
        coverImage: null,
        coverImagePublicId: null,
        bio: null,
        location: null,
        latitude: null,
        longitude: null,
        dateOfBirth: null,
        passwordHash: null,
        calendarFeedToken: null,
        calendarFeedTokenHash: null,
        deletedAt: new Date(),
      },
    }),
    // Last, once every row above that named a file is gone.
    queueCloudDeletion(files),
    ...(requestId
      ? [
          db.dataRequest.update({
            where: { id: requestId },
            data: { status: "COMPLETED", completedAt: new Date() },
          }),
        ]
      : []),
  ]);

  // The counters on posts this person had liked or commented on are stored,
  // not computed, so they are recounted rather than adjusted.
  for (const postId of touchedPostIds) {
    const [likeCount, commentCount] = await Promise.all([
      db.like.count({ where: { postId } }),
      db.comment.count({ where: { postId, deletedAt: null } }),
    ]);
    await db.post.update({
      where: { id: postId },
      data: { likeCount, commentCount },
    });
  }

  // Every Profile row is gone and the account is anonymized — evict it from
  // search / featured and its (now-404) public profile page.
  await revalidatePublicProfile(userId);
  if (before?.username) revalidateProfileUsername(before.username);

  await logAudit({
    actorId: userId,
    action: "ACCOUNT_DELETION_PROCESSED",
    targetType: "user",
    targetId: userId,
  });

  // Orphaned conversations (every participant deleted) are otherwise
  // invisible dead rows — clean them up, matching prisma/seed.ts's own
  // cleanup logic for the same situation.
  await db.conversation.deleteMany({ where: { participants: { none: {} } } });
}
