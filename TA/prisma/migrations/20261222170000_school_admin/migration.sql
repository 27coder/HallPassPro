-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "Destination" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Destination_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Destination_name_key" ON "Destination"("name");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- The buttons that used to be fixed in the code. An admin can change them now.
INSERT INTO "Destination" ("id", "name")
SELECT gen_random_uuid()::text, "name"
FROM unnest(ARRAY['Restroom', 'Nurse', 'Library', 'Water Fountain', 'Counselor', 'Main Office']) AS "name";
