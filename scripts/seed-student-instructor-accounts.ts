import { PrismaClient, EntityType } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

interface AccountCreationResult {
  type: "STUDENT" | "INSTRUCTOR";
  entityId: string;
  email: string;
  name: string;
  success: boolean;
  error?: string;
}

/**
 * Create accounts for all students and instructors who don't have one yet
 * - Uses email as initial password
 * - Assigns appropriate role (STUDENT/INSTRUCTOR)
 * - Skips entities that already have accounts
 */
async function seedStudentAndInstructorAccounts() {
  console.log("🚀 Starting account creation for students and instructors...\n");

  const results: AccountCreationResult[] = [];

  // Get roles
  const studentRole = await prisma.role.findFirst({
    where: { name: "STUDENT", deleted_at: null },
  });

  const instructorRole = await prisma.role.findFirst({
    where: { name: "INSTRUCTOR", deleted_at: null },
  });

  if (!studentRole || !instructorRole) {
    console.error("❌ Required roles not found. Please run the roles seed first.");
    console.log("   Run: pnpm seed");
    return;
  }

  // Get all existing accounts to check which entities already have accounts
  const existingAccounts = await prisma.account.findMany({
    where: { deleted_at: null },
    select: { entity_type: true, entity_id: true },
  });

  const existingAccountMap = new Set(
    existingAccounts.map(acc => `${acc.entity_type}:${acc.entity_id}`)
  );

  // ============================================
  // PROCESS STUDENTS
  // ============================================
  console.log("📚 Processing students...\n");

  const students = await prisma.student.findMany({
    where: { deleted_at: null },
    select: {
      id: true,
      email: true,
      first_name: true,
      last_name: true,
    },
  });

  console.log(`   Found ${students.length} total students`);

  let studentsCreated = 0;
  let studentsSkipped = 0;

  for (const student of students) {
    const accountKey = `STUDENT:${student.id}`;

    if (existingAccountMap.has(accountKey)) {
      studentsSkipped++;
      results.push({
        type: "STUDENT",
        entityId: student.id,
        email: student.email,
        name: `${student.first_name} ${student.last_name}`,
        success: true,
        error: "Account already exists",
      });
      continue;
    }

    try {
      // Hash the email as password
      const hashedPassword = await bcrypt.hash(student.email, 12);

      // Create account
      const account = await prisma.account.create({
        data: {
          email: student.email,
          password: hashedPassword,
          entity_type: EntityType.STUDENT,
          entity_id: student.id,
          is_active: true,
          email_verified: false,
        },
      });

      // Assign STUDENT role
      await prisma.accountRole.create({
        data: {
          account_id: account.id,
          role_id: studentRole.id,
        },
      });

      studentsCreated++;
      results.push({
        type: "STUDENT",
        entityId: student.id,
        email: student.email,
        name: `${student.first_name} ${student.last_name}`,
        success: true,
      });

      console.log(
        `   ✅ Created account for student: ${student.first_name} ${student.last_name} (${student.email})`
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      results.push({
        type: "STUDENT",
        entityId: student.id,
        email: student.email,
        name: `${student.first_name} ${student.last_name}`,
        success: false,
        error: errorMessage,
      });
      console.error(`   ❌ Failed to create account for student ${student.id}: ${errorMessage}`);
    }
  }

  console.log(
    `\n   Students summary: ${studentsCreated} created, ${studentsSkipped} skipped (already exist)\n`
  );

  // ============================================
  // PROCESS INSTRUCTORS
  // ============================================
  console.log("👨‍🏫 Processing instructors...\n");

  const instructors = await prisma.drivingInstructor.findMany({
    where: { deleted_at: null },
    select: {
      id: true,
      email: true,
      first_name: true,
      last_name: true,
    },
  });

  console.log(`   Found ${instructors.length} total instructors`);

  let instructorsCreated = 0;
  let instructorsSkipped = 0;

  for (const instructor of instructors) {
    const accountKey = `INSTRUCTOR:${instructor.id}`;

    if (existingAccountMap.has(accountKey)) {
      instructorsSkipped++;
      results.push({
        type: "INSTRUCTOR",
        entityId: instructor.id,
        email: instructor.email,
        name: `${instructor.first_name} ${instructor.last_name}`,
        success: true,
        error: "Account already exists",
      });
      continue;
    }

    try {
      // Hash the email as password
      const hashedPassword = await bcrypt.hash(instructor.email, 12);

      // Create account
      const account = await prisma.account.create({
        data: {
          email: instructor.email,
          password: hashedPassword,
          entity_type: EntityType.INSTRUCTOR,
          entity_id: instructor.id,
          is_active: true,
          email_verified: false,
        },
      });

      // Assign INSTRUCTOR role
      await prisma.accountRole.create({
        data: {
          account_id: account.id,
          role_id: instructorRole.id,
        },
      });

      instructorsCreated++;
      results.push({
        type: "INSTRUCTOR",
        entityId: instructor.id,
        email: instructor.email,
        name: `${instructor.first_name} ${instructor.last_name}`,
        success: true,
      });

      console.log(
        `   ✅ Created account for instructor: ${instructor.first_name} ${instructor.last_name} (${instructor.email})`
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      results.push({
        type: "INSTRUCTOR",
        entityId: instructor.id,
        email: instructor.email,
        name: `${instructor.first_name} ${instructor.last_name}`,
        success: false,
        error: errorMessage,
      });
      console.error(
        `   ❌ Failed to create account for instructor ${instructor.id}: ${errorMessage}`
      );
    }
  }

  console.log(
    `\n   Instructors summary: ${instructorsCreated} created, ${instructorsSkipped} skipped (already exist)\n`
  );

  // ============================================
  // FINAL SUMMARY
  // ============================================
  console.log("==========================================");
  console.log("📊 FINAL SUMMARY");
  console.log("==========================================");
  console.log(`Students:    ${studentsCreated} created, ${studentsSkipped} skipped`);
  console.log(`Instructors: ${instructorsCreated} created, ${instructorsSkipped} skipped`);
  console.log(`Total:       ${studentsCreated + instructorsCreated} accounts created`);
  console.log("==========================================");

  // Count failed
  const failed = results.filter(r => !r.success);
  if (failed.length > 0) {
    console.log(`\n⚠️  ${failed.length} account(s) failed to create:`);
    failed.forEach(f => {
      console.log(`   - ${f.type}: ${f.name} (${f.email}) - ${f.error}`);
    });
  }

  console.log("\n💡 Note: Initial password for all new accounts is the user's email address.");
  console.log("   Users should change their password on first login.\n");

  return results;
}

// Execute the script
seedStudentAndInstructorAccounts()
  .then(() => {
    console.log("✅ Script completed successfully");
    process.exit(0);
  })
  .catch(error => {
    console.error("❌ Script failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
