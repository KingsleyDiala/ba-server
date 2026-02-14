import prisma from "../src/prismaClient.js";

async function main() {
  // Get current config
  const config = await prisma.documentLayoutConfiguration.findFirst();
  console.log("Current config:", JSON.stringify(config, null, 2));

  if (config) {
    // Update logo position from TOP_CENTER to HEADER_CENTER
    const updated = await prisma.documentLayoutConfiguration.update({
      where: { id: config.id },
      data: {
        logo_position: "HEADER_CENTER",
      },
    });
    console.log("\nUpdated config:", JSON.stringify(updated, null, 2));
  } else {
    console.log("No document layout config found");
  }

  await prisma.$disconnect();
}

main();
