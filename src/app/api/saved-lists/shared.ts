import { NextResponse } from "next/server";

import { AuthError } from "@/lib/auth-helpers";
import {
  SavedListLimitError,
  SavedListNameTakenError,
  SavedListNotFoundError,
} from "@/services/saved-lists";

type Translate = (key: string) => string;

export function fail(error: string, message: string, status: number) {
  return NextResponse.json({ data: null, error, message }, { status });
}

/** One answer per way a list request can go wrong, for every route here. */
export function savedListFailure(err: unknown, t: Translate, fallback: string) {
  if (err instanceof AuthError) {
    return fail("unauthorized", err.message, err.status);
  }
  if (err instanceof SavedListNotFoundError) {
    return fail("not_found", t("notFound"), 404);
  }
  if (err instanceof SavedListNameTakenError) {
    return fail("name_taken", t("nameTaken"), 409);
  }
  if (err instanceof SavedListLimitError) {
    return fail("list_limit", t("limit"), 400);
  }
  return fail("server_error", t(fallback), 500);
}
