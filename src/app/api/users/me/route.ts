import { currentPasswordLimit } from "@/lib/account/current-password-limit";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import {
  revalidatePublicProfile,
  revalidateProfileUsername,
} from "@/lib/cache";
import { AuthError, requireAuth } from "@/lib/auth-helpers";
import {
  UploadVerificationError,
  verifyAccountImageUpload,
} from "@/lib/media/cloudinary";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { splitVietnameseName } from "@/lib/vietnam/name";
import { toE164VN } from "@/lib/vietnam/phone";
import { getUpdateMeSchema } from "@/lib/validations/user";
import { contentScanner } from "@/services/moderation";
import { windDownAccount } from "@/services/account-closure";
import {
  sendEmailChangeNotice,
  sendVerificationEmail,
} from "@/services/email-verification";
import { findUserIdByEmail } from "@/services/user-lookup";

// Shared allowlist for GET and PATCH — both used to return whatever
// `db.user.findUnique`/`db.user.update` handed back with no `select`,
// which is every scalar column on User by default, including
// `passwordHash` (a bcrypt hash — never appropriate to send to any
// client, even the account owner's own) and admin-moderation-only
// fields (`adminNotes`, `suspendedReason`, `suspendedUntil`,
// `violationPoints`) that aren't meant to be user-facing. Keep this in
// sync with prisma/schema.prisma's User model deliberately, not
// automatically — a new sensitive field added there should require a
// conscious decision here, not silent inclusion.
const ME_SELECT = {
  id: true,
  email: true,
  emailVerified: true,
  pendingEmail: true,
  firstName: true,
  lastName: true,
  username: true,
  avatar: true,
  name: true,
  image: true,
  coverImage: true,
  bio: true,
  phone: true,
  location: true,
  latitude: true,
  longitude: true,
  phoneVerified: true,
  phoneVerifiedAt: true,
  wardId: true,
  dateOfBirth: true,
  acceptingBookings: true,
  notificationPreferences: true,
  isVerified: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function GET() {
  const t = await getTranslations("apiMessages.users");
  try {
    const session = await requireAuth();
    const user = await db.user.findUnique({
      where: { id: session.user.id },
      select: {
        ...ME_SELECT,
        roles: { where: { active: true }, select: { role: true } },
      },
    });

    return NextResponse.json(
      {
        data: user && { ...user, roles: user.roles.map((r) => r.role) },
        error: null,
        message: null,
      },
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
      { data: null, error: "server_error", message: t("loadFailed") },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const t = await getTranslations("apiMessages.users");
  try {
    const session = await requireAuth();

    const body = await request.json();
    const parsed = getUpdateMeSchema(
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

    const currentMedia = await db.user.findUnique({
      where: { id: session.user.id },
      select: {
        avatar: true,
        avatarPublicId: true,
        coverImage: true,
        coverImagePublicId: true,
      },
    });

    const accountMedia = [
      {
        url: parsed.data.avatar,
        publicId: parsed.data.avatarPublicId,
        currentUrl: currentMedia?.avatar,
        currentPublicId: currentMedia?.avatarPublicId,
      },
      {
        url: parsed.data.coverImage,
        publicId: parsed.data.coverImagePublicId,
        currentUrl: currentMedia?.coverImage,
        currentPublicId: currentMedia?.coverImagePublicId,
      },
    ];

    for (const media of accountMedia) {
      if (media.url === undefined || media.url === null) continue;
      if (media.url === media.currentUrl && !media.publicId) continue;
      if (!media.publicId) throw new UploadVerificationError();
      await verifyAccountImageUpload({
        url: media.url,
        publicId: media.publicId,
        userId: session.user.id,
      });
    }

    // Prompt G2, VIỆC 2 — avatar/cover skip the human moderation queue
    // portfolio photos go through, but still get scanned for auto-block
    // (never auto-approved into a queue — just outright rejected here if
    // flagged). MockScanner never flags anything today (see
    // services/moderation.ts's comment); this wiring is what a real
    // scanner implementation plugs into later.
    for (const media of accountMedia) {
      if (!media.url) continue;
      const result = await contentScanner.scan({
        url: media.url,
        publicId: media.publicId ?? media.currentPublicId ?? null,
      });
      if (result.verdict === "flagged") {
        return NextResponse.json(
          {
            data: null,
            error: "content_flagged",
            message: t("imageFlagged"),
          },
          { status: 422 },
        );
      }
    }

    const {
      wardId,
      phone: rawPhone,
      currentPassword,
      avatarPublicId,
      coverImagePublicId,
      ...rest
    } = parsed.data;

    // Changing the account's email requires proving the current password
    // first — without this, a session alone (a stolen cookie, an XSS
    // payload, a shared/unlocked device — anything short of the password
    // itself) would be enough to silently redirect the account's email
    // to one an attacker controls, then use "forgot password" (which
    // sends the reset link to whatever `email` currently is) to take the
    // account over permanently, long after the original session is gone.
    // Since 16/11/2026 the password alone is no longer enough: the new
    // address is only stored as pendingEmail and replaces `email` once the
    // link sent to it is clicked (services/email-verification.ts). Until
    // then the account keeps signing in with the old address, so a typo in
    // the new one can't lock anyone out.
    const { email: requestedEmail, ...fields } = rest;
    let pendingEmailUpdate: { pendingEmail?: string | null } = {};
    let emailChangeTo: string | null = null;
    let emailChangeFrom: string | null = null;
    if (requestedEmail !== undefined) {
      const current = await db.user.findUnique({
        where: { id: session.user.id },
        select: { email: true, passwordHash: true, pendingEmail: true },
      });
      if (
        current &&
        requestedEmail.toLowerCase() === current.email.toLowerCase()
      ) {
        // Typing the current address back cancels a pending change.
        if (current.pendingEmail) pendingEmailUpdate = { pendingEmail: null };
      } else if (current) {
        if (!current.passwordHash) {
          return NextResponse.json(
            {
              data: null,
              error: "no_password",
              message: t("emailChangeNoPassword"),
            },
            { status: 400 },
          );
        }
        const limited = await currentPasswordLimit(session.user.id);
        if (limited) return limited;

        const isValid =
          currentPassword &&
          (await bcrypt.compare(currentPassword, current.passwordHash));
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
        const holder = await findUserIdByEmail(requestedEmail);
        if (holder) {
          return NextResponse.json(
            {
              data: null,
              error: "email_taken",
              message: t("emailChangeTaken"),
            },
            { status: 409 },
          );
        }
        pendingEmailUpdate = { pendingEmail: requestedEmail };
        emailChangeTo = requestedEmail;
        emailChangeFrom = current.email;
      }
    }

    // A phone is optional, but one that is given must be a real Vietnamese
    // number: "123" used to be saved as-is. Stored without the spaces and
    // dots people type ("0912 345 678" → "0912345678") so the same number
    // always compares equal, and verification sees what the user sees.
    let phone = rawPhone;
    if (phone !== undefined && phone.trim() !== "") {
      if (!toE164VN(phone)) {
        return NextResponse.json(
          { data: null, error: "invalid_phone", message: t("invalidPhone") },
          { status: 400 },
        );
      }
      phone = phone.replace(/[\s.\-()]/g, "");
    }

    // Prompt G7 — a verified phone number is proof of THAT number, not of
    // whatever the user later types into this field. Any change re-locks
    // phoneVerified until the new number goes through /api/phone/verify-code.
    let phoneVerifiedUpdate: { phoneVerified?: boolean } = {};
    if (phone !== undefined) {
      const current = await db.user.findUnique({
        where: { id: session.user.id },
        select: { phone: true },
      });
      if (current?.phone !== phone) {
        phoneVerifiedUpdate = { phoneVerified: false };
      }
    }
    let locationUpdate: { location?: string } = {};
    if (wardId !== undefined) {
      if (wardId === null) {
        locationUpdate = { location: undefined };
      } else {
        const ward = await db.ward.findUnique({
          where: { id: wardId },
          select: { name: true, province: { select: { name: true } } },
        });
        if (!ward) {
          return NextResponse.json(
            {
              data: null,
              error: "validation_error",
              message: t("wardNotFound"),
            },
            { status: 400 },
          );
        }
        // Keeps the existing free-text `location` in sync for every
        // display site that still reads it directly, rather than needing
        // a wardId join everywhere at once (see User.wardId's schema comment).
        locationUpdate = { location: `${ward.name}, ${ward.province.name}` };
      }
    }

    const previous = await db.user.findUnique({
      where: { id: session.user.id },
      select: { username: true },
    });

    const user = await db.user.update({
      where: {
        id: session.user.id,
        sessionVersion: session.user.sessionVersion,
      },
      data: {
        ...fields,
        ...pendingEmailUpdate,
        ...(parsed.data.avatar !== undefined && {
          avatarPublicId: parsed.data.avatar ? avatarPublicId : null,
        }),
        ...(parsed.data.coverImage !== undefined && {
          coverImagePublicId: parsed.data.coverImage
            ? coverImagePublicId
            : null,
        }),
        phone,
        wardId,
        ...locationUpdate,
        ...phoneVerifiedUpdate,
        // Renaming kept the first/last name split at sign-up, so chats,
        // reviews and notifications went on using the old name.
        ...(parsed.data.name !== undefined &&
          splitVietnameseName(parsed.data.name)),
      },
      select: ME_SELECT,
    });

    // name / username / avatar / coverImage / location / acceptingBookings
    // all appear on the public profile and/or the browse cards.
    await revalidatePublicProfile(session.user.id);
    if (previous?.username && previous.username !== user.username) {
      // The old /profile/<username> URL now 404s, but its cache entry still
      // holds the pre-rename data — bump it explicitly (revalidatePublicProfile
      // only knows the new username).
      revalidateProfileUsername(previous.username);
    }

    if (emailChangeTo) {
      // Never throws; the user can request the link again by saving again.
      await sendVerificationEmail({
        userId: session.user.id,
        email: emailChangeTo,
      });
      // …and the address it is leaving is told. It heard nothing: whoever
      // holds the session and the password could move the sign-in address
      // and the owner would only find out when the old one stopped working.
      if (emailChangeFrom) {
        await sendEmailChangeNotice({
          userId: session.user.id,
          oldEmail: emailChangeFrom,
          newEmail: emailChangeTo,
        });
      }
      return NextResponse.json(
        {
          data: user,
          error: null,
          message: t("emailChangePending", { email: emailChangeTo }),
        },
        { status: 200 },
      );
    }

    return NextResponse.json(
      { data: user, error: null, message: t("accountUpdated") },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof UploadVerificationError) {
      return NextResponse.json(
        {
          data: null,
          error: "invalid_upload",
          message: t("mediaUnverified"),
        },
        { status: 400 },
      );
    }

    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }

    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2025"
    ) {
      return NextResponse.json(
        {
          data: null,
          error: "unauthorized",
          message: (await getTranslations("libServices.auth"))("unauthorized"),
        },
        { status: 401 },
      );
    }

    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      // target is the column list (["username"]) or the constraint name
      // ("User_username_key"), depending on the driver.
      const target = String(err.meta?.target ?? "");
      const key = target.includes("username")
        ? "usernameTaken"
        : target.includes("email")
          ? "emailChangeTaken"
          : target.includes("phone")
            ? "phoneTaken"
            : "valueTaken";
      return NextResponse.json(
        { data: null, error: "conflict", message: t(key) },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        data: null,
        error: "server_error",
        message: t("updateFailed"),
      },
      { status: 500 },
    );
  }
}

// Requires the current password for the same reason PATCH does for an
// email change — this is destructive and, unlike portfolio media/albums
// (which have a real restore endpoint), there's no self-service way back
// for a soft-deleted User row. A session alone (stolen cookie, XSS,
// unlocked device) shouldn't be enough to take that away from someone.
export async function DELETE(request: Request) {
  const t = await getTranslations("apiMessages.users");
  try {
    const session = await requireAuth();

    const body = await request.json().catch(() => ({}));
    const user = await db.user.findUnique({
      where: { id: session.user.id },
      select: { passwordHash: true, username: true },
    });
    if (user?.passwordHash) {
      const limited = await currentPasswordLimit(session.user.id);
      if (limited) return limited;

      const isValid =
        typeof body.currentPassword === "string" &&
        (await bcrypt.compare(body.currentPassword, user.passwordHash));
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
    }
    // Accounts with no password (OAuth-only) have nothing to confirm
    // with — requireAuth()'s live session check is the only gate
    // available for those, same as it always was.

    // "Vô hiệu hóa" locks the account at once. Whatever it still has in
    // motion with other people is closed first, by name — an open request
    // kept collecting offers and a confirmed booking stayed on the
    // provider's calendar with nobody left to turn up. See
    // services/account-closure.ts.
    await windDownAccount(session.user.id);

    await db.user.update({
      where: { id: session.user.id },
      data: { deletedAt: new Date() },
    });

    // Soft-delete leaves published Profile rows in place; the public reads now
    // filter on `user.deletedAt`, so evict the cached copies immediately.
    await revalidatePublicProfile(session.user.id);
    if (user?.username) revalidateProfileUsername(user.username);

    return NextResponse.json(
      { data: null, error: null, message: t("accountDeleted") },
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
        message: t("deleteFailed"),
      },
      { status: 500 },
    );
  }
}
