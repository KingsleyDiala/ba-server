import prisma from "../../src/prismaClient.js";

/**
 * Seed roles for driving school management system
 */
async function seedRoles() {
  console.log("🌱 Seeding roles...");

  const roles = [
    {
      name: "SUPER_ADMIN",
      description: "Super-Administrator mit vollständigem Zugriff",
    },
    {
      name: "ADMIN",
      description: "Administrator mit Verwaltungszugriff",
    },
    {
      name: "MANAGER",
      description: "Manager mit eingeschränktem Admin-Zugriff",
    },
    {
      name: "USER",
      description: "Regulärer Benutzer mit Grundzugriff",
    },
    {
      name: "INSTRUCTOR",
      description: "Fahrlehrer",
    },
    {
      name: "STUDENT",
      description: "Fahrschüler",
    },
  ];

  for (const roleData of roles) {
    const existingRole = await prisma.role.findFirst({
      where: { name: roleData.name },
    });

    if (!existingRole) {
      await prisma.role.create({
        data: {
          name: roleData.name,
          description: roleData.description,
        },
      });
      console.log(`✅ Created role: ${roleData.name}`);
    } else {
      console.log(`⏭️  Role already exists: ${roleData.name}`);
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
    { name: "READ_USERS", description: "Benutzerdaten lesen" },
    { name: "WRITE_USERS", description: "Benutzerdaten erstellen/aktualisieren" },
    { name: "DELETE_USERS", description: "Benutzerdaten löschen" },
    { name: "MANAGE_ROLES", description: "Benutzerrollen verwalten" },

    // Student Management
    { name: "READ_STUDENTS", description: "Fahrschülerdaten lesen" },
    { name: "WRITE_STUDENTS", description: "Fahrschülerdaten bearbeiten" },
    { name: "DELETE_STUDENTS", description: "Fahrschülerdaten löschen" },

    // Instructor Management
    { name: "READ_INSTRUCTORS", description: "Fahrlehrerdaten lesen" },
    { name: "WRITE_INSTRUCTORS", description: "Fahrlehrerdaten bearbeiten" },
    { name: "DELETE_INSTRUCTORS", description: "Fahrlehrerdaten löschen" },

    // Lesson Management
    { name: "TEACH_LESSONS", description: "Fahrstunden durchführen" },
    { name: "BOOK_LESSONS", description: "Fahrstunden buchen" },
    { name: "CANCEL_LESSONS", description: "Fahrstunden stornieren" },
    { name: "MANAGE_SCHEDULE", description: "Stundenplan verwalten" },

    // Document Management
    { name: "READ_DOCUMENTS", description: "Dokumente einsehen" },
    { name: "CREATE_DOCUMENTS", description: "Dokumente erstellen" },
    { name: "SIGN_DOCUMENTS", description: "Dokumente unterschreiben" },
    { name: "MANAGE_TEMPLATES", description: "Dokumentvorlagen verwalten" },

    // Document Template Management (Specific permissions)
    { name: "CREATE_DOCUMENT_TEMPLATE", description: "Dokumentvorlagen erstellen" },
    { name: "READ_DOCUMENT_TEMPLATE", description: "Dokumentvorlagen lesen" },
    { name: "UPDATE_DOCUMENT_TEMPLATE", description: "Dokumentvorlagen bearbeiten" },
    { name: "DELETE_DOCUMENT_TEMPLATE", description: "Dokumentvorlagen löschen" },
    {
      name: "MANAGE_DOCUMENT_TEMPLATE",
      description: "Dokumentvorlagen und Layout-Konfigurationen verwalten",
    },

    // Student Document Management (Specific permissions)
    { name: "CREATE_STUDENT_DOCUMENT", description: "Schülerdokumente erstellen" },
    { name: "READ_STUDENT_DOCUMENT", description: "Schülerdokumente lesen" },
    { name: "UPDATE_STUDENT_DOCUMENT", description: "Schülerdokumente bearbeiten" },

    // Financial Management
    { name: "READ_INVOICES", description: "Rechnungen einsehen" },
    { name: "CREATE_INVOICES", description: "Rechnungen erstellen" },
    { name: "MANAGE_PAYMENTS", description: "Zahlungen verwalten" },
    { name: "VIEW_FINANCIAL_REPORTS", description: "Finanzberichte anzeigen" },

    // Exam Management
    { name: "SCHEDULE_EXAMS", description: "Prüfungen anmelden" },
    { name: "MANAGE_EXAM_RESULTS", description: "Prüfungsergebnisse verwalten" },

    // Vehicle Management
    { name: "READ_VEHICLES", description: "Fahrzeugdaten lesen" },
    { name: "MANAGE_VEHICLES", description: "Fahrzeuge verwalten" },

    // Reports & Analytics
    { name: "READ_REPORTS", description: "Berichte anzeigen" },
    { name: "CREATE_REPORTS", description: "Berichte erstellen" },

    // System Administration
    { name: "MANAGE_SYSTEM", description: "Systemverwaltung" },
    { name: "MANAGE_BRANCHES", description: "Filialen verwalten" },
    { name: "VIEW_AUDIT_LOGS", description: "Audit-Logs einsehen" },
    { name: "READ_AUDIT_LOGS", description: "Audit-Logs lesen und abrufen" },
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
        },
      });
      console.log(`✅ Created permission: ${permData.name}`);
    } else {
      console.log(`⏭️  Permission already exists: ${permData.name}`);
    }
  }
}

/**
 * Assign permissions to roles
 */
async function seedRolePermissions() {
  console.log("🌱 Assigning permissions to roles...");

  const rolePermissions = [
    {
      roleName: "SUPER_ADMIN",
      permissions: [
        // All permissions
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
        "READ_USERS",
        "WRITE_USERS",
        "DELETE_USERS",
        "READ_STUDENTS",
        "WRITE_STUDENTS",
        "DELETE_STUDENTS",
        "READ_INSTRUCTORS",
        "WRITE_INSTRUCTORS",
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
      roleName: "MANAGER",
      permissions: [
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
        "SCHEDULE_EXAMS",
        "MANAGE_EXAM_RESULTS",
        "READ_VEHICLES",
        "READ_REPORTS",
      ],
    },
    {
      roleName: "INSTRUCTOR",
      permissions: [
        "READ_USERS",
        "READ_STUDENTS",
        "WRITE_STUDENTS",
        "TEACH_LESSONS",
        "BOOK_LESSONS",
        "CANCEL_LESSONS",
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
        "READ_USERS",
        "BOOK_LESSONS",
        "READ_DOCUMENTS",
        "SIGN_DOCUMENTS",
        "READ_INVOICES",
        "READ_STUDENT_DOCUMENT",
      ],
    },
    {
      roleName: "USER",
      permissions: ["READ_USERS", "BOOK_LESSONS", "READ_DOCUMENTS"],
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
