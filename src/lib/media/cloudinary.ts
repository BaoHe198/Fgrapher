import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { KYC_SIGNED_URL_TTL_SECONDS } from "./kyc-link";

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export function isCloudinaryConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET,
  );
}

export type PublicMediaType = "IMAGE" | "VIDEO";
export type PublicUploadPurpose =
  | "portfolio"
  | "account"
  | "request"
  | "booking"
  | "chat"
  | "payment"
  | "place";
type CloudinaryResource = {
  public_id?: unknown;
  secure_url?: unknown;
  bytes?: unknown;
  format?: unknown;
  resource_type?: unknown;
};

export class UploadVerificationError extends Error {
  constructor() {
    super("Uploaded media could not be verified");
    this.name = "UploadVerificationError";
  }
}

const PORTFOLIO_UPLOAD_POLICY = {
  IMAGE: {
    maxBytes: 10 * 1024 * 1024,
    formats: new Set(["jpg", "jpeg", "png", "webp", "gif"]),
    resourceType: "image",
  },
  VIDEO: {
    maxBytes: 100 * 1024 * 1024,
    formats: new Set(["mp4", "mov", "webm"]),
    resourceType: "video",
  },
} as const;

const ACCOUNT_IMAGE_UPLOAD_POLICY = {
  maxBytes: 3 * 1024 * 1024,
  formats: new Set(["jpg", "jpeg", "png", "webp"]),
  resourceType: "image",
} as const;

const CHAT_IMAGE_UPLOAD_POLICY = {
  maxBytes: 2 * 1024 * 1024,
  formats: new Set(["jpg", "jpeg", "png", "webp"]),
  resourceType: "image",
} as const;

const REFERENCE_MEDIA_UPLOAD_POLICY = {
  IMAGE: {
    maxBytes: 2 * 1024 * 1024,
    formats: new Set(["jpg", "jpeg", "png", "webp", "gif"]),
    resourceType: "image",
  },
  VIDEO: {
    maxBytes: 50 * 1024 * 1024,
    formats: new Set(["mp4", "mov", "webm"]),
    resourceType: "video",
  },
} as const;

export function uploadPolicyFor(
  purpose: PublicUploadPurpose,
  type: PublicMediaType,
) {
  if (purpose === "account" || purpose === "payment") {
    return ACCOUNT_IMAGE_UPLOAD_POLICY;
  }
  if (purpose === "chat") return CHAT_IMAGE_UPLOAD_POLICY;
  // A photo spot's photos are shown as large as a portfolio's.
  if (purpose === "place") return PORTFOLIO_UPLOAD_POLICY.IMAGE;
  if (purpose === "request" || purpose === "booking") {
    return REFERENCE_MEDIA_UPLOAD_POLICY[type];
  }
  return PORTFOLIO_UPLOAD_POLICY[type];
}

function isValidPublicAsset(
  asset: CloudinaryResource,
  input: {
    publicId: string;
    url: string;
    userId: string;
    type: PublicMediaType;
    purpose: PublicUploadPurpose;
  },
) {
  const policy = uploadPolicyFor(input.purpose, input.type);
  const expectedPrefix = `fgrapher/${input.purpose}/${input.userId}/`;

  return (
    asset.public_id === input.publicId &&
    asset.public_id.startsWith(expectedPrefix) &&
    asset.secure_url === input.url &&
    asset.resource_type === policy.resourceType &&
    typeof asset.bytes === "number" &&
    asset.bytes > 0 &&
    asset.bytes <= policy.maxBytes &&
    typeof asset.format === "string" &&
    policy.formats.has(asset.format.toLowerCase())
  );
}

export function isValidPortfolioAsset(
  asset: CloudinaryResource,
  input: {
    publicId: string;
    url: string;
    userId: string;
    type: PublicMediaType;
  },
) {
  return isValidPublicAsset(asset, { ...input, purpose: "portfolio" });
}

export function isValidAccountImageAsset(
  asset: CloudinaryResource,
  input: { publicId: string; url: string; userId: string },
) {
  return isValidPublicAsset(asset, {
    ...input,
    type: "IMAGE",
    purpose: "account",
  });
}

/**
 * Confirms that direct browser uploads satisfy their server policy before
 * their URL is persisted. Cloudinary signatures constrain the upload request,
 * but this Admin API read is the authoritative size and metadata check after
 * the upload completes.
 */
async function verifyPublicUpload(input: {
  publicId: string;
  url: string;
  userId: string;
  type: PublicMediaType;
  purpose: PublicUploadPurpose;
}) {
  const policy = uploadPolicyFor(input.purpose, input.type);
  const newUpload = /\/fg-(\d{13})-[a-f0-9-]{36}$/.exec(input.publicId);
  if (newUpload && Date.now() - Number(newUpload[1]) >= 6 * DAY_MS) {
    throw new UploadVerificationError();
  }
  let asset: CloudinaryResource;

  try {
    asset = await cloudinary.api.resource(input.publicId, {
      resource_type: policy.resourceType,
      type: "upload",
    });
  } catch {
    throw new UploadVerificationError();
  }

  if (isValidPublicAsset(asset, input)) return;

  // An asset that is actually in this user's expected folder but violates the
  // server policy is an orphaned, disallowed upload. Remove it. Do not
  // delete an asset outside that folder: a forged public ID must never let a
  // user delete another user's content.
  if (
    typeof asset.public_id === "string" &&
    asset.public_id.startsWith(`fgrapher/${input.purpose}/${input.userId}/`) &&
    (typeof asset.bytes !== "number" ||
      asset.bytes > policy.maxBytes ||
      typeof asset.format !== "string" ||
      !policy.formats.has(asset.format.toLowerCase()) ||
      asset.resource_type !== policy.resourceType)
  ) {
    try {
      await deleteCloudinaryAsset(asset.public_id, policy.resourceType);
    } catch {
      // The validation failure still blocks persistence. A scheduled cleanup
      // can remove the rare orphan if Cloudinary deletion is temporarily down.
    }
  }

  throw new UploadVerificationError();
}

export async function verifyPortfolioUpload(input: {
  publicId: string;
  url: string;
  userId: string;
  type: PublicMediaType;
}) {
  return verifyPublicUpload({ ...input, purpose: "portfolio" });
}

export async function verifyAccountImageUpload(input: {
  publicId: string;
  url: string;
  userId: string;
}) {
  return verifyPublicUpload({ ...input, type: "IMAGE", purpose: "account" });
}

export async function verifyReferenceMediaUpload(input: {
  publicId: string;
  url: string;
  userId: string;
  type: PublicMediaType;
  purpose: "request" | "booking";
}) {
  return verifyPublicUpload(input);
}

/** A photo of a photo spot (services/places.ts) — images only. */
export async function verifyPlacePhotoUpload(input: {
  publicId: string;
  url: string;
  userId: string;
}) {
  return verifyPublicUpload({ ...input, type: "IMAGE", purpose: "place" });
}

export async function verifyPurposeImageUpload(input: {
  publicId: string;
  url: string;
  userId: string;
  purpose: "chat" | "payment";
}) {
  return verifyPublicUpload({ ...input, type: "IMAGE" });
}

// Portfolio/product/chat images — public delivery type (the default).
// Never use this for KYC documents; see generateKycUploadSignature below,
// which is deliberately a separate function so the two can't be swapped
// by mistake at a call site.
const DAY_MS = 24 * 60 * 60 * 1000;

export function generateUploadSignature(
  purpose: PublicUploadPurpose,
  userId: string,
  kind: PublicMediaType,
) {
  const now = Date.now();
  const timestamp = Math.floor(now / 1000);
  const publicId = `fgrapher/${purpose}/${userId}/fg-${now}-${randomUUID()}`;
  const policy = uploadPolicyFor(purpose, kind);
  const allowedFormats = [...policy.formats].join(",");
  const overwrite = "false";
  const deliveryType = "upload";
  // fl_strip_profile is an INCOMING transformation — it strips embedded
  // metadata (EXIF, including GPS coordinates; IPTC; XMP; ICC color
  // profile) from the asset Cloudinary actually stores, not just a
  // delivery-time view of it. Required for portfolio uploads (Prompt B5 —
  // a Model's GPS location leaking through a photo's EXIF is a real
  // safety risk, not just a privacy nicety) and applied to every upload
  // through this shared signature, since there's no case where keeping it
  // would be desirable.
  const transformation = "fl_strip_profile";
  const paramsToSign = {
    timestamp,
    public_id: publicId,
    overwrite,
    type: deliveryType,
    transformation,
    allowed_formats: allowedFormats,
  };

  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    process.env.CLOUDINARY_API_SECRET as string,
  );

  return {
    timestamp,
    signature,
    apiKey: process.env.CLOUDINARY_API_KEY,
    cloudName: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
    publicId,
    transformation,
    allowedFormats,
    overwrite,
    deliveryType,
    resourceType: policy.resourceType,
  };
}

export async function deleteCloudinaryAsset(
  publicId: string,
  resourceType: "image" | "video" | "raw",
) {
  const { result } = await cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    invalidate: true,
  });
  if (result !== "ok" && result !== "not found")
    throw new Error("Cloudinary deletion failed");
}

// Portfolio image size variants (thumbnail/medium/large) moved to
// src/lib/media/variants.ts — that file has zero imports so it's safe to
// use from Client Components, unlike this one (imports the Node-only
// `cloudinary` SDK at module scope).

// ============================================================================
// KYC / IDENTITY VERIFICATION (Prompt B3, docs/guides/
// fgrapher-danh-gia-va-prompt-sua-doi.md) — completely separate upload and
// delivery path from every other image in the app. ID photos/selfies are
// uploaded with Cloudinary delivery type "authenticated" into a top-level
// folder (`fgrapher-kyc/...`) that is never mixed with `fgrapher/portfolio/
// ...` etc., are never given a public URL, and can only ever be viewed
// through generateKycSignedUrl's short-lived signed link.
// ============================================================================

const KYC_FOLDER_PREFIX = "fgrapher-kyc";
// ID photos/selfies only, never video. No `max_file_size` here either —
// see the comment above ALLOWED_UPLOAD_FORMATS for why that's not a real
// Cloudinary param. Size stays enforced by verification-form.tsx's own
// client-side compression target (MAX_KYC_BYTES) plus Cloudinary's
// account-level cap, same residual gap noted above.
const KYC_ALLOWED_FORMATS = "jpg,jpeg,png,webp";

/**
 * Whether a KYC asset is one this user uploaded: their signed uploads all
 * land in `fgrapher-kyc/<userId>/`. Checked on submission so a provider
 * can't attach someone else's document id — which the admin viewer would
 * then sign a URL for, and the 90-day purge would delete (audit 16/11/2026).
 * The URL, when given, must point at that same asset.
 */
export function isOwnKycAsset(
  userId: string,
  publicId: string,
  url?: string | null,
) {
  if (!publicId.startsWith(`${KYC_FOLDER_PREFIX}/${userId}/`)) return false;
  if (publicId.includes("..")) return false;
  return !url || url.includes(`/${publicId}`);
}

export function generateKycUploadSignature(userId: string) {
  const now = Date.now();
  const timestamp = Math.floor(now / 1000);
  // One signature per file, naming the file it is for (same scheme as
  // generateUploadSignature): the server then knows every KYC upload it
  // allowed, so the clean-up cron (services/unused-uploads.ts) can delete
  // a document that was uploaded but never submitted. Signing `overwrite`
  // false stops a reused signature from replacing a submitted document.
  const publicId = `${KYC_FOLDER_PREFIX}/${userId}/fg-${now}-${randomUUID()}`;
  const type = "authenticated" as const;
  const overwrite = "false";
  // `type` must be part of the signed params — Cloudinary requires every
  // non-file param sent to the upload API to be included in the
  // signature, or the upload is rejected. This is what actually forces
  // the asset to land as delivery type "authenticated" rather than the
  // client being able to request public delivery.
  const paramsToSign = {
    timestamp,
    public_id: publicId,
    overwrite,
    type,
    allowed_formats: KYC_ALLOWED_FORMATS,
  };

  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    process.env.CLOUDINARY_API_SECRET as string,
  );

  return {
    timestamp,
    signature,
    apiKey: process.env.CLOUDINARY_API_KEY,
    cloudName: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
    publicId,
    overwrite,
    type,
    allowedFormats: KYC_ALLOWED_FORMATS,
  };
}

// Mints a signed, time-limited (5 minute) URL for viewing one KYC image —
// callers MUST log an AuditLog "VIEW_KYC_DOCUMENT" entry every time this
// is invoked (see services/admin.ts's getKycImageUrl). Uses Cloudinary's
// private_download_url utility rather than a plain sign_url delivery URL:
// the latter is only truly time-bound if the Cloudinary account has
// "token-based authentication" configured in its dashboard (an external
// setup step this environment can't perform), whereas private_download_url
// bakes expires_at into its own request signature independent of that
// account setting — see CLAUDE.md's Cloudinary section for the broader
// caveat that nothing touching Cloudinary has round-tripped against live
// credentials in this sandbox.
export function generateKycSignedUrl(publicId: string) {
  return cloudinary.utils.private_download_url(publicId, "jpg", {
    resource_type: "image",
    type: "authenticated",
    attachment: false,
    expires_at: Math.floor(Date.now() / 1000) + KYC_SIGNED_URL_TTL_SECONDS,
  });
}

/**
 * A delivery URL with Cloudinary's signature component (`/s--…--/`) taken
 * out. For an `authenticated` asset the upload response's `secure_url`
 * carries a signature that never expires — a working link to the document
 * for as long as the file exists. The verification form sends that URL and
 * it used to be stored as it came, so the database held a permanent key to
 * every ID card, next to a viewer whose whole point is a 5-minute link and
 * an audit entry per view. Nothing reads the stored URL back (documents are
 * opened by public id through generateKycSignedUrl), so only the unsigned
 * form is kept: it identifies the file and opens nothing.
 */
export function withoutDeliverySignature(url: string) {
  return url.replace(/\/s--[A-Za-z0-9_-]+--\//, "/");
}

export async function deleteKycAsset(publicId: string) {
  const { result } = await cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    type: "authenticated",
    invalidate: true,
  });
  // "not found" is success here: the file is gone either way. Anything else
  // must throw so the caller keeps the row and tries again next run.
  if (result !== "ok" && result !== "not found") {
    throw new Error("Cloudinary deletion failed");
  }
}
