import prisma from "../src/prismaClient.js";

async function updateTaxRate() {
  // Find the 19% tax rate
  const tax19 = await prisma.taxRate.findFirst({
    where: { rate: 19, deleted_at: null },
  });

  if (!tax19) {
    console.log("❌ 19% tax rate not found");
    return;
  }

  console.log("✅ Found 19% tax rate:", tax19.id, "-", tax19.description);

  // Find the default price list
  const priceList = await prisma.priceList.findFirst({
    where: { name: "Standardpreisliste 2025", deleted_at: null },
  });

  if (!priceList) {
    console.log("❌ Default price list not found");
    return;
  }

  console.log("✅ Found price list:", priceList.name);

  // Update all items to use the 19% tax rate
  const result = await prisma.priceListItem.updateMany({
    where: {
      price_list_id: priceList.id,
      deleted_at: null,
    },
    data: { tax_rate_id: tax19.id },
  });

  console.log("✅ Updated", result.count, "price list items to use 19% tax rate");
}

updateTaxRate()
  .then(() => process.exit(0))
  .catch(e => {
    console.error(e);
    process.exit(1);
  });
