-- AlterTable
ALTER TABLE "TestPlanner" ADD COLUMN     "class_id" TEXT NOT NULL DEFAULT 'JYLgAKxmslaNXTKNhVlt';

-- AddForeignKey
ALTER TABLE "TestPlanner" ADD CONSTRAINT "TestPlanner_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
