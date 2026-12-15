-- One waitlist row per address, province and role, enforced by the
-- database (task 67c, 15/12/2026).
--
-- services/waitlist.ts already looks up and writes under a lock, but rows
-- from before that lock, or an address typed in another capitalisation,
-- could leave several rows for the same person and area — each one counted
-- as separate demand. This migration:
--
--   1. collapses duplicates of (lower(email), provinceId, role), keeping the
--      confirmed row if there is one (the earliest confirmation), else the
--      oldest row;
--   2. adds a UNIQUE expression index on (lower(email), provinceId, role).
--
-- Schema.prisma cannot express an expression index (see the comment on
-- WaitlistEntry). Like "profiles_serviceKinds_gin", `prisma migrate diff`
-- will propose dropping "waitlist_entries_email_lower_province_role_key"
-- from now on: leave that line out of every new hand-written migration.
--
-- Rollback: prisma/rollbacks/20261215110000_unique_waitlist_entries.sql
-- drops the index. The duplicate rows deleted here are not restored: each
-- was a second copy of a row that is kept.

-- 1. Collapse duplicates.
DELETE FROM "waitlist_entries" w
USING (
  SELECT "id",
         row_number() OVER (
           PARTITION BY lower("email"), "provinceId", "role"
           ORDER BY ("confirmedAt" IS NULL), "confirmedAt", "createdAt", "id"
         ) AS rank
  FROM "waitlist_entries"
) ranked
WHERE w."id" = ranked."id"
  AND ranked.rank > 1;

-- 2. The database now refuses a second row for the same person and area.
CREATE UNIQUE INDEX "waitlist_entries_email_lower_province_role_key"
  ON "waitlist_entries" (lower("email"), "provinceId", "role");
