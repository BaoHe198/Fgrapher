-- Undoes 20261218100000_add_booking_group_chats.
-- Data loss: every booking group conversation, with its messages and its
-- members (the older build cannot read a conversation with more than two
-- people, nor a message with no receiver). Direct conversations are
-- untouched. Roll the application code back first: newer builds write
-- these columns.
DELETE FROM "conversations" WHERE "kind" = 'BOOKING_GROUP';
-- Belt and braces: no direct message should lack a receiver.
DELETE FROM "messages" WHERE "receiverId" IS NULL;
ALTER TABLE "messages" ALTER COLUMN "receiverId" SET NOT NULL;

ALTER TABLE "conversation_participants" DROP CONSTRAINT IF EXISTS "conversation_participants_addedById_fkey";
ALTER TABLE "conversation_participants" DROP COLUMN "addedById",
DROP COLUMN "historyVisibleFrom",
DROP COLUMN "leftAt";

ALTER TABLE "conversations" DROP CONSTRAINT IF EXISTS "conversations_bookingId_fkey";
DROP INDEX IF EXISTS "conversations_bookingId_key";
ALTER TABLE "conversations" DROP COLUMN "bookingId",
DROP COLUMN "kind";

DROP TYPE "ConversationKind";
