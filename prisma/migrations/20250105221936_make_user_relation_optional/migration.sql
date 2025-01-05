-- DropForeignKey
ALTER TABLE "Availability" DROP CONSTRAINT "Availability_user_id_fkey";

-- AlterTable
ALTER TABLE "Availability" ALTER COLUMN "user_id" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Availability" ADD CONSTRAINT "Availability_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
