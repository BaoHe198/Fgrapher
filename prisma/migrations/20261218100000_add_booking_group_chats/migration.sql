-- "Nhóm trao đổi": one group conversation per accepted booking
-- (task 54, 18/12/2026).
--
--   conversations."kind"          DIRECT (default, every existing row) or
--                                 BOOKING_GROUP
--   conversations."bookingId"     nullable, UNIQUE, FK bookings ON DELETE
--                                 SET NULL — a booking has at most one group
--   conversation_participants."historyVisibleFrom"
--                                 nullable; the earliest message a member
--                                 added later may read (NULL = everything)
--   conversation_participants."addedById"
--                                 nullable FK users ON DELETE SET NULL; who
--                                 added the member by hand
--   conversation_participants."leftAt"
--                                 nullable; when the member left or was
--                                 removed
--   messages."receiverId"         now nullable: a group message goes to
--                                 every member, not to one receiver
--
-- Purely additive for existing data: every current conversation becomes
-- DIRECT, every current message keeps its receiver.
--
-- Hand-written: the generated diff also proposes `DROP INDEX
-- "profiles_serviceKinds_gin"`, an index made by hand that schema.prisma
-- cannot express.
--
-- Rollback: prisma/rollbacks/20261218100000_add_booking_group_chats.sql
-- (deletes the group conversations and their messages).

-- CreateEnum
CREATE TYPE "ConversationKind" AS ENUM ('DIRECT', 'BOOKING_GROUP');

-- AlterTable
ALTER TABLE "conversation_participants" ADD COLUMN     "addedById" TEXT,
ADD COLUMN     "historyVisibleFrom" TIMESTAMP(3),
ADD COLUMN     "leftAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "bookingId" TEXT,
ADD COLUMN     "kind" "ConversationKind" NOT NULL DEFAULT 'DIRECT';

-- AlterTable
ALTER TABLE "messages" ALTER COLUMN "receiverId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "conversations_bookingId_key" ON "conversations"("bookingId");

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
