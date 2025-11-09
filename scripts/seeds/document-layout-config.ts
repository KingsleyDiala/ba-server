import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Seeds the default global document layout configuration
 */
export async function seedDocumentLayoutConfig() {
  try {
    console.log("🌱 Seeding document layout configuration...");

    // Check if configuration already exists
    const existingConfig = await prisma.documentLayoutConfiguration.findFirst({
      where: { deleted_at: null },
    });

    if (existingConfig) {
      console.log("⏭️  Document layout configuration already exists");
      return;
    }

    // Create default configuration
    const defaultConfig = await prisma.documentLayoutConfiguration.create({
      data: {
        logo_position: "TOP_LEFT",
        page_margins: {
          top: 72, // 1 inch
          right: 72, // 1 inch
          bottom: 72, // 1 inch
          left: 72, // 1 inch
        },
      },
    });

    console.log("✅ Default document layout configuration created:", defaultConfig.id);
  } catch (error) {
    console.error("❌ Error seeding document layout configuration:", error);
    throw error;
  }
}

// Run directly if this file is executed
if (import.meta.url.endsWith(process.argv[1])) {
  seedDocumentLayoutConfig()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
}
