-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "citizenship" VARCHAR(30),
ADD COLUMN     "class" VARCHAR(10),
ADD COLUMN     "course" VARCHAR(30),
ADD COLUMN     "info" VARCHAR(100),
ADD COLUMN     "instructore" VARCHAR(30),
ADD COLUMN     "issue_type" VARCHAR(30),
ADD COLUMN     "language" VARCHAR(30),
ADD COLUMN     "location" VARCHAR(25),
ADD COLUMN     "price_list" VARCHAR(30),
ADD COLUMN     "registered_at" TIMESTAMP(3),
ADD COLUMN     "salutation" VARCHAR(10),
ADD COLUMN     "visual_aid" BOOLEAN;
