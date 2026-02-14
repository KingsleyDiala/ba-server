-- CreateEnum: StudentStatus
CREATE TYPE "StudentStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'QUIT', 'TRANSFERRED_OUT', 'TRANSFERRED_IN', 'COMPLETED', 'SUSPENDED', 'ARCHIVED');

-- AlterTable: Convert status column from varchar to StudentStatus enum
-- First, drop the default constraint
ALTER TABLE "Student" ALTER COLUMN "status" DROP DEFAULT;

-- Convert existing values to the new enum type
-- Map German values to English enum values
ALTER TABLE "Student"
ALTER COLUMN "status" TYPE "StudentStatus"
USING (
    CASE
        WHEN "status" = 'Aktiv' THEN 'ACTIVE'::"StudentStatus"
        WHEN "status" = 'Inaktiv' THEN 'INACTIVE'::"StudentStatus"
        WHEN "status" = 'Archiviert' THEN 'ARCHIVED'::"StudentStatus"
        WHEN "status" = 'ACTIVE' THEN 'ACTIVE'::"StudentStatus"
        WHEN "status" = 'INACTIVE' THEN 'INACTIVE'::"StudentStatus"
        WHEN "status" = 'QUIT' THEN 'QUIT'::"StudentStatus"
        WHEN "status" = 'TRANSFERRED_OUT' THEN 'TRANSFERRED_OUT'::"StudentStatus"
        WHEN "status" = 'TRANSFERRED_IN' THEN 'TRANSFERRED_IN'::"StudentStatus"
        WHEN "status" = 'COMPLETED' THEN 'COMPLETED'::"StudentStatus"
        WHEN "status" = 'SUSPENDED' THEN 'SUSPENDED'::"StudentStatus"
        WHEN "status" = 'ARCHIVED' THEN 'ARCHIVED'::"StudentStatus"
        ELSE 'ACTIVE'::"StudentStatus"
    END
);

-- Set the new default
ALTER TABLE "Student" ALTER COLUMN "status" SET DEFAULT 'ACTIVE'::"StudentStatus";

-- Make status column NOT NULL
ALTER TABLE "Student" ALTER COLUMN "status" SET NOT NULL;
