/**
 * One-time script to create accounts for existing users who don't have one.
 *
 * Run with: pnpm exec tsx prisma/scripts/backfill-user-accounts.ts
 */

import { PrismaClient, EntityType } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🔍 Finding users without accounts...\n");

  // Find all users with email but no associated account
  const usersWithoutAccounts = await prisma.user.findMany({
    where: {
      deleted_at: null,
      email: { not: null },
      accounts: {
        none: {
          deleted_at: null,
        },
      },
    },
    select: {
      id: true,
      email: true,
      first_name: true,
      last_name: true,
    },
  });

  if (usersWithoutAccounts.length === 0) {
    console.log("✅ All users already have accounts. Nothing to do.\n");
    return;
  }

  console.log(`Found ${usersWithoutAccounts.length} user(s) without accounts:\n`);

  for (const user of usersWithoutAccounts) {
    console.log(`  - ${user.first_name} ${user.last_name} (${user.email})`);
  }

  console.log("\n📝 Creating accounts (password = email address)...\n");

  let successCount = 0;
  let errorCount = 0;

  for (const user of usersWithoutAccounts) {
    try {
      // Check if an account already exists for this entity (edge case)
      const existingAccount = await prisma.account.findFirst({
        where: {
          entity_type: EntityType.USER,
          entity_id: user.id,
          deleted_at: null,
        },
      });

      if (existingAccount) {
        console.log(`  ⏭️  ${user.email} - Account already exists, skipping`);
        continue;
      }

      // Hash the user's email as their temporary password
      const hashedPassword = await bcrypt.hash(user.email!, 10);

      // Create the account
      await prisma.account.create({
        data: {
          entity_type: EntityType.USER,
          entity_id: user.id,
          email: user.email!,
          password: hashedPassword,
        },
      });

      console.log(`  ✅ ${user.email} - Account created`);
      successCount++;
    } catch (error) {
      console.error(`  ❌ ${user.email} - Failed:`, error instanceof Error ? error.message : error);
      errorCount++;
    }
  }

  console.log("\n" + "=".repeat(50));
  console.log(`📊 Summary:`);
  console.log(`   Created: ${successCount}`);
  console.log(`   Errors:  ${errorCount}`);
  console.log(`   Total:   ${usersWithoutAccounts.length}`);
  console.log("=".repeat(50));

  if (successCount > 0) {
    console.log(`\n⚠️  Note: All new accounts have their email address as the temporary password.`);
    console.log("   Users should reset their passwords on first login.\n");
  }
}

main()
  .catch((e) => {
    console.error("Script failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
