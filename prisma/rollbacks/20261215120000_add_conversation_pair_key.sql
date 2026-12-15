-- Undoes 20261215120000_add_conversation_pair_key.
-- Data loss: only the derived pair key; it can be rebuilt from
-- conversation_participants. Roll the application code back first: newer
-- builds write this column.
DROP INDEX IF EXISTS "conversations_pairKey_key";
ALTER TABLE "conversations" DROP COLUMN "pairKey";
