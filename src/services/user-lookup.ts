import { db } from "@/lib/db";

/**
 * Which account an email address belongs to, whatever capitals it is typed
 * in.
 *
 * Addresses were stored exactly as typed and looked up exactly as typed, so
 * "An@Gmail.com" and "an@gmail.com" were two different accounts to the
 * database: the same person could register twice, and someone who signed up
 * with a capital letter could not sign in without it. New addresses are now
 * stored in lower case (registration, email change), and every lookup goes
 * through here.
 *
 * Rows stored before that were lower-cased by migration
 * 20261215100000_lowercase_user_emails, which also made the database refuse
 * the same address in another capitalisation (unique index on lower(email)).
 * The any-capitalisation fallback below is kept for a database that has not
 * had that migration yet; oldest account first, so the answer is at least
 * always the same one.
 */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const typed = email.trim();
  if (!typed) return null;
  const exact = await db.user.findUnique({
    where: { email: typed },
    select: { id: true },
  });
  if (exact) return exact.id;
  const anyCase = await db.user.findFirst({
    where: { email: { equals: typed, mode: "insensitive" } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return anyCase?.id ?? null;
}
