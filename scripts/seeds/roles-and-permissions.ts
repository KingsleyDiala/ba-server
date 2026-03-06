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
 * Uses Granular CRUD pattern: CREATE_X, READ_X, UPDATE_X, DELETE_X
 */
async function seedPermissions() {
  console.log("🌱 Seeding permissions...");

  const permissions = [
    // ============================================
    // USER MANAGEMENT (Granular CRUD)
    // ============================================
    { name: "CREATE_USERS", description: "Benutzer erstellen", category: "user_management" },
    { name: "READ_USERS", description: "Benutzerdaten lesen", category: "user_management" },
    {
      name: "UPDATE_USERS",
      description: "Benutzerdaten aktualisieren",
      category: "user_management",
    },
    { name: "DELETE_USERS", description: "Benutzerdaten löschen", category: "user_management" },
    { name: "MANAGE_ROLES", description: "Benutzerrollen verwalten", category: "user_management" },

    // ============================================
    // STUDENT MANAGEMENT (Granular CRUD)
    // ============================================
    {
      name: "CREATE_STUDENTS",
      description: "Fahrschüler erstellen",
      category: "student_management",
    },
    {
      name: "READ_STUDENTS",
      description: "Fahrschülerdaten lesen",
      category: "student_management",
    },
    {
      name: "UPDATE_STUDENTS",
      description: "Fahrschülerdaten aktualisieren",
      category: "student_management",
    },
    {
      name: "DELETE_STUDENTS",
      description: "Fahrschülerdaten löschen",
      category: "student_management",
    },

    // ============================================
    // INSTRUCTOR MANAGEMENT (Granular CRUD)
    // ============================================
    {
      name: "CREATE_INSTRUCTORS",
      description: "Fahrlehrer erstellen",
      category: "instructor_management",
    },
    {
      name: "READ_INSTRUCTORS",
      description: "Fahrlehrerdaten lesen",
      category: "instructor_management",
    },
    {
      name: "UPDATE_INSTRUCTORS",
      description: "Fahrlehrerdaten aktualisieren",
      category: "instructor_management",
    },
    {
      name: "DELETE_INSTRUCTORS",
      description: "Fahrlehrerdaten löschen",
      category: "instructor_management",
    },
    {
      name: "MANAGE_INSTRUCTOR_MOBILE_ACCESS",
      description: "Mobilen Zugriff von Fahrlehrern verwalten",
      category: "instructor_management",
    },

    // ============================================
    // LESSON MANAGEMENT (Action-based)
    // ============================================
    {
      name: "TEACH_LESSONS",
      description: "Fahrstunden durchführen",
      category: "lesson_management",
    },
    { name: "BOOK_LESSONS", description: "Fahrstunden buchen", category: "lesson_management" },
    {
      name: "CANCEL_LESSONS",
      description: "Fahrstunden stornieren",
      category: "lesson_management",
    },
    {
      name: "MANAGE_SCHEDULE",
      description: "Stundenplan verwalten",
      category: "lesson_management",
    },

    // ============================================
    // DOCUMENT MANAGEMENT (Granular CRUD)
    // ============================================
    {
      name: "CREATE_DOCUMENTS",
      description: "Dokumente erstellen",
      category: "document_management",
    },
    { name: "READ_DOCUMENTS", description: "Dokumente einsehen", category: "document_management" },
    {
      name: "UPDATE_DOCUMENTS",
      description: "Dokumente aktualisieren",
      category: "document_management",
    },
    { name: "DELETE_DOCUMENTS", description: "Dokumente löschen", category: "document_management" },
    {
      name: "SIGN_DOCUMENTS",
      description: "Dokumente unterschreiben",
      category: "document_management",
    },

    // ============================================
    // DOCUMENT TEMPLATES (Granular CRUD)
    // ============================================
    {
      name: "CREATE_DOCUMENT_TEMPLATE",
      description: "Dokumentvorlagen erstellen",
      category: "document_templates",
    },
    {
      name: "READ_DOCUMENT_TEMPLATE",
      description: "Dokumentvorlagen lesen",
      category: "document_templates",
    },
    {
      name: "UPDATE_DOCUMENT_TEMPLATE",
      description: "Dokumentvorlagen bearbeiten",
      category: "document_templates",
    },
    {
      name: "DELETE_DOCUMENT_TEMPLATE",
      description: "Dokumentvorlagen löschen",
      category: "document_templates",
    },

    // ============================================
    // STUDENT DOCUMENTS (Granular CRUD)
    // ============================================
    {
      name: "CREATE_STUDENT_DOCUMENT",
      description: "Schülerdokumente erstellen",
      category: "student_documents",
    },
    {
      name: "READ_STUDENT_DOCUMENT",
      description: "Schülerdokumente lesen",
      category: "student_documents",
    },
    {
      name: "UPDATE_STUDENT_DOCUMENT",
      description: "Schülerdokumente bearbeiten",
      category: "student_documents",
    },
    {
      name: "DELETE_STUDENT_DOCUMENT",
      description: "Schülerdokumente löschen",
      category: "student_documents",
    },

    // ============================================
    // INVOICES (Granular CRUD)
    // ============================================
    { name: "CREATE_INVOICES", description: "Rechnungen erstellen", category: "invoices" },
    { name: "READ_INVOICES", description: "Rechnungen einsehen", category: "invoices" },
    { name: "UPDATE_INVOICES", description: "Rechnungen aktualisieren", category: "invoices" },
    { name: "DELETE_INVOICES", description: "Rechnungen löschen", category: "invoices" },
    { name: "MANAGE_PAYMENTS", description: "Zahlungen verwalten", category: "invoices" },

    // ============================================
    // FINANCIAL REPORTS
    // ============================================
    {
      name: "READ_FINANCIAL_REPORTS",
      description: "Finanzberichte anzeigen",
      category: "financial_reports",
    },

    // ============================================
    // EXAM MANAGEMENT (Action-based)
    // ============================================
    { name: "SCHEDULE_EXAMS", description: "Prüfungen anmelden", category: "exam_management" },
    {
      name: "MANAGE_EXAM_RESULTS",
      description: "Prüfungsergebnisse verwalten",
      category: "exam_management",
    },

    // ============================================
    // VEHICLES (Granular CRUD)
    // ============================================
    { name: "CREATE_VEHICLES", description: "Fahrzeuge erstellen", category: "vehicle_management" },
    { name: "READ_VEHICLES", description: "Fahrzeugdaten lesen", category: "vehicle_management" },
    {
      name: "UPDATE_VEHICLES",
      description: "Fahrzeugdaten aktualisieren",
      category: "vehicle_management",
    },
    { name: "DELETE_VEHICLES", description: "Fahrzeuge löschen", category: "vehicle_management" },
    {
      name: "MANAGE_VEHICLE_ISSUES",
      description: "Fahrzeugprobleme melden, Wartung und Verfügbarkeit verwalten",
      category: "vehicle_management",
    },

    // ============================================
    // REPORTS (Granular CRUD)
    // ============================================
    { name: "CREATE_REPORTS", description: "Berichte erstellen", category: "reports" },
    { name: "READ_REPORTS", description: "Berichte anzeigen", category: "reports" },
    { name: "UPDATE_REPORTS", description: "Berichte aktualisieren", category: "reports" },
    { name: "DELETE_REPORTS", description: "Berichte löschen", category: "reports" },

    // ============================================
    // AUDIT LOGS
    // ============================================
    {
      name: "READ_AUDIT_LOGS",
      description: "Audit-Logs lesen und abrufen",
      category: "audit_logs",
    },

    // ============================================
    // SYSTEM ADMINISTRATION (Action-based)
    // ============================================
    { name: "MANAGE_SYSTEM", description: "Systemverwaltung", category: "system_administration" },
    {
      name: "MANAGE_BRANCHES",
      description: "Filialen verwalten",
      category: "system_administration",
    },
    { name: "READ_BRANCHES", description: "Filialen anzeigen", category: "system_administration" },
    {
      name: "MANAGE_COMPANY_SETTINGS",
      description: "Unternehmenseinstellungen verwalten",
      category: "system_administration",
    },
    {
      name: "MANAGE_FAHRSCHULE",
      description: "Fahrschule verwalten",
      category: "system_administration",
    },
    {
      name: "READ_FAHRSCHULE",
      description: "Fahrschuldaten anzeigen",
      category: "system_administration",
    },
    {
      name: "MANAGE_NOTIFICATIONS",
      description: "Benachrichtigungen verwalten",
      category: "system_administration",
    },
    {
      name: "MANAGE_BOOKINGS",
      description: "Buchungsanfragen verwalten",
      category: "lesson_management",
    },

    // ============================================
    // DATA RETENTION
    // ============================================
    {
      name: "READ_RETENTION_CONFIGS",
      description: "Aufbewahrungsrichtlinien anzeigen",
      category: "data_retention",
    },
    {
      name: "UPDATE_RETENTION_CONFIGS",
      description: "Aufbewahrungsrichtlinien bearbeiten",
      category: "data_retention",
    },
    {
      name: "READ_RETENTION_LOGS",
      description: "Löschprotokolle anzeigen",
      category: "data_retention",
    },
    {
      name: "RUN_CLEANUP",
      description: "Datenbereinigung durchführen",
      category: "data_retention",
    },

    // ============================================
    // ANALYTICS
    // ============================================
    {
      name: "READ_ANALYTICS",
      description: "Analysen und Berichte anzeigen",
      category: "analytics",
    },
    {
      name: "READ_FINANCIAL_ANALYTICS",
      description: "Finanzanalysen anzeigen",
      category: "analytics",
    },
    { name: "READ_OWN_ANALYTICS", description: "Eigene Analysen anzeigen", category: "analytics" },

    // ============================================
    // COST ESTIMATES (Granular CRUD)
    // ============================================
    {
      name: "CREATE_COST_ESTIMATE",
      description: "Kostenvoranschläge erstellen",
      category: "cost_estimates",
    },
    {
      name: "READ_COST_ESTIMATE",
      description: "Kostenvoranschläge anzeigen",
      category: "cost_estimates",
    },
    {
      name: "UPDATE_COST_ESTIMATE",
      description: "Kostenvoranschläge bearbeiten",
      category: "cost_estimates",
    },
    {
      name: "DELETE_COST_ESTIMATE",
      description: "Kostenvoranschläge löschen",
      category: "cost_estimates",
    },

    // ============================================
    // CONTACTS (Granular CRUD)
    // ============================================
    { name: "CREATE_CONTACTS", description: "Kontakte erstellen", category: "contacts" },
    { name: "READ_CONTACTS", description: "Kontakte anzeigen", category: "contacts" },
    { name: "UPDATE_CONTACTS", description: "Kontakte bearbeiten", category: "contacts" },
    { name: "DELETE_CONTACTS", description: "Kontakte löschen", category: "contacts" },
    {
      name: "MANAGE_CONTACTS",
      description: "Kontakteinstellungen verwalten",
      category: "contacts",
    },

    // ============================================
    // EMAIL CLIENT
    // ============================================
    { name: "ACCESS_EMAIL", description: "Zugriff auf E-Mail-Client", category: "email" },
    { name: "SEND_EMAIL", description: "E-Mails senden", category: "email" },
    {
      name: "MANAGE_EMAIL_ACCOUNTS",
      description: "E-Mail-Konten verwalten",
      category: "email_admin",
    },
    {
      name: "MANAGE_EMAIL_TEMPLATES",
      description: "E-Mail-Vorlagen verwalten",
      category: "email_templates",
    },

    // ============================================
    // LEAVE MANAGEMENT
    // ============================================
    {
      name: "APPROVE_LEAVE_REQUESTS",
      description: "Urlaubsanträge genehmigen oder ablehnen",
      category: "leave_management",
    },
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
 * Assign permissions to roles using the new Granular CRUD pattern
 */
async function seedRolePermissions() {
  console.log("🌱 Assigning permissions to roles...");

  // Get ALL permissions from the database for SUPER_ADMIN
  const allPermissions = await prisma.permission.findMany({
    where: { deleted_at: null },
    select: { name: true },
  });
  const allPermissionNames = allPermissions.map(p => p.name);

  const rolePermissions = [
    // === SYSTEM ROLES ===
    {
      roleName: "SUPER_ADMIN",
      // SUPER_ADMIN always gets ALL permissions dynamically
      permissions: allPermissionNames,
    },
    {
      roleName: "ADMIN",
      permissions: [
        // Full admin access except system management
        // User Management
        "CREATE_USERS",
        "READ_USERS",
        "UPDATE_USERS",
        "DELETE_USERS",
        "MANAGE_ROLES",
        // Student Management
        "CREATE_STUDENTS",
        "READ_STUDENTS",
        "UPDATE_STUDENTS",
        "DELETE_STUDENTS",
        // Instructor Management
        "CREATE_INSTRUCTORS",
        "READ_INSTRUCTORS",
        "UPDATE_INSTRUCTORS",
        "DELETE_INSTRUCTORS",
        "MANAGE_INSTRUCTOR_MOBILE_ACCESS",
        // Lesson Management
        "TEACH_LESSONS",
        "BOOK_LESSONS",
        "CANCEL_LESSONS",
        "MANAGE_SCHEDULE",
        "MANAGE_BOOKINGS",
        // Document Management
        "CREATE_DOCUMENTS",
        "READ_DOCUMENTS",
        "UPDATE_DOCUMENTS",
        "DELETE_DOCUMENTS",
        "SIGN_DOCUMENTS",
        // Document Templates
        "CREATE_DOCUMENT_TEMPLATE",
        "READ_DOCUMENT_TEMPLATE",
        "UPDATE_DOCUMENT_TEMPLATE",
        "DELETE_DOCUMENT_TEMPLATE",
        // Student Documents
        "CREATE_STUDENT_DOCUMENT",
        "READ_STUDENT_DOCUMENT",
        "UPDATE_STUDENT_DOCUMENT",
        "DELETE_STUDENT_DOCUMENT",
        // Invoices
        "CREATE_INVOICES",
        "READ_INVOICES",
        "UPDATE_INVOICES",
        "DELETE_INVOICES",
        "MANAGE_PAYMENTS",
        // Financial Reports
        "READ_FINANCIAL_REPORTS",
        // Exams
        "SCHEDULE_EXAMS",
        "MANAGE_EXAM_RESULTS",
        // Vehicles
        "CREATE_VEHICLES",
        "READ_VEHICLES",
        "UPDATE_VEHICLES",
        "DELETE_VEHICLES",
        // Reports
        "CREATE_REPORTS",
        "READ_REPORTS",
        "UPDATE_REPORTS",
        "DELETE_REPORTS",
        // Audit Logs
        "READ_AUDIT_LOGS",
        // System Administration (limited)
        "MANAGE_COMPANY_SETTINGS",
        "MANAGE_BRANCHES",
        "READ_BRANCHES",
        "MANAGE_FAHRSCHULE",
        "READ_FAHRSCHULE",
        "MANAGE_NOTIFICATIONS",
        // Data Retention
        "READ_RETENTION_CONFIGS",
        "UPDATE_RETENTION_CONFIGS",
        "READ_RETENTION_LOGS",
        "RUN_CLEANUP",
        // Analytics
        "READ_ANALYTICS",
        "READ_FINANCIAL_ANALYTICS",
        // Email Client
        "ACCESS_EMAIL",
        "SEND_EMAIL",
        "MANAGE_EMAIL_ACCOUNTS",
        "MANAGE_EMAIL_TEMPLATES",
        // Leave Management
        "APPROVE_LEAVE_REQUESTS",
      ],
    },
    {
      roleName: "INSTRUCTOR",
      permissions: [
        // Teaching and student management
        // User Management (read only)
        "READ_USERS",
        // Student Management (read + update for teaching purposes)
        "READ_STUDENTS",
        "UPDATE_STUDENTS",
        // Instructor Management (read own profile)
        "READ_INSTRUCTORS",
        // Lesson Management
        "TEACH_LESSONS",
        "BOOK_LESSONS",
        "CANCEL_LESSONS",
        "MANAGE_SCHEDULE",
        "MANAGE_BOOKINGS",
        // Document Management
        "CREATE_DOCUMENTS",
        "READ_DOCUMENTS",
        "SIGN_DOCUMENTS",
        // Student Documents
        "CREATE_STUDENT_DOCUMENT",
        "READ_STUDENT_DOCUMENT",
        "UPDATE_STUDENT_DOCUMENT",
        // Invoices (read only)
        "READ_INVOICES",
        // Exams
        "SCHEDULE_EXAMS",
        "MANAGE_EXAM_RESULTS",
        // Vehicles (read + manage issues for issue reports, maintenance, availability)
        "READ_VEHICLES",
        "MANAGE_VEHICLE_ISSUES",
        // Fahrschule (read only)
        "READ_FAHRSCHULE",
        // Analytics (own data only)
        "READ_OWN_ANALYTICS",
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
        "READ_FAHRSCHULE",
      ],
    },

    // === PRE-CONFIGURED CUSTOM ROLES ===
    {
      roleName: "OWNER",
      permissions: [
        // All permissions like SUPER_ADMIN - driving school owner (except MANAGE_SYSTEM)
        // User Management
        "CREATE_USERS",
        "READ_USERS",
        "UPDATE_USERS",
        "DELETE_USERS",
        "MANAGE_ROLES",
        // Student Management
        "CREATE_STUDENTS",
        "READ_STUDENTS",
        "UPDATE_STUDENTS",
        "DELETE_STUDENTS",
        // Instructor Management
        "CREATE_INSTRUCTORS",
        "READ_INSTRUCTORS",
        "UPDATE_INSTRUCTORS",
        "DELETE_INSTRUCTORS",
        "MANAGE_INSTRUCTOR_MOBILE_ACCESS",
        // Lesson Management
        "TEACH_LESSONS",
        "BOOK_LESSONS",
        "CANCEL_LESSONS",
        "MANAGE_SCHEDULE",
        "MANAGE_BOOKINGS",
        // Document Management
        "CREATE_DOCUMENTS",
        "READ_DOCUMENTS",
        "UPDATE_DOCUMENTS",
        "DELETE_DOCUMENTS",
        "SIGN_DOCUMENTS",
        // Document Templates
        "CREATE_DOCUMENT_TEMPLATE",
        "READ_DOCUMENT_TEMPLATE",
        "UPDATE_DOCUMENT_TEMPLATE",
        "DELETE_DOCUMENT_TEMPLATE",
        // Student Documents
        "CREATE_STUDENT_DOCUMENT",
        "READ_STUDENT_DOCUMENT",
        "UPDATE_STUDENT_DOCUMENT",
        "DELETE_STUDENT_DOCUMENT",
        // Invoices
        "CREATE_INVOICES",
        "READ_INVOICES",
        "UPDATE_INVOICES",
        "DELETE_INVOICES",
        "MANAGE_PAYMENTS",
        // Financial Reports
        "READ_FINANCIAL_REPORTS",
        // Exams
        "SCHEDULE_EXAMS",
        "MANAGE_EXAM_RESULTS",
        // Vehicles
        "CREATE_VEHICLES",
        "READ_VEHICLES",
        "UPDATE_VEHICLES",
        "DELETE_VEHICLES",
        // Reports
        "CREATE_REPORTS",
        "READ_REPORTS",
        "UPDATE_REPORTS",
        "DELETE_REPORTS",
        // Audit Logs
        "READ_AUDIT_LOGS",
        // System Administration (all except MANAGE_SYSTEM)
        "MANAGE_BRANCHES",
        "READ_BRANCHES",
        "MANAGE_COMPANY_SETTINGS",
        "MANAGE_FAHRSCHULE",
        "READ_FAHRSCHULE",
        "MANAGE_NOTIFICATIONS",
        // Data Retention (read-only)
        "READ_RETENTION_CONFIGS",
        "READ_RETENTION_LOGS",
        // Analytics
        "READ_ANALYTICS",
        "READ_FINANCIAL_ANALYTICS",
        // Email Client
        "ACCESS_EMAIL",
        "SEND_EMAIL",
        "MANAGE_EMAIL_ACCOUNTS",
        "MANAGE_EMAIL_TEMPLATES",
        // Leave Management
        "APPROVE_LEAVE_REQUESTS",
      ],
    },
    {
      roleName: "MANAGER",
      permissions: [
        // Branch manager - operational access
        // User Management (create + read + update, no delete)
        "CREATE_USERS",
        "READ_USERS",
        "UPDATE_USERS",
        // Student Management (full CRUD)
        "CREATE_STUDENTS",
        "READ_STUDENTS",
        "UPDATE_STUDENTS",
        "DELETE_STUDENTS",
        // Instructor Management (read only)
        "READ_INSTRUCTORS",
        // Lesson Management
        "TEACH_LESSONS",
        "BOOK_LESSONS",
        "CANCEL_LESSONS",
        "MANAGE_SCHEDULE",
        "MANAGE_BOOKINGS",
        // Document Management
        "CREATE_DOCUMENTS",
        "READ_DOCUMENTS",
        "UPDATE_DOCUMENTS",
        "SIGN_DOCUMENTS",
        // Document Templates (read only)
        "READ_DOCUMENT_TEMPLATE",
        // Student Documents
        "CREATE_STUDENT_DOCUMENT",
        "READ_STUDENT_DOCUMENT",
        "UPDATE_STUDENT_DOCUMENT",
        // Invoices (create, read, update)
        "CREATE_INVOICES",
        "READ_INVOICES",
        "UPDATE_INVOICES",
        "MANAGE_PAYMENTS",
        // Financial Reports
        "READ_FINANCIAL_REPORTS",
        // Exams
        "SCHEDULE_EXAMS",
        "MANAGE_EXAM_RESULTS",
        // Vehicles (read + update)
        "READ_VEHICLES",
        "UPDATE_VEHICLES",
        // Reports (read only)
        "READ_REPORTS",
        // Fahrschule (read only)
        "READ_FAHRSCHULE",
        "READ_BRANCHES",
        // Analytics
        "READ_ANALYTICS",
        // Email Client
        "ACCESS_EMAIL",
        "SEND_EMAIL",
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
        } else {
          console.warn(`⚠️ Permission not found: ${permName}`);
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

// Run if called directly (not when imported by index.ts)
const isMainModule = import.meta.url === `file://${process.argv[1]}`;
if (isMainModule) {
  seedRolesAndPermissions()
    .then(() => {
      console.log("✅ Seed completed");
      process.exit(0);
    })
    .catch(error => {
      console.error("❌ Seed failed:", error);
      process.exit(1);
    });
}
