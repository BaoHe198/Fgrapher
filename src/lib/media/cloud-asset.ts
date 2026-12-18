/**
 * Naming the Cloudinary files behind rows that are about to be deleted, so
 * they can be queued for deletion (services/media-cleanup.ts). No SDK
 * import: pure string work, unit-tested on its own.
 */

export type CloudResourceType = "image" | "video" | "raw";

export interface CloudAsset {
  publicId: string;
  resourceType: CloudResourceType;
}

// Every upload through the shared signature lands in
// `fgrapher/<purpose>/<userId>/...` (generateUploadSignature). Identity
// documents live under `fgrapher-kyc/` with their own purge and never match.
const UPLOAD_ROOT = "fgrapher/";

/**
 * The public ID and resource type of a Cloudinary delivery URL of ours, or
 * null for anything else (a Google avatar, a seed placeholder, an identity
 * document's authenticated URL). Transformation and version segments
 * between `/upload/` and the ID are skipped.
 */
export function cloudAssetFromUrl(url: string): CloudAsset | null {
  const match =
    /^https?:\/\/res\.cloudinary\.com\/[^/]+\/(image|video|raw)\/upload\/(.+)$/.exec(
      url.split(/[?#]/)[0],
    );
  if (!match) return null;
  const resourceType = match[1] as CloudResourceType;
  const path = match[2];
  const start = path.startsWith(UPLOAD_ROOT)
    ? 0
    : path.indexOf(`/${UPLOAD_ROOT}`) + 1;
  if (start === 0 && !path.startsWith(UPLOAD_ROOT)) return null;
  const file = path.slice(start);
  // Images and videos are addressed with their format as an extension that
  // is not part of the ID; a raw file's extension is.
  const publicId =
    resourceType === "raw" ? file : file.replace(/\.[a-z0-9]+$/i, "");
  return { publicId, resourceType };
}

/**
 * Whether a public ID sits in this user's own upload folder. Only such
 * files are deleted on the user's behalf: a forged or shared ID (seed data,
 * a photo another account uploaded) must never be removed because one
 * account went away.
 */
export function isOwnUpload(publicId: string, userId: string) {
  const parts = publicId.split("/");
  return parts.length >= 4 && parts[0] === "fgrapher" && parts[2] === userId;
}

/**
 * The file behind one stored media row: its public ID when the row kept
 * one, otherwise whatever its URL names. `type` is the row's MediaType when
 * it has one.
 */
export function cloudAssetOf(row: {
  publicId?: string | null;
  url?: string | null;
  type?: "IMAGE" | "VIDEO" | null;
}): CloudAsset | null {
  const fromUrl = row.url ? cloudAssetFromUrl(row.url) : null;
  if (row.publicId) {
    return {
      publicId: row.publicId,
      resourceType:
        row.type === "VIDEO" ? "video" : (fromUrl?.resourceType ?? "image"),
    };
  }
  return fromUrl;
}

/** The distinct assets among `rows` that belong to `userId`. */
export function ownCloudAssets(
  rows: Parameters<typeof cloudAssetOf>[0][],
  userId: string,
): CloudAsset[] {
  const assets = new Map<string, CloudAsset>();
  for (const row of rows) {
    const asset = cloudAssetOf(row);
    if (asset && isOwnUpload(asset.publicId, userId)) {
      assets.set(asset.publicId, asset);
    }
  }
  return [...assets.values()];
}
