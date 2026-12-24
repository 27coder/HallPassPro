-- AlterTable
ALTER TABLE "User" ADD COLUMN     "passwordExpiresAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "EndedSession" (
    "id" TEXT NOT NULL,
    "forgetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EndedSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EndedSession_forgetAt_idx" ON "EndedSession"("forgetAt");

-- One-time passwords from before this change get the same limit, counted from now.
UPDATE "User" SET "passwordExpiresAt" = now() AT TIME ZONE 'UTC' + interval '90 days' WHERE "mustChangePassword";
