import { db } from "@/lib/db";
import {
  deleteCloudinaryAsset,
  deleteKycAsset,
  isCloudinaryConfigured,
} from "@/lib/media/cloudinary";

// How old a pending_cloud_uploads row must be before the clean-up looks at
// it. services/media-cleanup.ts backdates the rows it queues by exactly
// this much, so a file whose last row was deleted is checked on the next run.
export const UNUSED_UPLOAD_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
const CLOUDINARY_TYPES = ["image", "video", "raw"] as const;

// An identity document is only ever named by the verification columns of a
// UserRole row. Kept while any row still points at it; the 90-day KYC purge
// (services/verification.ts) handles submitted documents on its own clock.
async function isKycDocumentReferenced(publicId: string) {
  const segment = `/${publicId}.`;
  const [result] = await db.$queryRaw<{ referenced: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM "user_roles" WHERE
        ${publicId} IN (
          "verificationIdPublicId", "verificationIdBackPublicId",
          "verificationSelfiePublicId", "verificationBusinessDocPublicId"
        )
        OR strpos(concat_ws(' ', "verificationIdUrl", "verificationIdBackUrl",
          "verificationSelfieUrl", "verificationBusinessDocUrl"), ${segment}) > 0
    ) AS referenced
  `;
  return result.referenced;
}

// A delete is permanent, so a row counts as using the file if it names it by
// public ID or anywhere in a stored address: a path that saves only the URL
// must never lose its photo here.
async function isReferenced(publicId: string) {
  const segment = `/${publicId}.`;
  const [result] = await db.$queryRaw<{ referenced: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM "profile_media" WHERE "publicId" = ${publicId} OR strpos("url", ${segment}) > 0
      UNION ALL SELECT 1 FROM "post_media" WHERE "publicId" = ${publicId} OR strpos("url", ${segment}) > 0
      UNION ALL SELECT 1 FROM "product_images" WHERE "publicId" = ${publicId} OR strpos("url", ${segment}) > 0
      UNION ALL SELECT 1 FROM "place_media" WHERE "publicId" = ${publicId} OR strpos("url", ${segment}) > 0
      UNION ALL SELECT 1 FROM "users" WHERE "avatarPublicId" = ${publicId} OR "coverImagePublicId" = ${publicId}
        OR strpos(coalesce("avatar", ''), ${segment}) > 0
        OR strpos(coalesce("coverImage", ''), ${segment}) > 0
        OR strpos(coalesce("image", ''), ${segment}) > 0
      UNION ALL SELECT 1 FROM "service_request_references" WHERE "publicId" = ${publicId} OR strpos("mediaUrl", ${segment}) > 0
      UNION ALL SELECT 1 FROM "messages" WHERE strpos("mediaUrl", ${segment}) > 0
      UNION ALL SELECT 1 FROM "payments" WHERE strpos("proofUrl", ${segment}) > 0
      UNION ALL SELECT 1 FROM "bookings" WHERE EXISTS (
        SELECT 1 FROM unnest("referenceImages") AS reference(url) WHERE strpos(url, ${segment}) > 0
      )
    ) AS referenced
  `;
  return result.referenced;
}

export async function purgeUnusedUploads(now = new Date()) {
  if (!isCloudinaryConfigured())
    throw new Error("Cloudinary is not configured");
  // New media stops being accepted for attachment after six days. Leave a
  // full day for an in-progress request before checking references and deleting.
  const pending = await db.pendingCloudUpload.findMany({
    where: {
      createdAt: { lt: new Date(now.getTime() - UNUSED_UPLOAD_GRACE_MS) },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  let processed = 0;
  let failed = 0;
  for (let index = 0; index < pending.length; index += 10) {
    const batch = pending.slice(index, index + 10);
    const settled = await Promise.allSettled(
      batch.map(async ({ publicId, resourceType }) => {
        if (resourceType === "kyc") {
          if (!(await isKycDocumentReferenced(publicId))) {
            await deleteKycAsset(publicId);
          }
          await db.pendingCloudUpload.deleteMany({ where: { publicId } });
          return;
        }
        const referenced = await isReferenced(publicId);
        await Promise.all(
          CLOUDINARY_TYPES.filter(
            (type) => !referenced || type !== resourceType,
          ).map((type) => deleteCloudinaryAsset(publicId, type)),
        );
        await db.pendingCloudUpload.deleteMany({ where: { publicId } });
      }),
    );
    for (const result of settled) {
      if (result.status === "fulfilled") processed++;
      else {
        failed++;
        console.error("[upload cleanup] Asset will be retried", result.reason);
      }
    }
  }

  return { processed, failed };
}
