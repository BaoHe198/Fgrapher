import { NextResponse } from "next/server";

import { AuthError, requireCronSecret } from "@/lib/auth-helpers";
import { purgeUnusedUploads } from "@/services/unused-uploads";

export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    requireCronSecret(request);
    return NextResponse.json({
      data: await purgeUnusedUploads(),
      error: null,
      message: null,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: error.message },
        { status: error.status },
      );
    }
    console.error("[upload cleanup] Could not purge unused uploads", error);
    return NextResponse.json(
      { data: null, error: "server_error", message: null },
      { status: 500 },
    );
  }
}
