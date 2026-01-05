import prisma from "../../src/prismaClient.js";

/**
 * Seed roles for driving school management system
 */
async function seedRoles() {
  console.log("🌱 Seeding roles...");

  // System roles (protected - cannot be edited or deleted)
  const systemRoles = [
    {
      name: "SUPER_ADMIN",
      description: "Super-Administrator mit vollständigem Zugriff auf alle Funktionen",
      is_system: true,
    },
    {
      name: "ADMIN",
      description: "Administrator mit Verwaltungszugriff für die Fahrschule",
      is_system: true,
    },
    {
      name: "INSTRUCTOR",
      description: "Fahrlehrer mit Zugriff auf Unterricht und Schülerverwaltung",
      is_system: true,
    },
    {
      name: "STUDENT",
      description: "Fahrschüler mit eingeschränktem Zugriff auf eigene Daten",
      is_system: true,
    },
  ];

  // Pre-configured custom roles (editable by admins)
  const customRoles = [
    {
      name: "OWNER",
      description: "Fahrschulinhaber mit erweiterten Verwaltungsrechten",
      is_system: false,
    },
    {
      name: "MANAGER",
      description: "Filialleiter mit eingeschränktem Admin-Zugriff",
      is_system: false,
    },
  ];

  const roles = [...systemRoles, ...customRoles];

  for (const roleData of roles) {
    const existingRole = await prisma.role.findFirst({
      where: { name: roleData.name },
    });

    if (!existingRole) {
      await prisma.role.create({
        data: {
          name: roleData.name,
          description: roleData.description,
          is_system: roleData.is_system,
        },
      });
      console.log(`✅ Created role: ${roleData.name}`);
    } else {
      // Update existing role to set is_system flag
      await prisma.role.update({
        where: { id: existingRole.id },
        data: { is_system: roleData.is_system },
      });
      console.log(`🔄 Updated role: ${roleData.name} (is_system: ${roleData.is_system})`);
    }
  }
}

/**
 * Seed permissions for the system
 */
async function seedPermissions() {
  console.log("🌱 Seeding permissions...");

  const permissions = [
    // User Management
    { name: "READ_USERS", description: "Benutzerdaten lesen", category: "user_management" },
    { name: "WRITE_USERS", description: "Benutzerdaten erstellen/aktualisieren", category: "user_management" },
    { name: "DELETE_USERS", description: "Benutzerdaten löschen", category: "user_management" },
    { name: "MANAGE_ROLES", description: "Benutzerrollen verwalten", category: "user_management" },

    // Student Management
    { name: "READ_STUDENTS", description: "Fahrschülerdaten lesen", category: "student_management" },
    { name: "WRITE_STUDENTS", description: "Fahrschülerdaten bearbeiten", category: "student_management" },
    { name: "DELETE_STUDENTS", description: "Fahrschülerdaten löschen", category: "student_management" },

    // Instructor Management
    { name: "READ_INSTRUCTORS", description: "Fahrlehrerdaten lesen", category: "instructor_management" },
    { name: "WRITE_INSTRUCTORS", description: "Fahrlehrerdaten bearbeiten", category: "instructor_management" },
    { name: "DELETE_INSTRUCTORS", description: "Fahrlehrerdaten löschen", category: "instructor_management" },

    // Lesson Management
    { name: "TEACH_LESSONS", description: "Fahrstunden durchführen", category: "lesson_management" },
    { name: "BOOK_LESSONS", description: "Fahrstunden buchen", category: "lesson_management" },
    { name: "CANCEL_LESSONS", description: "Fahrstunden stornieren", category: "lesson_management" },
    { name: "MANAGE_SCHEDULE", description: "Stundenplan verwalten", category: "lesson_management" },

    // Document Management
    { name: "READ_DOCUMENTS", description: "Dokumente einsehen", category: "document_management" },
    { name: "CREATE_DOCUMENTS", description: "Dokumente erstellen", category: "document_management" },
    { name: "SIGN_DOCUMENTS", description: "Dokumente unterschreiben", category: "document_management" },
    { name: "MANAGE_TEMPLATES", description: "Dokumentvorlagen verwalten", category: "document_management" },

    // Document Template Management (Specific permissions)
    { name: "CREATE_DOCUMENT_TEMPLATE", description: "Dokumentvorlagen erstellen", category: "document_management" },
    { name: "READ_DOCUMENT_TEMPLATE", description: "Dokumentvorlagen lesen", category: "document_management" },
    { name: "UPDATE_DOCUMENT_TEMPLATE", description: "Dokumentvorlagen bearbeiten", category: "document_management" },
    { name: "DELETE_DOCUMENT_TEMPLATE", description: "Dokumentvorlagen löschen", category: "document_management" },
    {
      name: "MANAGE_DOCUMENT_TEMPLATE",
      description: "Dokumentvorlagen und Layout-Konfigurationen verwalten",
      category: "document_management",
    },

    // Student Document Management (Specific permissions)
    { name: "CREATE_STUDENT_DOCUMENT", description: "Schülerdokumente erstellen", category: "document_management" },
    { name: "READ_STUDENT_DOCUMENT", description: "Schülerdokumente lesen", category: "document_management" },
    { name: "UPDATE_STUDENT_DOCUMENT", description: "Schülerdokumente bearbeiten", category: "document_management" },

    // Financial Management
    { name: "READ_INVOICES", description: "Rechnungen einsehen", category: "financial_management" },
    { name: "CREATE_INVOICES", description: "Rechnungen erstellen", category: "financial_management" },
    { name: "MANAGE_PAYMENTS", description: "Zahlungen verwalten", category: "financial_management" },
    { name: "VIEW_FINANCIAL_REPORTS", description: "Finanzberichte anzeigen", category: "financial_management" },

    // Exam Management
    { name: "SCHEDULE_EXAMS", description: "Prüfungen anmelden", category: "exam_management" },
    { name: "MANAGE_EXAM_RESULTS", description: "Prüfungsergebnisse verwalten", category: "exam_management" },

    // Vehicle Management
    { name: "READ_VEHICLES", description: "Fahrzeugdaten lesen", category: "vehicle_management" },
    { name: "MANAGE_VEHICLES", description: "Fahrzeuge verwalten", category: "vehicle_management" },

    // Reports & Analytics
    { name: "READ_REPORTS", description: "Berichte anzeigen", category: "reports" },
    { name: "CREATE_REPORTS", description: "Berichte erstellen", category: "reports" },

    // System Administration
    { name: "MANAGE_SYSTEM", description: "Systemverwaltung", category: "system_administration" },
    { name: "MANAGE_BRANCHES", description: "Filialen verwalten", category: "system_administration" },
    { name: "VIEW_AUDIT_LOGS", description: "Audit-Logs einsehen", category: "system_administration" },
    { name: "READ_AUDIT_LOGS", description: "Audit-Logs lesen und abrufen", category: "system_administration" },
  ];

  for (const permData of permissions) {
    const existingPerm = await prisma.permission.findFirst({
      where: { name: permData.name },
    });

    if (!existingPerm) {
      await prisma.permission.create({
        data: {
          name: permData.name,
          description: permData.description,
          category: permData.category,
        },
      });
      console.log(`✅ Created permission: ${permData.name}`);
    } else {
      // Update existing permission to set category
      await prisma.permission.update({
        where: { id: existingPerm.id },
        data: { category: permData.category },
      });
      console.log(`🔄 Updated permission: ${permData.name} (category: ${permData.category})`);
    }
  }
}

/**
 * Assign permissions to roles
 */
async function seedRolePermissions() {
  console.log("🌱 Assigning permissions to roles...");

  const rolePermissions = [
    // === SYSTEM ROLES ===
    {
      roleName: "SUPER_ADMIN",
      permissions: [
        // All permissions - full system access
        "READ_USERS",
        "WRITE_USERS",
        "DELETE_USERS",
        "MANAGE_ROLES",
        "READ_STUDENTS",
        "WRITE_STUDENTS",
        "DELETE_STUDENTS",
        "READ_INSTRUCTORS",
        "WRITE_INSTRUCTORS",
        "DELETE_INSTRUCTORS",
        "TEACH_LESSONS",
        "BOOK_LESSONS",
        "CANCEL_LESSONS",
        "MANAGE_SCHEDULE",
        "READ_DOCUMENTS",
        "CREATE_DOCUMENTS",
        "SIGN_DOCUMENTS",
        "MANAGE_TEMPLATES",
        "CREATE_DOCUMENT_TEMPLATE",
        "READ_DOCUMENT_TEMPLATE",
        "UPDATE_DOCUMENT_TEMPLATE",
        "DELETE_DOCUMENT_TEMPLATE",
        "MANAGE_DOCUMENT_TEMPLATE",
        "CREATE_STUDENT_DOCUMENT",
        "READ_STUDENT_DOCUMENT",
        "UPDATE_STUDENT_DOCUMENT",
        "READ_INVOICES",
        "CREATE_INVOICES",
        "MANAGE_PAYMENTS",
        "VIEW_FINANCIAL_REPORTS",
        "SCHEDULE_EXAMS",
        "MANAGE_EXAM_RESULTS",
        "READ_VEHICLES",
        "MANAGE_VEHICLES",
        "READ_REPORTS",
        "CREATE_REPORTS",
        "MANAGE_SYSTEM",
        "MANAGE_BRANCHES",
        "VIEW_AUDIT_LOGS",
        "READ_AUDIT_LOGS",
      ],
    },
    {
      roleName: "ADMIN",
      permissions: [
        // Full admin access except system management
        "READ_USERS",
        "WRITE_USERS",
        "DELETE_USERS",
        "READ_STUDENTS",
        "WRITE_STUDENTS",
        "DELETE_STUDENTS",
        "READ_INSTRUCTORS",
        "WRITE_INSTRUCTORS",
        "DELETE_INSTRUCTORS",
        "TEACH_LESSONS",
        "BOOK_LESSONS",
        "CANCEL_LESSONS",
        "MANAGE_SCHEDULE",
        "READ_DOCUMENTS",
        "CREATE_DOCUMENTS",
        "SIGN_DOCUMENTS",
        "CREATE_DOCUMENT_TEMPLATE",
        "READ_DOCUMENT_TEMPLATE",
        "UPDATE_DOCUMENT_TEMPLATE",
        "DELETE_DOCUMENT_TEMPLATE",
        "MANAGE_DOCUMENT_TEMPLATE",
        "CREATE_STUDENT_DOCUMENT",
        "READ_STUDENT_DOCUMENT",
        "UPDATE_STUDENT_DOCUMENT",
        "READ_INVOICES",
        "CREATE_INVOICES",
        "MANAGE_PAYMENTS",
        "VIEW_FINANCIAL_REPORTS",
        "SCHEDULE_EXAMS",
        "MANAGE_EXAM_RESULTS",
        "READ_VEHICLES",
        "MANAGE_VEHICLES",
        "READ_REPORTS",
        "CREATE_REPORTS",
        "VIEW_AUDIT_LOGS",
        "READ_AUDIT_LOGS",
      ],
    },
    {
      roleName: "INSTRUCTOR",
      permissions: [
        // Teaching and student management
        "READ_USERS",
        "READ_STUDENTS",
        "WRITE_STUDENTS",
        "TEACH_LESSONS",
        "BOOK_LESSONS",
        "CANCEL_LESSONS",
        "MANAGE_SCHEDULE",
        "READ_DOCUMENTS",
        "CREATE_DOCUMENTS",
        "SIGN_DOCUMENTS",
        "READ_INVOICES",
        "SCHEDULE_EXAMS",
        "MANAGE_EXAM_RESULTS",
        "READ_VEHICLES",
        "CREATE_STUDENT_DOCUMENT",
        "READ_STUDENT_DOCUMENT",
        "UPDATE_STUDENT_DOCUMENT",
      ],
    },
    {
      roleName: "STUDENT",
      permissions: [
        // Self-service access only
        "READ_USERS",
        "BOOK_LESSONS",
        "READ_DOCUMENTS",
        "SIGN_DOCUMENTS",
        "READ_INVOICES",
        "READ_STUDENT_DOCUMENT",
      ],
    },

    // === PRE-CONFIGURED CUSTOM ROLES ===
    {
      roleName: "OWNER",
      permissions: [
        // All permissions like SUPER_ADMIN - driving school owner
        "READ_USERS",
        "WRITE_USERS",
        "DELETE_USERS",
        "MANAGE_ROLES",
        "READ_STUDENTS",
        "WRITE_STUDENTS",
        "DELETE_STUDENTS",
        "READ_INSTRUCTORS",
        "WRITE_INSTRUCTORS",
        "DELETE_INSTRUCTORS",
        "TEACH_LESSONS",
        "BOOK_LESSONS",
        "CANCEL_LESSONS",
        "MANAGE_SCHEDULE",
        "READ_DOCUMENTS",
        "CREATE_DOCUMENTS",
        "SIGN_DOCUMENTS",
        "MANAGE_TEMPLATES",
        "CREATE_DOCUMENT_TEMPLATE",
        "READ_DOCUMENT_TEMPLATE",
        "UPDATE_DOCUMENT_TEMPLATE",
        "DELETE_DOCUMENT_TEMPLATE",
        "MANAGE_DOCUMENT_TEMPLATE",
        "CREATE_STUDENT_DOCUMENT",
        "READ_STUDENT_DOCUMENT",
        "UPDATE_STUDENT_DOCUMENT",
        "READ_INVOICES",
        "CREATE_INVOICES",
        "MANAGE_PAYMENTS",
        "VIEW_FINANCIAL_REPORTS",
        "SCHEDULE_EXAMS",
        "MANAGE_EXAM_RESULTS",
        "READ_VEHICLES",
        "MANAGE_VEHICLES",
        "READ_REPORTS",
        "CREATE_REPORTS",
        "MANAGE_BRANCHES",
        "VIEW_AUDIT_LOGS",
        "READ_AUDIT_LOGS",
      ],
    },
    {
      roleName: "MANAGER",
      permissions: [
        // Branch manager - operational access
        "READ_USERS",
        "WRITE_USERS",
        "READ_STUDENTS",
        "WRITE_STUDENTS",
        "READ_INSTRUCTORS",
        "TEACH_LESSONS",
        "BOOK_LESSONS",
        "CANCEL_LESSONS",
        "MANAGE_SCHEDULE",
        "READ_DOCUMENTS",
        "CREATE_DOCUMENTS",
        "SIGN_DOCUMENTS",
        "READ_DOCUMENT_TEMPLATE",
        "CREATE_STUDENT_DOCUMENT",
        "READ_STUDENT_DOCUMENT",
        "UPDATE_STUDENT_DOCUMENT",
        "READ_INVOICES",
        "CREATE_INVOICES",
        "MANAGE_PAYMENTS",
        "VIEW_FINANCIAL_REPORTS",
        "SCHEDULE_EXAMS",
        "MANAGE_EXAM_RESULTS",
        "READ_VEHICLES",
        "READ_REPORTS",
      ],
    },
  ];

  for (const rolePermConfig of rolePermissions) {
    const role = await prisma.role.findFirst({
      where: { name: rolePermConfig.roleName },
    });

    if (role) {
      for (const permName of rolePermConfig.permissions) {
        const permission = await prisma.permission.findFirst({
          where: { name: permName },
        });

        if (permission) {
          const existingAssignment = await prisma.rolePermission.findFirst({
            where: {
              role_id: role.id,
              permission_id: permission.id,
              deleted_at: null,
            },
          });

          if (!existingAssignment) {
            await prisma.rolePermission.create({
              data: {
                role_id: role.id,
                permission_id: permission.id,
              },
            });
            console.log(`🔗 Assigned permission ${permName} to role ${rolePermConfig.roleName}`);
          }
        }
      }
    }
  }
}

/**
 * Main function to run all role and permission seeds
 */
export async function seedRolesAndPermissions() {
  try {
    await seedRoles();
    await seedPermissions();
    await seedRolePermissions();

    // Display summary
    const totalRoles = await prisma.role.count({ where: { deleted_at: null } });
    const totalPermissions = await prisma.permission.count({ where: { deleted_at: null } });
    const totalAssignments = await prisma.rolePermission.count({ where: { deleted_at: null } });

    console.log("🎉 Roles and permissions seeding completed!");
    console.log(`📊 Summary:`);
    console.log(`   - Roles: ${totalRoles}`);
    console.log(`   - Permissions: ${totalPermissions}`);
    console.log(`   - Role-Permission assignments: ${totalAssignments}`);
  } catch (error) {
    console.error("❌ Error seeding roles and permissions:", error);
    throw error;
  }
}

// Run if called directly
if (import.meta.url.startsWith("file:")) {
  seedRolesAndPermissions()
    .then(() => {
      console.log("✅ Seed completed");
      process.exit(0);
    })
    .catch((error) => {
      console.error("❌ Seed failed:", error);
      process.exit(1);
    });
}
