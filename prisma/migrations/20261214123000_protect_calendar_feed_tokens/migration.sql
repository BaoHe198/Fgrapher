ALTER TABLE "users" ADD COLUMN "calendarFeedTokenHash" TEXT;
CREATE UNIQUE INDEX "users_calendarFeedTokenHash_key" ON "users"("calendarFeedTokenHash");
