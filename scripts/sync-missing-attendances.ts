/**
 * Script to create missing attendance records for all lessons
 *
 * This script finds all lessons that have students assigned but are missing
 * attendance records for those students, and creates the missing records.
 *
 * Run with: npx tsx scripts/sync-missing-attendances.ts
 */

import { PrismaClient, AttendanceStatus } from "@prisma/client";

const prisma = new PrismaClient();

interface SyncStats {
  lessonsProcessed: number;
  lessonsWithMissingAttendances: number;
  attendancesCreated: number;
  errors: { lessonId: string; error: string }[];
}

async function syncMissingAttendances(): Promise<SyncStats> {
  const stats: SyncStats = {
    lessonsProcessed: 0,
    lessonsWithMissingAttendances: 0,
    attendancesCreated: 0,
    errors: [],
  };

  console.log("🔍 Finding lessons with students but missing attendances...\n");

  // Get all active lessons with their students and existing attendances
  const lessons = await prisma.lesson.findMany({
    where: { deleted_at: null },
    select: {
      id: true,
      description: true,
      start: true,
      students: {
        where: { deleted_at: null },
        select: { id: true, first_name: true, last_name: true },
      },
      attendances: {
        where: { deleted_at: null },
        select: { student_id: true },
      },
    },
  });

  console.log(`📚 Found ${lessons.length} active lessons to check\n`);

  for (const lesson of lessons) {
    stats.lessonsProcessed++;

    // Get student IDs that already have attendances
    const existingAttendanceStudentIds = new Set(lesson.attendances.map(a => a.student_id));

    // Find students without attendance records
    const studentsNeedingAttendance = lesson.students.filter(
      s => !existingAttendanceStudentIds.has(s.id)
    );

    if (studentsNeedingAttendance.length === 0) {
      continue;
    }

    stats.lessonsWithMissingAttendances++;

    console.log(
      `📝 Lesson: "${lesson.description || "Untitled"}" (${lesson.start.toLocaleDateString()})`
    );
    console.log(`   ID: ${lesson.id}`);
    console.log(`   Students in lesson: ${lesson.students.length}`);
    console.log(`   Existing attendances: ${lesson.attendances.length}`);
    console.log(`   Missing attendances: ${studentsNeedingAttendance.length}`);

    try {
      // Create missing attendance records
      const result = await prisma.lessonAttendance.createMany({
        data: studentsNeedingAttendance.map(student => ({
          lesson_id: lesson.id,
          student_id: student.id,
          status: AttendanceStatus.AUSSTEHEND,
        })),
        skipDuplicates: true,
      });

      stats.attendancesCreated += result.count;
      console.log(`   ✅ Created ${result.count} attendance records`);

      // List the students
      for (const student of studentsNeedingAttendance) {
        console.log(`      - ${student.first_name} ${student.last_name}`);
      }
      console.log();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      stats.errors.push({ lessonId: lesson.id, error: errorMessage });
      console.log(`   ❌ Error: ${errorMessage}\n`);
    }
  }

  return stats;
}

async function main() {
  console.log("=".repeat(60));
  console.log("  Sync Missing Lesson Attendances");
  console.log("=".repeat(60));
  console.log();

  try {
    const stats = await syncMissingAttendances();

    console.log("=".repeat(60));
    console.log("  Summary");
    console.log("=".repeat(60));
    console.log(`  Lessons processed:              ${stats.lessonsProcessed}`);
    console.log(`  Lessons with missing records:   ${stats.lessonsWithMissingAttendances}`);
    console.log(`  Attendance records created:     ${stats.attendancesCreated}`);
    console.log(`  Errors:                         ${stats.errors.length}`);

    if (stats.errors.length > 0) {
      console.log("\n  Errors encountered:");
      for (const err of stats.errors) {
        console.log(`    - Lesson ${err.lessonId}: ${err.error}`);
      }
    }

    console.log("=".repeat(60));
    console.log();

    if (stats.attendancesCreated > 0) {
      console.log(
        `✅ Successfully created ${stats.attendancesCreated} missing attendance records!`
      );
    } else {
      console.log("✅ All lessons already have attendance records for their students.");
    }
  } catch (error) {
    console.error("❌ Script failed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
