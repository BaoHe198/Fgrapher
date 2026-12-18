import type { Prisma } from "@prisma/client";

import { db } from "@/lib/db";
import { type CloudAsset, ownCloudAssets } from "@/lib/media/cloud-asset";
import { UNUSED_UPLOAD_GRACE_MS } from "@/services/unused-uploads";

/**
 * Deleting a row that names an uploaded file used to leave the file on
 * Cloudinary for good: a deleted profile's portfolio, an erased account's
 * avatar and photos. Nothing here calls Cloudinary. The files are put on
 * the list the upload clean-up already works through
 * (pending_cloud_uploads → /api/cron/purge-unused-uploads), which deletes a
 * file only once no row anywhere names it, and keeps a file on the list
 * until Cloudinary has confirmed the delete. A Cloudinary outage therefore
 * never fails the deletion that queued it; the file goes on a later run.
 *
 * Queue in the same transaction as the rows' deletion, so a file is
 * listed exactly when its last reference is gone.
 */
export function queueCloudDeletion(
  assets: CloudAsset[],
  client: Prisma.TransactionClient = db,
) {
  // The clean-up waits a week before looking at a fresh upload, so that a
  // file whose form is still being filled in is not taken. A file whose
  // row has just been deleted has no form in progress: backdated, it is
  // checked on the next daily run. A row already on the list (an upload
  // under a week old) keeps its own date.
  const due = new Date(Date.now() - UNUSED_UPLOAD_GRACE_MS);
  return client.pendingCloudUpload.createMany({
    data: assets.map((asset) => ({ ...asset, createdAt: due })),
    skipDuplicates: true,
  });
}

/**
 * The files behind the portfolio of the matching profiles: every
 * ProfileMedia row (trashed ones included), which also covers outfit photos
 * — a CostumeItem's photos are ProfileMedia rows. Read before the profile is
 * deleted; the rows go with it by cascade.
 */
export async function profileMediaAssets(
  userId: string,
  where: Prisma.ProfileWhereInput = {},
) {
  const media = await db.profileMedia.findMany({
    where: { profile: { ...where, userId } },
    select: { publicId: true, url: true, type: true },
  });
  return ownCloudAssets(media, userId);
}

/**
 * Every file of an account that processDeletion() removes the last
 * reference to: portfolio and outfit photos, avatar and cover, the
 * reference photos attached to requests and bookings, chat attachments it
 * sent, its community-post photos and its photo-spot photos. Not its Chợ F
 * listing photos: the listing is kept (soft-deleted) so an order that
 * bought it still shows the item, and the files stay with it.
 */
export async function accountMediaAssets(userId: string) {
  const [
    user,
    portfolio,
    references,
    bookings,
    messages,
    postMedia,
    placeMedia,
  ] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: {
        avatar: true,
        avatarPublicId: true,
        coverImage: true,
        coverImagePublicId: true,
        image: true,
      },
    }),
    profileMediaAssets(userId),
    db.serviceRequestReference.findMany({
      where: { request: { customerId: userId } },
      select: { publicId: true, mediaUrl: true },
    }),
    db.booking.findMany({
      where: {
        customerId: userId,
        NOT: { referenceImages: { isEmpty: true } },
      },
      select: { referenceImages: true },
    }),
    db.message.findMany({
      where: { senderId: userId, mediaUrl: { not: null } },
      select: { mediaUrl: true },
    }),
    db.postMedia.findMany({
      where: { post: { userId } },
      select: { publicId: true, url: true, type: true },
    }),
    db.placeMedia.findMany({
      where: { uploaderId: userId },
      select: { publicId: true, url: true },
    }),
  ]);

  const others = ownCloudAssets(
    [
      ...(user
        ? [
            { publicId: user.avatarPublicId, url: user.avatar },
            { publicId: user.coverImagePublicId, url: user.coverImage },
            { url: user.image },
          ]
        : []),
      ...references.map((ref) => ({
        publicId: ref.publicId,
        url: ref.mediaUrl,
      })),
      ...bookings.flatMap((booking) =>
        booking.referenceImages.map((url) => ({ url })),
      ),
      ...messages.map((message) => ({ url: message.mediaUrl })),
      ...postMedia,
      ...placeMedia,
    ],
    userId,
  );
  const assets = new Map<string, CloudAsset>();
  for (const asset of [...portfolio, ...others]) {
    if (!assets.has(asset.publicId)) assets.set(asset.publicId, asset);
  }
  return [...assets.values()];
}
