-- CreateTable
CREATE TABLE "_StudentToTrainingCourse" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(10) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "_StudentToTrainingCourse_AB_unique" ON "_StudentToTrainingCourse"("A", "B");

-- CreateIndex
CREATE INDEX "_StudentToTrainingCourse_B_index" ON "_StudentToTrainingCourse"("B");

-- AddForeignKey
ALTER TABLE "_StudentToTrainingCourse" ADD CONSTRAINT "_StudentToTrainingCourse_A_fkey" FOREIGN KEY ("A") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTrainingCourse" ADD CONSTRAINT "_StudentToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
