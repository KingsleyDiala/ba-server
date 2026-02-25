/**
 * Fix Missing Instructor Accounts & Roles
 *
 * Two-phase fix:
 * Phase 1: Finds instructors without linked Account records and creates them
 * Phase 2: Finds instructor accounts without the INSTRUCTOR role and assigns it
 *
 * Each fixed instructor will get:
 * - Account with password: null (passwordless onboarding)
 * - 48-hour email verification token
 * - INSTRUCTOR role assigned
 * - Optionally: onboarding emails (welcome + verification + Datenschutz)
 *
 * Usage:
 *   # Dry run (default) — shows what would be fixed, no changes made
 *   REMOTE_DATABASE_URL="..." npx tsx scripts/fix-missing-instructor-accounts.ts
 *
 *   # Apply fixes
 *   REMOTE_DATABASE_URL="..." npx tsx scripts/fix-missing-instructor-accounts.ts --apply
 *
 *   # Apply fixes and send onboarding emails
 *   REMOTE_DATABASE_URL="..." npx tsx scripts/fix-missing-instructor-accounts.ts --apply --send-emails
 */

import { PrismaClient, EntityType } from "@prisma/client";
import crypto from "crypto";

const prisma = new PrismaClient();

const args = process.argv.slice(2);
const applyFixes = args.includes("--apply");
const sendEmails = args.includes("--send-emails");

interface FixResult {
  instructorId: string;
  name: string;
  email: string;
  status: "created" | "skipped_has_account" | "skipped_email_conflict" | "failed";
  error?: string;
}

interface RoleFixResult {
  accountId: string;
  email: string;
  status: "assigned" | "already_has_role" | "failed";
  error?: string;
}

async function fixMissingInstructorAccounts(): Promise<FixResult[]> {
  const results: FixResult[] = [];

  // Get the INSTRUCTOR role for account creation
  const instructorRole = await prisma.role.findFirst({
    where: { name: "INSTRUCTOR", deleted_at: null },
  });

  if (!instructorRole) {
    console.log(
      "   ⚠️  INSTRUCTOR role not found in database — accounts will be created without role"
    );
  }

  // 1. Find all active instructors
  const instructors = await prisma.drivingInstructor.findMany({
    where: { deleted_at: null },
    select: {
      id: true,
      email: true,
      first_name: true,
      last_name: true,
      status: true,
    },
    orderBy: { created_at: "asc" },
  });

  console.log(`\n   Found ${instructors.length} active instructors\n`);

  // 2. Find all existing instructor accounts
  const existingAccounts = await prisma.account.findMany({
    where: {
      entity_type: EntityType.INSTRUCTOR,
      deleted_at: null,
    },
    select: {
      entity_id: true,
      email: true,
    },
  });

  const accountByEntityId = new Map(
    existingAccounts.map(acc => [acc.entity_id, acc.email])
  );

  // 3. Find all existing account emails (to detect conflicts)
  const allAccountEmails = await prisma.account.findMany({
    where: { deleted_at: null },
    select: { email: true },
  });
  const existingEmails = new Set(allAccountEmails.map(acc => acc.email));

  // 4. Identify instructors missing accounts
  const missingAccounts = instructors.filter(
    inst => !accountByEntityId.has(inst.id)
  );

  if (missingAccounts.length === 0) {
    console.log("   All instructors already have linked accounts.\n");
    return results;
  }

  console.log(
    `   ${missingAccounts.length} instructor(s) missing accounts:\n`
  );

  for (const instructor of missingAccounts) {
    const name = `${instructor.first_name} ${instructor.last_name}`;

    // Check for email conflicts
    if (existingEmails.has(instructor.email)) {
      console.log(
        `   ⚠️  SKIP: ${name} (${instructor.email}) — email already used by another account`
      );
      results.push({
        instructorId: instructor.id,
        name,
        email: instructor.email,
        status: "skipped_email_conflict",
      });
      continue;
    }

    if (!applyFixes) {
      console.log(
        `   🔍 WOULD FIX: ${name} (${instructor.email}) [ID: ${instructor.id}]`
      );
      results.push({
        instructorId: instructor.id,
        name,
        email: instructor.email,
        status: "created",
      });
      continue;
    }

    // Apply the fix
    try {
      const verificationToken = crypto.randomBytes(32).toString("hex");
      const verificationExpiry = new Date(
        Date.now() + 48 * 60 * 60 * 1000
      ); // 48 hours

      const account = await prisma.account.create({
        data: {
          email: instructor.email,
          password: null,
          entity_type: EntityType.INSTRUCTOR,
          entity_id: instructor.id,
          provider: "local",
          is_active: true,
          email_verified: false,
          email_verification_token: verificationToken,
          email_verification_expires: verificationExpiry,
        },
      });

      // Assign INSTRUCTOR role
      if (instructorRole) {
        await prisma.accountRole.create({
          data: {
            account_id: account.id,
            role_id: instructorRole.id,
          },
        });
      }

      // Track the email so subsequent iterations detect conflicts
      existingEmails.add(instructor.email);

      console.log(
        `   ✅ CREATED: ${name} (${instructor.email}) [ID: ${instructor.id}]`
      );

      // Send onboarding emails if requested
      if (sendEmails) {
        try {
          const { sendInstructorOnboardingEmails } = await import(
            "../src/services/db/fahrschule/studentEmailService.js"
          );
          await sendInstructorOnboardingEmails({
            email: instructor.email,
            firstName: instructor.first_name,
            verificationToken,
            language: "de",
          });
          console.log(
            `      📧 Onboarding emails sent to ${instructor.email}`
          );
        } catch (emailError) {
          console.error(
            `      ⚠️  Failed to send emails to ${instructor.email}:`,
            emailError instanceof Error
              ? emailError.message
              : String(emailError)
          );
        }
      }

      results.push({
        instructorId: instructor.id,
        name,
        email: instructor.email,
        status: "created",
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      console.error(
        `   ❌ FAILED: ${name} (${instructor.email}) — ${errorMessage}`
      );
      results.push({
        instructorId: instructor.id,
        name,
        email: instructor.email,
        status: "failed",
        error: errorMessage,
      });
    }
  }

  return results;
}

async function fixMissingInstructorRoles(): Promise<RoleFixResult[]> {
  const results: RoleFixResult[] = [];

  const instructorRole = await prisma.role.findFirst({
    where: { name: "INSTRUCTOR", deleted_at: null },
  });

  if (!instructorRole) {
    console.log("   ⚠️  INSTRUCTOR role not found — cannot fix roles\n");
    return results;
  }

  // Find all instructor accounts
  const instructorAccounts = await prisma.account.findMany({
    where: {
      entity_type: EntityType.INSTRUCTOR,
      deleted_at: null,
    },
    select: {
      id: true,
      email: true,
      account_roles: {
        where: { role_id: instructorRole.id },
        select: { id: true },
      },
    },
  });

  const missingRole = instructorAccounts.filter(
    acc => acc.account_roles.length === 0
  );

  if (missingRole.length === 0) {
    console.log("   All instructor accounts already have the INSTRUCTOR role.\n");
    return results;
  }

  console.log(
    `   ${missingRole.length} account(s) missing INSTRUCTOR role:\n`
  );

  for (const acc of missingRole) {
    if (!applyFixes) {
      console.log(`   🔍 WOULD ASSIGN ROLE: ${acc.email}`);
      results.push({
        accountId: acc.id,
        email: acc.email,
        status: "assigned",
      });
      continue;
    }

    try {
      await prisma.accountRole.create({
        data: {
          account_id: acc.id,
          role_id: instructorRole.id,
        },
      });
      console.log(`   ✅ ROLE ASSIGNED: ${acc.email}`);
      results.push({
        accountId: acc.id,
        email: acc.email,
        status: "assigned",
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      console.error(`   ❌ FAILED: ${acc.email} — ${errorMessage}`);
      results.push({
        accountId: acc.id,
        email: acc.email,
        status: "failed",
        error: errorMessage,
      });
    }
  }

  return results;
}

async function main() {
  console.log("=".repeat(60));
  console.log("  Fix Missing Instructor Accounts & Roles");
  console.log("=".repeat(60));

  if (!applyFixes) {
    console.log("\n   MODE: DRY RUN (use --apply to make changes)");
  } else if (sendEmails) {
    console.log("\n   MODE: APPLY + SEND EMAILS");
  } else {
    console.log("\n   MODE: APPLY (no emails — use --send-emails to send)");
  }

  try {
    // Phase 1: Fix missing accounts
    console.log("\n" + "-".repeat(60));
    console.log("  Phase 1: Missing Accounts");
    console.log("-".repeat(60));
    const accountResults = await fixMissingInstructorAccounts();

    // Phase 2: Fix missing roles
    console.log("-".repeat(60));
    console.log("  Phase 2: Missing INSTRUCTOR Roles");
    console.log("-".repeat(60));
    const roleResults = await fixMissingInstructorRoles();

    // Summary
    const accountsCreated = accountResults.filter(r => r.status === "created").length;
    const accountConflicts = accountResults.filter(
      r => r.status === "skipped_email_conflict"
    ).length;
    const accountsFailed = accountResults.filter(r => r.status === "failed").length;
    const rolesAssigned = roleResults.filter(r => r.status === "assigned").length;
    const rolesFailed = roleResults.filter(r => r.status === "failed").length;

    console.log("\n" + "=".repeat(60));
    console.log("  SUMMARY");
    console.log("=".repeat(60));
    console.log(
      `   ${applyFixes ? "Accounts created" : "Would create"}:     ${accountsCreated}`
    );
    if (accountConflicts > 0) {
      console.log(`   Skipped (email conflict):         ${accountConflicts}`);
    }
    if (accountsFailed > 0) {
      console.log(`   Account creation failed:          ${accountsFailed}`);
    }
    console.log(
      `   ${applyFixes ? "Roles assigned" : "Would assign roles"}: ${rolesAssigned}`
    );
    if (rolesFailed > 0) {
      console.log(`   Role assignment failed:           ${rolesFailed}`);
    }
    console.log("=".repeat(60));

    if (!applyFixes && (accountsCreated > 0 || rolesAssigned > 0)) {
      console.log(
        "\n   Run with --apply to fix the issues."
      );
      console.log(
        "   Run with --apply --send-emails to also send onboarding emails.\n"
      );
    }
  } catch (error) {
    console.error("\n❌ Script failed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
