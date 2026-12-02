import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { placeFailure } from "@/lib/places/responses";
import { placePreviewPhotos } from "@/services/places";

const idSchema = z.string().trim().min(1).max(64);

/**
 * A public spot's photos for its preview on Bản đồ F: the spot's own, and
 * those from providers' public albums shot there. No sign-in: it shows only
 * what the spot's public page shows.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const parsed = idSchema.safeParse((await params).id);
    const data = parsed.success ? await placePreviewPhotos(parsed.data) : null;
    if (!data) {
      const t = await getTranslations("apiMessages.places");
      return NextResponse.json(
        { data: null, error: "not_found", message: t("errors.not_found") },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { data, error: null, message: null },
      { status: 200 },
    );
  } catch (err) {
    return placeFailure(err, "loadFailed");
  }
}
