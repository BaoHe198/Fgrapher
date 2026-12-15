import { currentPasswordLimit } from "@/lib/account/current-password-limit";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { getChangePasswordSchema } from "@/lib/validations/user";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();

    const t = await getTranslations("apiMessages.users");
    const body = await request.json();
    const parsed = getChangePasswordSchema(
      await getTranslations("libServices.validation.user"),
    ).safeParse(body, { error: () => t("invalidInput") });
    if (!parsed.success) {
      return NextResponse.json(
        {
          data: null,
          error: "validation_error",
          message: parsed.error.issues[0]?.message ?? t("invalidInput"),
        },
        { status: 400 },
      );
    }

    const user = await db.user.findUnique({ where: { id: session.user.id } });
    if (!user?.passwordHash) {
      return NextResponse.json(
        {
          data: null,
          error: "no_password",
          message: t("noPasswordToChange"),
        },
        { status: 400 },
      );
    }

    const limited = await currentPasswordLimit(session.user.id);
    if (limited) return limited;

    const isValid = await bcrypt.compare(
      parsed.data.currentPassword,
      user.passwordHash,
    );
    if (!isValid) {
      return NextResponse.json(
        {
          data: null,
          error: "invalid_password",
          message: t("emailChangeWrongPassword"),
        },
        { status: 400 },
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    const changed = await db.$transaction(async (tx) => {
      await tx.verificationToken.deleteMany({
        where: { identifier: user.email },
      });
      return tx.user.updateMany({
        where: {
          id: user.id,
          sessionVersion: session.user.sessionVersion,
          passwordHash: user.passwordHash,
        },
        data: {
          passwordHash,
          pendingEmail: null,
          sessionVersion: { increment: 1 },
        },
      });
    });
    if (changed.count !== 1)
      throw new AuthError(t("passwordUpdateFailed"), 401);

    return NextResponse.json(
      { data: null, error: null, message: t("passwordUpdated") },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }

    return NextResponse.json(
      {
        data: null,
        error: "server_error",
        message: (await getTranslations("apiMessages.users"))(
          "passwordUpdateFailed",
        ),
      },
      { status: 500 },
    );
  }
}
