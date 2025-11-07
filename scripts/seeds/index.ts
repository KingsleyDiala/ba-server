import { PrismaClient } from "@prisma/client";
import { seedTaxAndPricing } from "./tax-and-pricing.js";
import { seedRolesAndPermissions } from "./roles-and-permissions.js";
import { seedLicenseClasses } from "./classes.js";
import { seedBranchesAndVehicles } from "./branches-and-vehicles.js";
import { seedPaymentMethods } from "./payment-methods.js";
import { seedDocumentLayoutConfig } from "./document-layout-config.js";

// Initialize Prisma Client
const prisma = new PrismaClient();

/**
 * Main seed orchestrator function
 * Runs all seed modules in the correct order
 */
export async function runAllSeeds() {
  try {
    console.log("Starting database seeding...");
    console.log("==========================================");

    // Run seeds in dependency order
    console.log("\n1. Seeding tax and pricing data...");
    await seedTaxAndPricing();

    console.log("\n2. Seeding roles and permissions...");
    await seedRolesAndPermissions();

    console.log("\n3. Seeding license classes...");
    await seedLicenseClasses();

    console.log("\n4. Seeding payment methods...");
    await seedPaymentMethods();

    console.log("\n5. Seeding branches and vehicles...");
    await seedBranchesAndVehicles();

    console.log("\n6. Seeding document layout configuration...");
    await seedDocumentLayoutConfig();

    console.log("\n==========================================");
    console.log("All seeds completed successfully!");
    console.log("==========================================");

    // Print summary statistics
    await printSummary();
  } catch (error) {
    console.error("Seeding failed:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * Print summary of seeded data
 */
async function printSummary() {
  try {
    console.log("\nSeeding Summary:");
    console.log("-------------------");

    // Count various entities
    const counts = await Promise.all([
      prisma.taxRate.count(),
      prisma.priceListEntryType.count(),
      prisma.role.count(),
      prisma.permission.count(),
      prisma.class.count({ where: { is_active: true } }),
      prisma.branch.count({ where: { is_active: true } }),
      prisma.vehicle.count(),
    ]);

    const [
      taxRates,
      priceListEntryTypes,
      roles,
      permissions,
      licenseClasses,
      activeBranches,
      vehicles,
    ] = counts;

    console.log(`Tax Rates: ${taxRates}`);
    console.log(`Price List Entry Types: ${priceListEntryTypes}`);
    console.log(`Roles: ${roles}`);
    console.log(`Permissions: ${permissions}`);
    console.log(`License Classes: ${licenseClasses}`);
    console.log(`Active Branches: ${activeBranches}`);
    console.log(`Vehicles: ${vehicles}`);

    console.log("-------------------");
  } catch (error) {
    console.error("Could not generate summary:", error);
  }
}

// Execute the seeds when this file is run directly
runAllSeeds()
  .then(() => {
    console.log("Seeding process completed");
    process.exit(0);
  })
  .catch(error => {
    console.error("Seeding process failed:", error);
    process.exit(1);
  });
