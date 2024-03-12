-- CreateTable
CREATE TABLE "TrainingCourse" (
    "id" VARCHAR(10) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "description" VARCHAR(1000),
    "start_date" TIMESTAMP NOT NULL,
    "end_date" TIMESTAMP NOT NULL,
    "max_participants" VARCHAR(10) NOT NULL,
    "allow_overbooking" BOOLEAN NOT NULL DEFAULT false,
    "bookable_online" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP,
    "archived_at" TIMESTAMP,

    CONSTRAINT "TrainingCourse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_ClassToTrainingCourse" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(10) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "_ClassToTrainingCourse_AB_unique" ON "_ClassToTrainingCourse"("A", "B");

-- CreateIndex
CREATE INDEX "_ClassToTrainingCourse_B_index" ON "_ClassToTrainingCourse"("B");

-- AddForeignKey
ALTER TABLE "_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
