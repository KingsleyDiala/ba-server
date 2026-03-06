/**
 * Migration Script: Standardize Permissions to Granular CRUD Pattern
 *
 * This script migrates the permission system from inconsistent patterns
 * (WRITE_X, VIEW_X, MANAGE_X) to a consistent Granular CRUD pattern
 * (CREATE_X, READ_X, UPDATE_X, DELETE_X).
 *
 * What it does:
 * 1. Creates new granular permissions if they don't exist
 * 2. Migrates role assignments from old permissions to new permissions
 * 3. Keeps deprecated permissions for backward compatibility
 *
 * Usage:
 *   pnpm exec tsx scripts/migrate-permissions-to-granular-crud.ts
 */

import prisma from "../src/prismaClient.js";

// Permission mappings: old → new
const PERMISSION_MAPPINGS = {
  // WRITE_X → CREATE_X + UPDATE_X
  WRITE_USERS: ["CREATE_USERS", "UPDATE_USERS"],
  WRITE_STUDENTS: ["CREATE_STUDENTS", "UPDATE_STUDENTS"],
  WRITE_INSTRUCTORS: ["CREATE_INSTRUCTORS", "UPDATE_INSTRUCTORS"],

  // MANAGE_X → CREATE_X + UPDATE_X + DELETE_X
  MANAGE_VEHICLES: ["CREATE_VEHICLES", "UPDATE_VEHICLES", "DELETE_VEHICLES"],

  // VIEW_X → READ_X (renamed)
  VIEW_AUDIT_LOGS: ["READ_AUDIT_LOGS"],
  VIEW_FINANCIAL_REPORTS: ["READ_FINANCIAL_REPORTS"],
  VIEW_FAHRSCHULE: ["READ_FAHRSCHULE"],
} as const;

// New permissions to create
const NEW_PERMISSIONS = [
  // User Management
  { name: "CREATE_USERS", description: "Benutzer erstellen", category: "user_management" },
  { name: "UPDATE_USERS", description: "Benutzerdaten aktualisieren", category: "user_management" },

  // Student Management
  { name: "CREATE_STUDENTS", description: "Fahrschüler erstellen", category: "student_management" },
  {
    name: "UPDATE_STUDENTS",
    description: "Fahrschülerdaten aktualisieren",
    category: "student_management",
  },

  // Instructor Management
  {
    name: "CREATE_INSTRUCTORS",
    description: "Fahrlehrer erstellen",
    category: "instructor_management",
  },
  {
    name: "UPDATE_INSTRUCTORS",
    description: "Fahrlehrerdaten aktualisieren",
    category: "instructor_management",
  },

  // Vehicles
  { name: "CREATE_VEHICLES", description: "Fahrzeuge erstellen", category: "vehicle_management" },
  {
    name: "UPDATE_VEHICLES",
    description: "Fahrzeugdaten aktualisieren",
    category: "vehicle_management",
  },
  { name: "DELETE_VEHICLES", description: "Fahrzeuge löschen", category: "vehicle_management" },

  // Documents
  {
    name: "UPDATE_DOCUMENTS",
    description: "Dokumente aktualisieren",
    category: "document_management",
  },
  { name: "DELETE_DOCUMENTS", description: "Dokumente löschen", category: "document_management" },

  // Student Documents
  {
    name: "DELETE_STUDENT_DOCUMENT",
    description: "Schülerdokumente löschen",
    category: "student_documents",
  },

  // Invoices
  { name: "UPDATE_INVOICES", description: "Rechnungen aktualisieren", category: "invoices" },
  { name: "DELETE_INVOICES", description: "Rechnungen löschen", category: "invoices" },

  // Financial Reports (renamed from VIEW_)
  {
    name: "READ_FINANCIAL_REPORTS",
    description: "Finanzberichte anzeigen",
    category: "financial_reports",
  },

  // Reports
  { name: "UPDATE_REPORTS", description: "Berichte aktualisieren", category: "reports" },
  { name: "DELETE_REPORTS", description: "Berichte löschen", category: "reports" },

  // Fahrschule (renamed from VIEW_)
  {
    name: "READ_FAHRSCHULE",
    description: "Fahrschuldaten anzeigen",
    category: "system_administration",
  },
];

async function createNewPermissions() {
  console.log("\n📝 Creating new permissions...\n");

  let created = 0;
  let skipped = 0;

  for (const perm of NEW_PERMISSIONS) {
    const existing = await prisma.permission.findFirst({
      where: { name: perm.name, deleted_at: null },
    });

    if (!existing) {
      await prisma.permission.create({
        data: {
          name: perm.name,
          description: perm.description,
          category: perm.category,
        },
      });
      console.log(`  ✅ Created: ${perm.name}`);
      created++;
    } else {
      console.log(`  ⏭️  Skipped (exists): ${perm.name}`);
      skipped++;
    }
  }

  console.log(`\n  Created: ${created}, Skipped: ${skipped}`);
}

async function migrateRolePermissions() {
  console.log("\n🔄 Migrating role permissions...\n");

  let migrated = 0;
  let skipped = 0;

  for (const [oldPermName, newPermNames] of Object.entries(PERMISSION_MAPPINGS)) {
    // Find the old permission
    const oldPermission = await prisma.permission.findFirst({
      where: { name: oldPermName, deleted_at: null },
    });

    if (!oldPermission) {
      console.log(`  ⚠️  Old permission not found: ${oldPermName}`);
      continue;
    }

    // Find all roles that have the old permission
    const rolePermissions = await prisma.rolePermission.findMany({
      where: { permission_id: oldPermission.id, deleted_at: null },
      include: { role: true },
    });

    for (const rp of rolePermissions) {
      const roleName = rp.role?.name || "Unknown";

      for (const newPermName of newPermNames) {
        // Find the new permission
        const newPermission = await prisma.permission.findFirst({
          where: { name: newPermName, deleted_at: null },
        });

        if (!newPermission) {
          console.log(`  ⚠️  New permission not found: ${newPermName}`);
          continue;
        }

        // Check if role already has the new permission
        const existingAssignment = await prisma.rolePermission.findFirst({
          where: {
            role_id: rp.role_id,
            permission_id: newPermission.id,
            deleted_at: null,
          },
        });

        if (!existingAssignment) {
          await prisma.rolePermission.create({
            data: {
              role_id: rp.role_id,
              permission_id: newPermission.id,
            },
          });
          console.log(`  ✅ ${roleName}: ${oldPermName} → ${newPermName}`);
          migrated++;
        } else {
          console.log(`  ⏭️  ${roleName}: ${newPermName} (already assigned)`);
          skipped++;
        }
      }
    }
  }

  console.log(`\n  Migrated: ${migrated}, Skipped: ${skipped}`);
}

async function updatePermissionCategories() {
  console.log("\n📂 Updating permission categories...\n");

  const categoryUpdates = [
    { name: "CREATE_DOCUMENT_TEMPLATE", category: "document_templates" },
    { name: "READ_DOCUMENT_TEMPLATE", category: "document_templates" },
    { name: "UPDATE_DOCUMENT_TEMPLATE", category: "document_templates" },
    { name: "DELETE_DOCUMENT_TEMPLATE", category: "document_templates" },
    { name: "MANAGE_TEMPLATES", category: "document_templates" },
    { name: "MANAGE_DOCUMENT_TEMPLATE", category: "document_templates" },
    { name: "CREATE_STUDENT_DOCUMENT", category: "student_documents" },
    { name: "READ_STUDENT_DOCUMENT", category: "student_documents" },
    { name: "UPDATE_STUDENT_DOCUMENT", category: "student_documents" },
    { name: "CREATE_INVOICES", category: "invoices" },
    { name: "READ_INVOICES", category: "invoices" },
    { name: "MANAGE_PAYMENTS", category: "invoices" },
    { name: "READ_AUDIT_LOGS", category: "audit_logs" },
    { name: "VIEW_AUDIT_LOGS", category: "audit_logs" },
  ];

  let updated = 0;

  for (const update of categoryUpdates) {
    const result = await prisma.permission.updateMany({
      where: { name: update.name },
      data: { category: update.category },
    });

    if (result.count > 0) {
      console.log(`  ✅ ${update.name} → ${update.category}`);
      updated++;
    }
  }

  console.log(`\n  Updated: ${updated} permissions`);
}

async function displaySummary() {
  console.log("\n📊 Migration Summary\n");

  const totalPermissions = await prisma.permission.count({ where: { deleted_at: null } });
  const totalRoles = await prisma.role.count({ where: { deleted_at: null } });
  const totalAssignments = await prisma.rolePermission.count({ where: { deleted_at: null } });

  console.log(`  Total Permissions: ${totalPermissions}`);
  console.log(`  Total Roles: ${totalRoles}`);
  console.log(`  Total Role-Permission Assignments: ${totalAssignments}`);

  // Show permission counts by category
  console.log("\n  Permissions by Category:");
  const categories = await prisma.permission.groupBy({
    by: ["category"],
    where: { deleted_at: null },
    _count: { id: true },
    orderBy: { category: "asc" },
  });

  for (const cat of categories) {
    console.log(`    ${cat.category || "uncategorized"}: ${cat._count.id}`);
  }
}

async function main() {
  console.log("═══════════════════════════════════════════════════════════════");
  console.log("  Permission Migration: Standardize to Granular CRUD Pattern");
  console.log("═══════════════════════════════════════════════════════════════");

  try {
    // Step 1: Create new permissions
    await createNewPermissions();

    // Step 2: Migrate role permissions
    await migrateRolePermissions();

    // Step 3: Update permission categories
    await updatePermissionCategories();

    // Step 4: Display summary
    await displaySummary();

    console.log("\n✅ Migration completed successfully!\n");
  } catch (error) {
    console.error("\n❌ Migration failed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
