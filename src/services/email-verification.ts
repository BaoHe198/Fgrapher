import bcrypt from "bcryptjs";
import crypto from "crypto";

import { appUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db-lock";
import { getTranslations } from "next-intl/server";

import { bookingEmailShell, sendEmail, verifyEmailHtml } from "@/lib/email";
import { escapeHtml } from "@/lib/utils";
import {
  type BillingInterval,
  pendingPaidRoles,
} from "@/lib/account/onboarding-destination";
import { buildVerificationPath } from "@/lib/account/verification-link";
import {
  issueCredential,
  prismaCredentialStore,
} from "@/services/credential-email";
import { credentialEmailKey } from "@/services/email-outbox-policy";

// Credential signups must prove they control the address they registered
// with before they can sign in. OAuth is unaffected: Google has already
// verified the address, and the Prisma adapter stamps emailVerified at
// account link time.
//
// The gate itself lives in lib/auth.ts's credentials authorize().

const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export function hashVerificationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Issues a fresh verification token, invalidating any earlier one for the
 * same user so only the most recent link works.
 *
 * An upsert on the unique `userId`, not delete-then-insert: two overlapping
 * resend requests each deleting against their own snapshot would both
 * insert and leave two live tokens, which quietly breaks the "a new link
 * kills the old one" promise. The unique constraint makes that impossible
 * — the worst case is a losing writer retrying into an update.
 *
 * Only the hash is stored here, so this table can't be replayed to verify
 * an account. The raw link does live in the rendered body in email_outbox
 * while a retry could still need it — see EmailOutbox.sensitive for what
 * bounds that.
 */
export async function createEmailVerificationToken(
  userId: string,
  store: EmailVerificationStore = prismaStore,
  targetEmail?: string,
) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

  const record = await store.issue({
    userId,
    tokenHash,
    expiresAt,
    targetEmail,
  });

  // tokenHash, not record.id, is what identifies an *issuance*. Because
  // the write above is an upsert keyed on userId, the row id is stable for
  // the life of the account — using it as an idempotency key meant every
  // resend after the first collided with the first outbox row, so a failed
  // resend was never queued and a successful one was never recorded. The
  // hash changes with every token, which is exactly the granularity the
  // outbox needs.
  return {
    rawToken,
    tokenHash,
    tokenId: record.id,
    expiresAt: record.expiresAt,
  };
}

/**
 * Issues a token and emails the link. Never throws: a failure to send must
 * not roll back the registration that triggered it — the account exists,
 * the token exists, and the user can ask for the link again. The outbox
 * retries on its own.
 */
/** "an***@gmail.com": enough to recognise, not the whole address. */
function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  return `${local.slice(0, 2)}***@${domain}`;
}

/**
 * Tells the CURRENT sign-in address that a change to another one was asked
 * for. Sent at the request, not at the confirmation: that is while there is
 * still time to act. Never throws — the change itself has already been
 * recorded as pending.
 */
export async function sendEmailChangeNotice({
  userId,
  oldEmail,
  newEmail,
}: {
  userId: string;
  oldEmail: string;
  newEmail: string;
}) {
  try {
    const t = await getTranslations({
      locale: "vi",
      namespace: "libServices.email",
    });
    await sendEmail({
      to: oldEmail,
      subject: t("emailChangeRequested.subject"),
      html: bookingEmailShell({
        t,
        heading: t("emailChangeRequested.heading"),
        body: t("emailChangeRequested.body", {
          newEmail: escapeHtml(maskEmail(newEmail)),
        }),
        ctaLabel: t("emailChangeRequested.cta"),
        ctaUrl: appUrl("/dashboard/settings/account"),
      }),
      // One notice per requested address: saving the same change twice
      // must not send it twice.
      idempotencyKey: `email-change-notice:${userId}:${newEmail}`,
    });
  } catch (error) {
    console.error("[Email change] Notice to the old address failed", {
      userId,
      error,
    });
  }
}

export async function sendVerificationEmail({
  userId,
  email,
  interval,
}: {
  userId: string;
  email: string;
  /**
   * The billing period the user picked at signup. Carried in the link
   * because the server has no other way to remember it — it is a UI choice
   * that never reaches the database — and because the link is the only
   * thing that survives the trip through an inbox, including onto another
   * device. Two harmless values, validated on the way back in.
   */
  interval?: BillingInterval;
}): Promise<{ sent: boolean; queued: boolean }> {
  try {
    const { rawToken, tokenHash } = await createEmailVerificationToken(
      userId,
      prismaStore,
      email,
    );

    const result = await sendEmail({
      to: email,
      subject: "Xác minh email Fgrapher của bạn",
      html: verifyEmailHtml({
        verifyUrl: appUrl(buildVerificationPath({ rawToken, interval })),
      }),
      // Scoped to the issued token, not to the user or the address: every
      // resend mints a new token and therefore a new key, so a legitimately
      // repeated request always sends. What this prevents is one token
      // being emailed twice if this path is somehow retried.
      //
      // The hash is no more sensitive here than the row already is — the
      // outbox stores the rendered email, which contains the raw link.
      //
      // It is a credential key: it also names the account, so issuing a newer
      // link can cancel this one's queued retry, and a retry can check it is
      // still the live link before it is queued or sent
      // (services/credential-email.ts).
      idempotencyKey: credentialEmailKey({
        type: "email-verification",
        accountId: userId,
        issuanceId: tokenHash,
      }),
      // The body contains the raw verification link.
      sensitive: true,
    });

    return { sent: result.success, queued: result.queued };
  } catch (err) {
    console.error("[Email Verification] Failed to issue verification email", {
      error: err instanceof Error ? err.message : String(err),
    });
    return { sent: false, queued: false };
  }
}

export type VerifyEmailResult =
  // userId is for the caller's own server-side use (deriving where to send
  // the user next). It is never returned to the browser.
  | { status: "verified"; email: string; userId: string }
  | { status: "already_verified"; email: string; userId: string }
  // A confirmed email change: `email` is the account's new address.
  | { status: "email_changed"; email: string; userId: string }
  // The new address was taken by another account before the link was used.
  | { status: "email_taken" }
  | { status: "password_required" }
  | { status: "invalid" }
  | { status: "expired" };

interface TokenRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  targetEmail?: string | null;
  user: {
    email: string;
    emailVerified: Date | null;
    deletedAt: Date | null;
    /** Set while an email change waits for this link. */
    pendingEmail?: string | null;
  };
}

/**
 * The three database operations verifyEmailToken needs, behind an
 * interface so the consume-once behaviour can be tested against two
 * genuinely interleaved callers without a live Postgres.
 */
export interface EmailVerificationStore {
  /**
   * Stores a newly issued token, replacing any existing one for the user.
   * Must keep at most one row per user — that invariant is what makes
   * "issuing a new link kills the old one" true.
   */
  issue(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    targetEmail?: string;
  }): Promise<{ id: string; expiresAt: Date }>;
  findByHash(tokenHash: string): Promise<TokenRecord | null>;
  /**
   * Deletes the token and marks the user verified in one transaction.
   * Returns false if the token was already gone — i.e. another request
   * consumed it first. MUST be atomic: the delete is what arbitrates the
   * race, so it has to be the thing that can only succeed once.
   */
  consume(
    tokenId: string,
    userId: string,
    verifiedAt: Date,
    tokenHash: string,
    passwordHash: string,
  ): Promise<boolean>;
  /**
   * Consumes the token and moves `pendingEmail` into `email` (verified now)
   * in one transaction. "lost": the token was already gone (another request
   * used it). "taken": another account holds that address by now — nothing
   * changes, and the pending address is cleared so it can't be retried.
   */
  confirmPendingEmail(
    tokenId: string,
    userId: string,
    newEmail: string,
    oldEmail: string,
    verifiedAt: Date,
    tokenHash: string,
  ): Promise<"changed" | "lost" | "taken">;
  /** Discards a token without verifying anyone (expired, already done). */
  discard(tokenId: string, tokenHash: string): Promise<void>;
  /**
   * Current verification state, re-read after losing a consume race — the
   * only way to tell "someone else verified this account" from "the token
   * vanished for another reason".
   */
  getVerificationState(
    userId: string,
  ): Promise<{ emailVerified: Date | null } | null>;
}

const prismaStore: EmailVerificationStore = {
  // Issued through issueCredential, which writes the token and cancels any
  // retry still queued for the previous link in one transaction under the
  // per-user issuance lock. That lock serialises concurrent resends, which
  // is also what used to need a P2002 retry around a racing upsert.
  issue: async ({ userId, tokenHash, expiresAt, targetEmail }) => {
    const { tokenRowId } = await issueCredential(
      { type: "email-verification", userId, tokenHash, expiresAt, targetEmail },
      prismaCredentialStore,
    );
    if (!tokenRowId) {
      // The verification upsert always returns its row; reaching this means
      // the store implementation changed underneath us.
      throw new Error("issueCredential returned no verification token row");
    }
    return { id: tokenRowId, expiresAt };
  },

  findByHash: (tokenHash) =>
    db.emailVerificationToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        targetEmail: true,
        user: {
          select: {
            email: true,
            emailVerified: true,
            deletedAt: true,
            pendingEmail: true,
          },
        },
      },
    }),

  consume: async (tokenId, userId, verifiedAt, tokenHash, passwordHash) =>
    db.$transaction(async (tx) => {
      // deleteMany, not delete: it reports how many rows it matched
      // instead of throwing, and under Postgres' READ COMMITTED a second
      // concurrent delete of the same row blocks until the first commits
      // and then matches nothing. Exactly one caller sees count === 1.
      const { count } = await tx.emailVerificationToken.deleteMany({
        where: { id: tokenId, tokenHash, expiresAt: { gt: verifiedAt } },
      });
      if (count !== 1) return false;

      await tx.user.update({
        where: { id: userId },
        data: {
          emailVerified: verifiedAt,
          passwordHash,
          sessionVersion: { increment: 1 },
        },
      });
      return true;
    }),

  confirmPendingEmail: async (
    tokenId,
    userId,
    newEmail,
    oldEmail,
    verifiedAt,
    tokenHash,
  ) => {
    // Two accounts confirming the same new address at the same instant both
    // pass the holder check; the unique index on lower(email) refuses the
    // second swap, which is the same answer as finding a holder.
    const outcome = await db
      .$transaction(async (tx) => {
        const { count } = await tx.emailVerificationToken.deleteMany({
          where: { id: tokenId, tokenHash, expiresAt: { gt: verifiedAt } },
        });
        if (count !== 1) return "lost" as const;
        const holder = await tx.user.findFirst({
          where: { email: { equals: newEmail, mode: "insensitive" } },
          select: { id: true },
        });
        if (holder && holder.id !== userId) return "taken" as const;
        await tx.verificationToken.deleteMany({
          where: { identifier: oldEmail },
        });
        // Only if the pending address is still the one this link was sent
        // for: a newer change request issues a new token anyway.
        const { count: changed } = await tx.user.updateMany({
          where: {
            id: userId,
            email: oldEmail,
            pendingEmail: newEmail,
            deletedAt: null,
          },
          data: {
            email: newEmail,
            sessionVersion: { increment: 1 },
            pendingEmail: null,
            emailVerified: verifiedAt,
          },
        });
        return changed === 1 ? ("changed" as const) : ("lost" as const);
      })
      .catch((err: unknown) => {
        if (isUniqueViolation(err)) return "taken" as const;
        throw err;
      });
    if (outcome === "taken") {
      await db.user.updateMany({
        where: { id: userId, pendingEmail: newEmail },
        data: { pendingEmail: null },
      });
    }
    return outcome;
  },

  discard: async (tokenId, tokenHash) => {
    await db.emailVerificationToken.deleteMany({
      where: { id: tokenId, tokenHash },
    });
  },

  getVerificationState: (userId) =>
    db.user.findUnique({
      where: { id: userId },
      select: { emailVerified: true },
    }),
};

/**
 * Consumes a verification token. Single-use and replay-safe.
 *
 * The token is consumed by the delete itself rather than by a read
 * followed by a write, so two requests arriving together (a mail client
 * prefetching the link while the user also clicks it, a double-submit)
 * cannot both consume it. The loser doesn't get an error — the account is
 * verified either way, so it reports `already_verified`, which is the
 * truth from its point of view.
 *
 * `invalid` and `expired` say nothing about whether an account exists for
 * the address, so a guessed token can't be used to probe the user table.
 */
export async function verifyEmailToken(
  rawToken: string,
  store: EmailVerificationStore = prismaStore,
  password?: string,
  hashPassword = (value: string) => bcrypt.hash(value, 12),
): Promise<VerifyEmailResult> {
  if (!rawToken) return { status: "invalid" };

  const tokenHash = hashVerificationToken(rawToken);
  const record = await store.findByHash(tokenHash);

  if (!record || record.user.deletedAt) return { status: "invalid" };

  if (record.expiresAt.getTime() < Date.now()) {
    // Clear it out so a stale row can't linger; the user asks for a new one.
    await store.discard(record.id, tokenHash);
    return { status: "expired" };
  }

  // A link sent for an email change: the address moves only now, once its
  // owner has shown they read mail there.
  const pendingEmail = record.user.pendingEmail;
  if (pendingEmail) {
    if (pendingEmail !== record.targetEmail) return { status: "invalid" };
    const outcome = await store.confirmPendingEmail(
      record.id,
      record.userId,
      pendingEmail,
      record.user.email,
      new Date(),
      tokenHash,
    );
    if (outcome === "changed") {
      return {
        status: "email_changed",
        email: pendingEmail,
        userId: record.userId,
      };
    }
    return outcome === "taken"
      ? { status: "email_taken" }
      : { status: "invalid" };
  }

  if (record.targetEmail && record.targetEmail !== record.user.email)
    return { status: "invalid" };

  if (record.user.emailVerified) {
    await store.discard(record.id, tokenHash);
    return {
      status: "already_verified",
      email: record.user.email,
      userId: record.userId,
    };
  }

  if (password === undefined) return { status: "password_required" };

  const passwordHash = await hashPassword(password);
  const consumed = await store.consume(
    record.id,
    record.userId,
    new Date(),
    tokenHash,
    passwordHash,
  );

  if (consumed)
    return {
      status: "verified",
      email: record.user.email,
      userId: record.userId,
    };

  // The token was gone by the time we tried to consume it. Usually that's
  // a concurrent request that verified the account a moment ago, and
  // reporting success is right. But it can also be the token disappearing
  // for an unrelated reason (an admin purge, a cascade), in which case
  // nobody verified anything — so re-read the state instead of assuming.
  // Claiming "already verified" for an account that is still unverified
  // would tell the user they can sign in when they can't.
  const state = await store.getVerificationState(record.userId);

  return state?.emailVerified
    ? {
        status: "already_verified",
        email: record.user.email,
        userId: record.userId,
      }
    : { status: "invalid" };
}

/**
 * The account's paid roles that are still inactive — the ones onboarding
 * has yet to collect payment for.
 */
export async function getPendingPaidRoles(userId: string) {
  const roles = await db.userRole.findMany({
    where: { userId },
    select: { role: true, active: true },
  });
  return pendingPaidRoles(roles);
}

/**
 * Re-issues a verification link. Returns nothing the caller can use to
 * tell whether the address is registered — the route reports the same
 * success either way, so this endpoint can't be used to enumerate accounts.
 */
export async function resendVerificationEmail(
  email: string,
  /**
   * The billing period, when the caller knows it. A replacement link that
   * dropped it would quietly move a year-plan signup onto the monthly
   * default at checkout — the resend is the *likely* path for exactly that
   * user, since it is what they reach for when the first email fails.
   */
  interval?: BillingInterval,
): Promise<void> {
  const normalized = email.trim();
  const select = {
    id: true,
    email: true,
    emailVerified: true,
    passwordHash: true,
    deletedAt: true,
    isSuspended: true,
  } as const;

  // Exact match first, because that's how registration stored it: nothing
  // in this codebase lowercases an address on the way in, so an account
  // created as "Bao@Example.com" is stored that way and looked up that way
  // at login. Only if that misses do we retry case-insensitively, so
  // someone typing their address in a different case still gets their
  // link. (Normalising addresses repo-wide is the real fix — it needs a
  // migration and a decision about existing rows, so it is deliberately
  // not smuggled in here.)
  const user =
    (await db.user.findUnique({ where: { email: normalized }, select })) ??
    (await db.user.findFirst({
      where: { email: { equals: normalized, mode: "insensitive" } },
      select,
    }));

  // Nothing to do for an unknown address, an already-verified account, a
  // suspended or deleted one, or an OAuth-only account (which has no
  // password and was verified by the provider).
  if (
    !user ||
    user.deletedAt ||
    user.isSuspended ||
    user.emailVerified ||
    !user.passwordHash
  ) {
    return;
  }

  await sendVerificationEmail({ userId: user.id, email: user.email, interval });
}
