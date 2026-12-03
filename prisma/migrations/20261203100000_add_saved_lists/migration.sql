-- Named lists for saved artists, and sharing one by link (project owner,
-- 03/12/2026, after Airbnb's wishlists: "danh sách có tên" and "chia sẻ
-- danh sách đã lưu").
--
--   saved_lists                new table: a name the user gives a group of
--                              saved artists, and a share token while the
--                              list is shared
--   saved_profiles.listId      nullable, -> saved_lists, ON DELETE SET NULL
--
-- A saved artist is in at most one list; null means "saved, not in a list",
-- which is where every existing row stays. Deleting a list sets its rows
-- back to null, so nobody loses a saved artist by deleting a list.
--
-- Additive only: one new table, one nullable column, three indexes, two
-- foreign keys. No existing row changes, and a build from before this
-- migration never reads either.
--
-- Hand-written from `prisma migrate diff`, like the migrations before it:
-- the diff also proposes `DROP INDEX "profiles_serviceKinds_gin"`, an index
-- made by hand in 20260922044000 that schema.prisma cannot express.
--
-- Rollback (loses every list's name, share link and which artists were in
-- it; the saved artists themselves stay):
--   ALTER TABLE "saved_profiles" DROP CONSTRAINT "saved_profiles_listId_fkey";
--   DROP INDEX "saved_profiles_listId_idx";
--   ALTER TABLE "saved_profiles" DROP COLUMN "listId";
--   DROP TABLE "saved_lists";

-- AlterTable
ALTER TABLE "saved_profiles" ADD COLUMN     "listId" TEXT;

-- CreateTable
CREATE TABLE "saved_lists" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shareToken" TEXT,
    "sharedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saved_lists_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "saved_lists_shareToken_key" ON "saved_lists"("shareToken");

-- CreateIndex
CREATE INDEX "saved_lists_userId_idx" ON "saved_lists"("userId");

-- CreateIndex
CREATE INDEX "saved_profiles_listId_idx" ON "saved_profiles"("listId");

-- AddForeignKey
ALTER TABLE "saved_profiles" ADD CONSTRAINT "saved_profiles_listId_fkey" FOREIGN KEY ("listId") REFERENCES "saved_lists"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_lists" ADD CONSTRAINT "saved_lists_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
