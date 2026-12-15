CREATE TABLE "pending_cloud_uploads" (
    "publicId" TEXT NOT NULL PRIMARY KEY,
    "resourceType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "pending_cloud_uploads_createdAt_idx" ON "pending_cloud_uploads"("createdAt");
