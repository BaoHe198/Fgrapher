-- One direct conversation per pair of users, enforced by the database
-- (task 67d, 15/12/2026).
--
--   conversations."pairKey"   nullable TEXT, UNIQUE
--
-- The two participants' user ids, sorted and joined with ":" — the key
-- services/messaging.ts conversationPairKey builds, and already used as the
-- find-or-create lock. getOrCreateConversation now writes it on every new
-- conversation, and a unique violation on it falls back to the existing one.
--
-- Backfill: every conversation with exactly two participants gets its key.
-- Sorting uses COLLATE "C" so the order matches JavaScript's default sort
-- (code-unit order) for the ids. If the same pair already has several
-- conversations (from before the 20/11/2026 lock), only the oldest gets the
-- key; the others keep NULL and stay readable as before. A conversation with
-- any other number of participants keeps NULL too.
--
-- Hand-written: the generated diff also proposes `DROP INDEX
-- "profiles_serviceKinds_gin"`, `DROP INDEX "users_email_lower_key"` and
-- `DROP INDEX "waitlist_entries_email_lower_province_role_key"`, indexes made
-- by hand that schema.prisma cannot express.
--
-- Rollback: prisma/rollbacks/20261215120000_add_conversation_pair_key.sql
-- (loses only the derived key; it can be rebuilt from the participants).

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN "pairKey" TEXT;

-- Backfill
WITH pairs AS (
  SELECT cp."conversationId",
         string_agg(cp."userId", ':' ORDER BY cp."userId" COLLATE "C") AS key
  FROM "conversation_participants" cp
  GROUP BY cp."conversationId"
  HAVING count(*) = 2
),
ranked AS (
  SELECT p."conversationId",
         p.key,
         row_number() OVER (
           PARTITION BY p.key ORDER BY c."createdAt", c."id"
         ) AS rank
  FROM pairs p
  JOIN "conversations" c ON c."id" = p."conversationId"
)
UPDATE "conversations" c
SET "pairKey" = ranked.key
FROM ranked
WHERE c."id" = ranked."conversationId"
  AND ranked.rank = 1;

-- CreateIndex
CREATE UNIQUE INDEX "conversations_pairKey_key" ON "conversations"("pairKey");
