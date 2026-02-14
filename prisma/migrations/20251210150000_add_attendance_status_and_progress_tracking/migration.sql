-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('ANWESEND', 'ABWESEND', 'ENTSCHULDIGT', 'AUSSTEHEND');

-- Add progress_counted to Lesson
ALTER TABLE "Lesson" ADD COLUMN "progress_counted" BOOLEAN NOT NULL DEFAULT false;

-- Add progress_counted to LessonAttendance
ALTER TABLE "LessonAttendance" ADD COLUMN "progress_counted" BOOLEAN NOT NULL DEFAULT false;

-- Change LessonAttendance.status from LessonStatus to AttendanceStatus
-- First, add a new temporary column
ALTER TABLE "LessonAttendance" ADD COLUMN "status_new" "AttendanceStatus" NOT NULL DEFAULT 'AUSSTEHEND';

-- Migrate existing data: map old LessonStatus values to new AttendanceStatus
-- GEPLANT -> AUSSTEHEND (pending)
-- ABGESCHLOSSEN -> ANWESEND (present, since they completed)
-- VERPASST -> ABWESEND (absent)
-- ABGESAGT -> AUSSTEHEND (pending, cancelled lessons)
-- VERSCHOBEN -> AUSSTEHEND (pending, rescheduled)
-- ARCHIVIERT -> AUSSTEHEND (pending)
UPDATE "LessonAttendance" SET "status_new" = 
  CASE 
    WHEN "status" = 'ABGESCHLOSSEN' THEN 'ANWESEND'::"AttendanceStatus"
    WHEN "status" = 'VERPASST' THEN 'ABWESEND'::"AttendanceStatus"
    ELSE 'AUSSTEHEND'::"AttendanceStatus"
  END;

-- Drop the old column and rename the new one
ALTER TABLE "LessonAttendance" DROP COLUMN "status";
ALTER TABLE "LessonAttendance" RENAME COLUMN "status_new" TO "status";

-- Add unique constraint on lesson_id + student_id
ALTER TABLE "LessonAttendance" ADD CONSTRAINT "LessonAttendance_lesson_id_student_id_key" UNIQUE ("lesson_id", "student_id");
