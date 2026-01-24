/**
 * Driving School Products & Categories Seed Script
 *
 * Seeds sample product categories and products for a driving school business.
 * This creates realistic driving school services and materials.
 *
 * Run with: pnpm tsx scripts/seed-driving-school-products.ts
 */

import { PrismaClient, ProductType, RecurrenceFrequency } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Product Categories for a Driving School
 */
const CATEGORIES = [
  {
    name: "Fahrstunden",
    description: "Praktische Fahrstunden für alle Führerscheinklassen",
  },
  {
    name: "Theorieunterricht",
    description: "Theoretischer Unterricht und Kursmaterialien",
  },
  {
    name: "Prüfungsgebühren",
    description: "Gebühren für theoretische und praktische Prüfungen",
  },
  {
    name: "Lernmaterialien",
    description: "Lehrbücher, Apps und Übungsmaterialien",
  },
  {
    name: "Sonderfahrten",
    description: "Pflicht-Sonderfahrten (Autobahn, Nacht, Überland)",
  },
];

/**
 * Products for a Driving School
 */
const PRODUCTS = [
  // Fahrstunden (Driving Lessons)
  {
    name: "Fahrstunde Klasse B (45 Min)",
    description: "Reguläre Fahrstunde für PKW-Führerschein, 45 Minuten",
    unit_price: 55.0,
    tax_rate: 0.19,
    sku: "FS-B-45",
    unit: "Stunde",
    category_name: "Fahrstunden",
    product_type: "SERVICE" as ProductType,
  },
  {
    name: "Fahrstunde Klasse A (45 Min)",
    description: "Reguläre Fahrstunde für Motorrad-Führerschein, 45 Minuten",
    unit_price: 60.0,
    tax_rate: 0.19,
    sku: "FS-A-45",
    unit: "Stunde",
    category_name: "Fahrstunden",
    product_type: "SERVICE" as ProductType,
  },
  // Sonderfahrten (Special Driving Lessons)
  {
    name: "Autobahnfahrt (45 Min)",
    description: "Pflicht-Sonderfahrt auf der Autobahn",
    unit_price: 65.0,
    tax_rate: 0.19,
    sku: "SF-AB-45",
    unit: "Stunde",
    category_name: "Sonderfahrten",
    product_type: "SERVICE" as ProductType,
  },
  {
    name: "Überlandfahrt (45 Min)",
    description: "Pflicht-Sonderfahrt auf Landstraßen",
    unit_price: 65.0,
    tax_rate: 0.19,
    sku: "SF-UL-45",
    unit: "Stunde",
    category_name: "Sonderfahrten",
    product_type: "SERVICE" as ProductType,
  },
  {
    name: "Nachtfahrt (45 Min)",
    description: "Pflicht-Sonderfahrt bei Dämmerung oder Dunkelheit",
    unit_price: 65.0,
    tax_rate: 0.19,
    sku: "SF-NF-45",
    unit: "Stunde",
    category_name: "Sonderfahrten",
    product_type: "SERVICE" as ProductType,
  },
  // Theorieunterricht (Theory Lessons)
  {
    name: "Grundbetrag Klasse B",
    description: "Einmaliger Grundbetrag für Anmeldung und Theorieunterricht Klasse B",
    unit_price: 350.0,
    tax_rate: 0.19,
    sku: "GB-B",
    unit: "pauschal",
    category_name: "Theorieunterricht",
    product_type: "SERVICE" as ProductType,
  },
  {
    name: "Theorie-Intensivkurs",
    description: "Kompakter Theoriekurs an einem Wochenende",
    unit_price: 180.0,
    tax_rate: 0.19,
    sku: "TH-INT",
    unit: "Kurs",
    category_name: "Theorieunterricht",
    product_type: "SERVICE" as ProductType,
  },
  // Prüfungsgebühren (Exam Fees)
  {
    name: "Vorstellung zur Theorieprüfung",
    description: "Gebühr für die Anmeldung zur theoretischen Prüfung beim TÜV",
    unit_price: 80.0,
    tax_rate: 0.19,
    sku: "PRF-TH",
    unit: "pauschal",
    category_name: "Prüfungsgebühren",
    product_type: "SERVICE" as ProductType,
  },
  {
    name: "Vorstellung zur praktischen Prüfung",
    description: "Gebühr für die Anmeldung zur praktischen Prüfung beim TÜV",
    unit_price: 180.0,
    tax_rate: 0.19,
    sku: "PRF-PR",
    unit: "pauschal",
    category_name: "Prüfungsgebühren",
    product_type: "SERVICE" as ProductType,
  },
  // Lernmaterialien (Learning Materials)
  {
    name: "Lehrbuch Klasse B",
    description: "Offizielles Lehrbuch für die Führerscheinausbildung Klasse B",
    unit_price: 35.0,
    tax_rate: 0.07, // Reduced tax rate for books
    sku: "LB-B",
    unit: "Stück",
    category_name: "Lernmaterialien",
    product_type: "PHYSICAL" as ProductType,
  },
];

async function getOrCreateBusiness() {
  // Try to find an existing business
  let business = await prisma.business.findFirst({
    where: { deleted_at: null },
    orderBy: { created_at: "asc" },
  });

  if (!business) {
    // Create a test business if none exists
    console.log("Creating test business...");
    business = await prisma.business.create({
      data: {
        name: "Muster Fahrschule GmbH",
        email: "info@muster-fahrschule.de",
        phone: "+49 123 456789",
        address_line1: "Musterstraße 123",
        city: "Berlin",
        postal_code: "10115",
        country: "DE",
        tax_id: "DE123456789",
        currency: "EUR",
      },
    });
    console.log(`Created business: ${business.name} (${business.id})`);
  } else {
    console.log(`Using existing business: ${business.name} (${business.id})`);
  }

  return business;
}

async function seedCategories(businessId: string) {
  console.log("\nSeeding categories...");

  const categoryMap = new Map<string, string>();
  let created = 0;
  let skipped = 0;

  for (const cat of CATEGORIES) {
    // Check if category already exists
    const existing = await prisma.productCategory.findFirst({
      where: {
        name: cat.name,
        business_id: businessId,
        deleted_at: null,
      },
    });

    if (existing) {
      console.log(`  Skipping existing category: ${cat.name}`);
      categoryMap.set(cat.name, existing.id);
      skipped++;
    } else {
      const category = await prisma.productCategory.create({
        data: {
          business_id: businessId,
          name: cat.name,
          description: cat.description,
        },
      });
      console.log(`  Created category: ${cat.name}`);
      categoryMap.set(cat.name, category.id);
      created++;
    }
  }

  console.log(`Categories: ${created} created, ${skipped} skipped (already exist)`);
  return categoryMap;
}

async function seedProducts(businessId: string, categoryMap: Map<string, string>) {
  console.log("\nSeeding products...");

  let created = 0;
  let skipped = 0;

  for (const prod of PRODUCTS) {
    // Check if product already exists by SKU
    const existing = await prisma.product.findFirst({
      where: {
        sku: prod.sku,
        business_id: businessId,
        deleted_at: null,
      },
    });

    if (existing) {
      console.log(`  Skipping existing product: ${prod.name} (SKU: ${prod.sku})`);
      skipped++;
      continue;
    }

    const categoryId = categoryMap.get(prod.category_name);
    if (!categoryId) {
      console.log(`  Warning: Category not found for product: ${prod.name}`);
      continue;
    }

    await prisma.product.create({
      data: {
        business_id: businessId,
        name: prod.name,
        description: prod.description,
        unit_price: prod.unit_price,
        currency: "EUR",
        tax_rate: prod.tax_rate,
        sku: prod.sku,
        unit: prod.unit,
        category_id: categoryId,
        product_type: prod.product_type,
      },
    });
    console.log(`  Created product: ${prod.name} (€${prod.unit_price})`);
    created++;
  }

  console.log(`Products: ${created} created, ${skipped} skipped (already exist)`);
}

async function main() {
  console.log("=".repeat(60));
  console.log("Driving School Products & Categories Seed Script");
  console.log("=".repeat(60));

  try {
    const business = await getOrCreateBusiness();
    const categoryMap = await seedCategories(business.id);
    await seedProducts(business.id, categoryMap);

    console.log("\n" + "=".repeat(60));
    console.log("Seed completed successfully!");
    console.log("=".repeat(60));
  } catch (error) {
    console.error("Error during seeding:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main();
