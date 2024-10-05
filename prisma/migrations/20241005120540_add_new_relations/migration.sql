-- CreateTable
CREATE TABLE "_ClassToDrivingInstructor" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(10) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "_ClassToDrivingInstructor_AB_unique" ON "_ClassToDrivingInstructor"("A", "B");

-- CreateIndex
CREATE INDEX "_ClassToDrivingInstructor_B_index" ON "_ClassToDrivingInstructor"("B");

-- AddForeignKey
ALTER TABLE "_ClassToDrivingInstructor" ADD CONSTRAINT "_ClassToDrivingInstructor_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToDrivingInstructor" ADD CONSTRAINT "_ClassToDrivingInstructor_B_fkey" FOREIGN KEY ("B") REFERENCES "DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
