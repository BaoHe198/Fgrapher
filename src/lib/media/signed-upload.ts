import type { PublicMediaType, PublicUploadPurpose } from "./cloudinary";

interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  transformation: string;
  allowedFormats: string;
  overwrite: string;
  deliveryType: string;
  resourceType: "image" | "video";
}

export async function prepareSignedUpload(
  file: File,
  purpose: PublicUploadPurpose,
  errorMessage: string,
  kind: PublicMediaType = "IMAGE",
) {
  const response = await fetch("/api/upload/signature", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ purpose, kind, bytes: file.size }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message ?? errorMessage);
  const signature: UploadSignature = body.data;
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signature.apiKey);
  form.append("timestamp", String(signature.timestamp));
  form.append("signature", signature.signature);
  form.append("public_id", signature.publicId);
  form.append("transformation", signature.transformation);
  form.append("allowed_formats", signature.allowedFormats);
  form.append("overwrite", signature.overwrite);
  form.append("type", signature.deliveryType);

  const url = `https://api.cloudinary.com/v1_1/${signature.cloudName}/${signature.resourceType}/upload`;
  return { form, url };
}
