-- Sign-in addresses become case-insensitive in the database, not only in
-- code (task 33, 15/12/2026).
--
-- Since 20/11/2026 new addresses are stored lower-case and every look-up
-- ignores case (services/user-lookup.ts findUserIdByEmail), but the only
-- unique key on users.email is an exact match: "An@gmail.com" and
-- "an@gmail.com" could still both be inserted by anything that skipped the
-- code path. This migration:
--
--   1. stops, with a message naming the problem, if lower-casing would merge
--      two accounts or hand one account's address to another — a deploy that
--      fails here has changed nothing, and the rows need a human decision;
--   2. lower-cases users.email and users."pendingEmail", and the copies of
--      those addresses that open links are checked against
--      (verification_tokens.identifier for password reset,
--      email_verification_tokens."targetEmail"), so a link sent before the
--      deploy keeps working;
--   3. adds a UNIQUE index on lower("email").
--
-- The index is an expression index, which schema.prisma cannot express
-- (see the comment on User.email). Like "profiles_serviceKinds_gin",
-- `prisma migrate diff` will propose `DROP INDEX "users_email_lower_key"`
-- from now on: leave that line out of every new hand-written migration.
--
-- Rollback: prisma/rollbacks/20261215100000_lowercase_user_emails.sql drops
-- the index. The original capitalisation is not kept anywhere and cannot be
-- restored; lower-case addresses keep working with every build since 20/11.

-- 1. Collisions: stop the deploy instead of guessing.
DO $$
DECLARE
  clash TEXT;
BEGIN
  SELECT string_agg(addr, ', ') INTO clash
  FROM (
    SELECT lower("email") AS addr
    FROM "users"
    GROUP BY lower("email")
    HAVING count(*) > 1
  ) dupes;
  IF clash IS NOT NULL THEN
    RAISE EXCEPTION
      'lowercase_user_emails: several accounts share a sign-in email once case is ignored (%). Merge or rename them by hand, then deploy again.',
      clash;
  END IF;

  SELECT string_agg(lower(waiting."pendingEmail"), ', ') INTO clash
  FROM "users" waiting
  JOIN "users" holder
    ON lower(holder."email") = lower(waiting."pendingEmail")
   AND holder."id" <> waiting."id"
  WHERE waiting."pendingEmail" IS NOT NULL;
  IF clash IS NOT NULL THEN
    RAISE EXCEPTION
      'lowercase_user_emails: an account is waiting to change its email to an address another account already signs in with, ignoring case (%). Clear that pendingEmail by hand, then deploy again.',
      clash;
  END IF;
END $$;

-- 2. Lower-case the addresses, and the copies open links compare against.
--    Token copies first, while the user rows still hold the old spelling.
UPDATE "verification_tokens" vt
SET "identifier" = lower(vt."identifier")
FROM "users" u
WHERE vt."identifier" = u."email"
  AND u."email" <> lower(u."email");

UPDATE "email_verification_tokens"
SET "targetEmail" = lower("targetEmail")
WHERE "targetEmail" IS NOT NULL
  AND "targetEmail" <> lower("targetEmail");

UPDATE "users"
SET "email" = lower("email")
WHERE "email" <> lower("email");

UPDATE "users"
SET "pendingEmail" = lower("pendingEmail")
WHERE "pendingEmail" IS NOT NULL
  AND "pendingEmail" <> lower("pendingEmail");

-- 3. The database now refuses the same address in another capitalisation.
CREATE UNIQUE INDEX "users_email_lower_key" ON "users" (lower("email"));
