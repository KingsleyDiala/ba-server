import { PrismaClient } from "@prisma/client";
import { seedTaxAndPricing } from "./tax-and-pricing.js";
import { seedRolesAndPermissions } from "./roles-and-permissions.js";
import { seedLicenseClasses } from "./classes.js";

import { seedPaymentMethods } from "./payment-methods.js";
import { seedDocumentLayoutConfig } from "./document-layout-config.js";
import { seedTrainingHoursData } from "./training-hours.js";
import { seedDefaultPriceList } from "./default-price-list.js";
import { seedDataRetentionConfigs } from "./data-retention.js";
import { seedDocumentTemplates } from "./document-templates.js";
import { seedClassInclusions } from "./class-inclusions.js";
import { seedAdkCurriculum } from "./adk-curriculum.js";
import { seedWebsiteContent } from "../../prisma/seeds/website-content-seed.js";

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

    console.log("\n5. Seeding document layout configuration...");
    await seedDocumentLayoutConfig();

    console.log("\n6. Seeding training hours (regulatory requirements)...");
    await seedTrainingHoursData();

    console.log("\n7. Seeding default price list...");
    await seedDefaultPriceList();

    console.log("\n8. Seeding data retention configurations...");
    await seedDataRetentionConfigs();

    console.log("\n9. Seeding document templates...");
    await seedDocumentTemplates();

    console.log("\n10. Seeding class inclusions (§6 FeV)...");
    await seedClassInclusions();

    console.log("\n11. Seeding ADK curriculum topics (§5 FahrschAusbO)...");
    await seedAdkCurriculum();

    console.log("\n12. Seeding website CMS content...");
    await seedWebsiteContent();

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
      prisma.trainingHours.count(),
      prisma.priceList.count({ where: { deleted_at: null } }),
      prisma.priceListItem.count({ where: { deleted_at: null } }),
      prisma.documentTemplate.count({ where: { deleted_at: null } }),
      prisma.classInclusion.count(),
      prisma.adkCurriculumTopic.count({ where: { deleted_at: null } }),
      prisma.websiteContentBlock.count({ where: { deleted_at: null } }),
      prisma.websiteFaq.count({ where: { deleted_at: null } }),
      prisma.websiteTestimonial.count({ where: { deleted_at: null } }),
      prisma.websiteLegalPage.count({ where: { deleted_at: null } }),
      prisma.websiteSettings.count(),
    ]);

    const [
      taxRates,
      priceListEntryTypes,
      roles,
      permissions,
      licenseClasses,
      trainingHours,
      priceLists,
      priceListItems,
      documentTemplates,
      classInclusions,
      adkTopics,
      contentBlocks,
      faqs,
      testimonials,
      legalPages,
      websiteSettings,
    ] = counts;

    console.log(`Tax Rates: ${taxRates}`);
    console.log(`Price List Entry Types: ${priceListEntryTypes}`);
    console.log(`Roles: ${roles}`);
    console.log(`Permissions: ${permissions}`);
    console.log(`License Classes: ${licenseClasses}`);
    console.log(`Training Hours Configs: ${trainingHours}`);
    console.log(`Price Lists: ${priceLists}`);
    console.log(`Price List Items: ${priceListItems}`);
    console.log(`Document Templates: ${documentTemplates}`);
    console.log(`Class Inclusions (§6 FeV): ${classInclusions}`);
    console.log(`ADK Curriculum Topics (§5 FahrschAusbO): ${adkTopics}`);
    console.log(`Website Content Blocks: ${contentBlocks}`);
    console.log(`Website FAQs: ${faqs}`);
    console.log(`Website Testimonials: ${testimonials}`);
    console.log(`Website Legal Pages: ${legalPages}`);
    console.log(`Website Settings: ${websiteSettings}`);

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
