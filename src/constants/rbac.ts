/**
 * RBAC (Role-Based Access Control) Constants
 *
 * This file defines all roles, permissions, and their relationships.
 * It serves as the single source of truth for the RBAC system.
 *
 * IMPORTANT: When adding new permissions:
 * 1. Add to PERMISSIONS object
 * 2. Add to appropriate PERMISSION_CATEGORIES
 * 3. Add to relevant role in ROLE_PERMISSIONS
 * 4. Run seed to update database
 *
 * PERMISSION NAMING CONVENTION (Granular CRUD Pattern):
 * - CREATE_X: Create new records
 * - READ_X: View/list records
 * - UPDATE_X: Edit existing records
 * - DELETE_X: Delete records
 * - Action permissions (MANAGE_*, SIGN_*, BOOK_*, etc.) for non-CRUD operations
 */

// ============================================================================
// PERMISSIONS
// ============================================================================

export const PERMISSIONS = {
  // User Management (Granular CRUD)
  CREATE_USERS: "CREATE_USERS",
  READ_USERS: "READ_USERS",
  UPDATE_USERS: "UPDATE_USERS",
  DELETE_USERS: "DELETE_USERS",
  MANAGE_ROLES: "MANAGE_ROLES",

  // Student Management (Granular CRUD)
  CREATE_STUDENTS: "CREATE_STUDENTS",
  READ_STUDENTS: "READ_STUDENTS",
  UPDATE_STUDENTS: "UPDATE_STUDENTS",
  DELETE_STUDENTS: "DELETE_STUDENTS",

  // Instructor Management (Granular CRUD)
  CREATE_INSTRUCTORS: "CREATE_INSTRUCTORS",
  READ_INSTRUCTORS: "READ_INSTRUCTORS",
  UPDATE_INSTRUCTORS: "UPDATE_INSTRUCTORS",
  DELETE_INSTRUCTORS: "DELETE_INSTRUCTORS",

  // Lesson Management (Actions)
  TEACH_LESSONS: "TEACH_LESSONS",
  BOOK_LESSONS: "BOOK_LESSONS",
  CANCEL_LESSONS: "CANCEL_LESSONS",
  MANAGE_SCHEDULE: "MANAGE_SCHEDULE",
  MANAGE_BOOKINGS: "MANAGE_BOOKINGS",

  // Document Management (Granular CRUD)
  CREATE_DOCUMENTS: "CREATE_DOCUMENTS",
  READ_DOCUMENTS: "READ_DOCUMENTS",
  UPDATE_DOCUMENTS: "UPDATE_DOCUMENTS",
  DELETE_DOCUMENTS: "DELETE_DOCUMENTS",
  SIGN_DOCUMENTS: "SIGN_DOCUMENTS",

  // Document Templates (Granular CRUD)
  CREATE_DOCUMENT_TEMPLATE: "CREATE_DOCUMENT_TEMPLATE",
  READ_DOCUMENT_TEMPLATE: "READ_DOCUMENT_TEMPLATE",
  UPDATE_DOCUMENT_TEMPLATE: "UPDATE_DOCUMENT_TEMPLATE",
  DELETE_DOCUMENT_TEMPLATE: "DELETE_DOCUMENT_TEMPLATE",

  // Student Documents (Granular CRUD)
  CREATE_STUDENT_DOCUMENT: "CREATE_STUDENT_DOCUMENT",
  READ_STUDENT_DOCUMENT: "READ_STUDENT_DOCUMENT",
  UPDATE_STUDENT_DOCUMENT: "UPDATE_STUDENT_DOCUMENT",
  DELETE_STUDENT_DOCUMENT: "DELETE_STUDENT_DOCUMENT",
  GENERATE_DOCUMENT_QR: "GENERATE_DOCUMENT_QR",

  // Invoices (Granular CRUD)
  CREATE_INVOICES: "CREATE_INVOICES",
  READ_INVOICES: "READ_INVOICES",
  UPDATE_INVOICES: "UPDATE_INVOICES",
  DELETE_INVOICES: "DELETE_INVOICES",
  MANAGE_PAYMENTS: "MANAGE_PAYMENTS",

  // Financial Reports
  READ_FINANCIAL_REPORTS: "READ_FINANCIAL_REPORTS",

  // Exams (Actions)
  SCHEDULE_EXAMS: "SCHEDULE_EXAMS",
  MANAGE_EXAM_RESULTS: "MANAGE_EXAM_RESULTS",

  // Vehicles (Granular CRUD)
  CREATE_VEHICLES: "CREATE_VEHICLES",
  READ_VEHICLES: "READ_VEHICLES",
  UPDATE_VEHICLES: "UPDATE_VEHICLES",
  DELETE_VEHICLES: "DELETE_VEHICLES",
  MANAGE_VEHICLE_ISSUES: "MANAGE_VEHICLE_ISSUES",

  // Reports (Granular CRUD)
  CREATE_REPORTS: "CREATE_REPORTS",
  READ_REPORTS: "READ_REPORTS",
  UPDATE_REPORTS: "UPDATE_REPORTS",
  DELETE_REPORTS: "DELETE_REPORTS",

  // Audit Logs
  READ_AUDIT_LOGS: "READ_AUDIT_LOGS",

  // System Administration (Actions)
  MANAGE_SYSTEM: "MANAGE_SYSTEM",
  MANAGE_BRANCHES: "MANAGE_BRANCHES",
  READ_BRANCHES: "READ_BRANCHES",
  MANAGE_COMPANY_SETTINGS: "MANAGE_COMPANY_SETTINGS",

  // Fahrschule
  MANAGE_FAHRSCHULE: "MANAGE_FAHRSCHULE",
  READ_FAHRSCHULE: "READ_FAHRSCHULE",

  // Notifications
  MANAGE_NOTIFICATIONS: "MANAGE_NOTIFICATIONS",

  // Data Retention
  READ_RETENTION_CONFIGS: "READ_RETENTION_CONFIGS",
  UPDATE_RETENTION_CONFIGS: "UPDATE_RETENTION_CONFIGS",
  READ_RETENTION_LOGS: "READ_RETENTION_LOGS",
  RUN_CLEANUP: "RUN_CLEANUP",

  // Analytics
  READ_ANALYTICS: "READ_ANALYTICS",
  READ_FINANCIAL_ANALYTICS: "READ_FINANCIAL_ANALYTICS",
  READ_OWN_ANALYTICS: "READ_OWN_ANALYTICS",

  // Instructor Mobile Access
  MANAGE_INSTRUCTOR_MOBILE_ACCESS: "MANAGE_INSTRUCTOR_MOBILE_ACCESS",

  // Contacts Management (Granular CRUD)
  CREATE_CONTACTS: "CREATE_CONTACTS",
  READ_CONTACTS: "READ_CONTACTS",
  UPDATE_CONTACTS: "UPDATE_CONTACTS",
  DELETE_CONTACTS: "DELETE_CONTACTS",
  MANAGE_CONTACTS: "MANAGE_CONTACTS", // Manage contact settings (auto-create, etc.)

  // Cost Estimates (Granular CRUD)
  CREATE_COST_ESTIMATE: "CREATE_COST_ESTIMATE",
  READ_COST_ESTIMATE: "READ_COST_ESTIMATE",
  UPDATE_COST_ESTIMATE: "UPDATE_COST_ESTIMATE",
  DELETE_COST_ESTIMATE: "DELETE_COST_ESTIMATE",

  // Leave Management
  APPROVE_LEAVE_REQUESTS: "APPROVE_LEAVE_REQUESTS",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

// ============================================================================
// PERMISSION CATEGORIES (for UI grouping)
// ============================================================================

export const PERMISSION_CATEGORIES = {
  "User Management": [
    PERMISSIONS.CREATE_USERS,
    PERMISSIONS.READ_USERS,
    PERMISSIONS.UPDATE_USERS,
    PERMISSIONS.DELETE_USERS,
    PERMISSIONS.MANAGE_ROLES,
  ],
  "Student Management": [
    PERMISSIONS.CREATE_STUDENTS,
    PERMISSIONS.READ_STUDENTS,
    PERMISSIONS.UPDATE_STUDENTS,
    PERMISSIONS.DELETE_STUDENTS,
  ],
  "Instructor Management": [
    PERMISSIONS.CREATE_INSTRUCTORS,
    PERMISSIONS.READ_INSTRUCTORS,
    PERMISSIONS.UPDATE_INSTRUCTORS,
    PERMISSIONS.DELETE_INSTRUCTORS,
    PERMISSIONS.MANAGE_INSTRUCTOR_MOBILE_ACCESS,
  ],
  "Lesson Management": [
    PERMISSIONS.TEACH_LESSONS,
    PERMISSIONS.BOOK_LESSONS,
    PERMISSIONS.CANCEL_LESSONS,
    PERMISSIONS.MANAGE_SCHEDULE,
    PERMISSIONS.MANAGE_BOOKINGS,
  ],
  "Document Management": [
    PERMISSIONS.CREATE_DOCUMENTS,
    PERMISSIONS.READ_DOCUMENTS,
    PERMISSIONS.UPDATE_DOCUMENTS,
    PERMISSIONS.DELETE_DOCUMENTS,
    PERMISSIONS.SIGN_DOCUMENTS,
  ],
  "Document Templates": [
    PERMISSIONS.CREATE_DOCUMENT_TEMPLATE,
    PERMISSIONS.READ_DOCUMENT_TEMPLATE,
    PERMISSIONS.UPDATE_DOCUMENT_TEMPLATE,
    PERMISSIONS.DELETE_DOCUMENT_TEMPLATE,
  ],
  "Student Documents": [
    PERMISSIONS.CREATE_STUDENT_DOCUMENT,
    PERMISSIONS.READ_STUDENT_DOCUMENT,
    PERMISSIONS.UPDATE_STUDENT_DOCUMENT,
    PERMISSIONS.DELETE_STUDENT_DOCUMENT,
    PERMISSIONS.GENERATE_DOCUMENT_QR,
  ],
  Invoices: [
    PERMISSIONS.CREATE_INVOICES,
    PERMISSIONS.READ_INVOICES,
    PERMISSIONS.UPDATE_INVOICES,
    PERMISSIONS.DELETE_INVOICES,
    PERMISSIONS.MANAGE_PAYMENTS,
  ],
  "Financial Reports": [PERMISSIONS.READ_FINANCIAL_REPORTS],
  Exams: [PERMISSIONS.SCHEDULE_EXAMS, PERMISSIONS.MANAGE_EXAM_RESULTS],
  Vehicles: [
    PERMISSIONS.CREATE_VEHICLES,
    PERMISSIONS.READ_VEHICLES,
    PERMISSIONS.UPDATE_VEHICLES,
    PERMISSIONS.DELETE_VEHICLES,
    PERMISSIONS.MANAGE_VEHICLE_ISSUES,
  ],
  Reports: [
    PERMISSIONS.CREATE_REPORTS,
    PERMISSIONS.READ_REPORTS,
    PERMISSIONS.UPDATE_REPORTS,
    PERMISSIONS.DELETE_REPORTS,
  ],
  "Audit Logs": [PERMISSIONS.READ_AUDIT_LOGS],
  "System Administration": [
    PERMISSIONS.MANAGE_SYSTEM,
    PERMISSIONS.MANAGE_BRANCHES,
    PERMISSIONS.READ_BRANCHES,
    PERMISSIONS.MANAGE_COMPANY_SETTINGS,
    PERMISSIONS.MANAGE_FAHRSCHULE,
    PERMISSIONS.READ_FAHRSCHULE,
    PERMISSIONS.MANAGE_NOTIFICATIONS,
  ],
  "Data Retention": [
    PERMISSIONS.READ_RETENTION_CONFIGS,
    PERMISSIONS.UPDATE_RETENTION_CONFIGS,
    PERMISSIONS.READ_RETENTION_LOGS,
    PERMISSIONS.RUN_CLEANUP,
  ],
  Analytics: [
    PERMISSIONS.READ_ANALYTICS,
    PERMISSIONS.READ_FINANCIAL_ANALYTICS,
    PERMISSIONS.READ_OWN_ANALYTICS,
  ],
  Contacts: [
    PERMISSIONS.CREATE_CONTACTS,
    PERMISSIONS.READ_CONTACTS,
    PERMISSIONS.UPDATE_CONTACTS,
    PERMISSIONS.DELETE_CONTACTS,
    PERMISSIONS.MANAGE_CONTACTS,
  ],
  "Cost Estimates": [
    PERMISSIONS.CREATE_COST_ESTIMATE,
    PERMISSIONS.READ_COST_ESTIMATE,
    PERMISSIONS.UPDATE_COST_ESTIMATE,
    PERMISSIONS.DELETE_COST_ESTIMATE,
  ],
  "Leave Management": [PERMISSIONS.APPROVE_LEAVE_REQUESTS],
} as const;

// ============================================================================
// ROLES
// ============================================================================

export const ROLES = {
  SUPER_ADMIN: "SUPER_ADMIN",
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  OWNER: "OWNER",
  INSTRUCTOR: "INSTRUCTOR",
  STUDENT: "STUDENT",
  USER: "USER",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

// ============================================================================
// ROLE DEFINITIONS (for seeding)
// ============================================================================

export interface RoleDefinition {
  name: Role;
  description: string;
  isSystem: boolean;
  permissions: Permission[];
}

// All permissions for SUPER_ADMIN role - dynamically includes ALL permissions
// This ensures SUPER_ADMIN automatically gets any new permissions added to the system
const ALL_PERMISSIONS: Permission[] = Object.values(PERMISSIONS);

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    name: ROLES.SUPER_ADMIN,
    description: "Super-Administrator mit vollständigem Zugriff auf alle Systemfunktionen",
    isSystem: true,
    permissions: ALL_PERMISSIONS, // Has all permissions
  },
  {
    name: ROLES.ADMIN,
    description: "Administrator mit umfassenden Verwaltungsrechten",
    isSystem: true,
    permissions: [
      // User Management
      PERMISSIONS.CREATE_USERS,
      PERMISSIONS.READ_USERS,
      PERMISSIONS.UPDATE_USERS,
      PERMISSIONS.DELETE_USERS,
      PERMISSIONS.MANAGE_ROLES,
      // Student Management
      PERMISSIONS.CREATE_STUDENTS,
      PERMISSIONS.READ_STUDENTS,
      PERMISSIONS.UPDATE_STUDENTS,
      PERMISSIONS.DELETE_STUDENTS,
      // Instructor Management
      PERMISSIONS.CREATE_INSTRUCTORS,
      PERMISSIONS.READ_INSTRUCTORS,
      PERMISSIONS.UPDATE_INSTRUCTORS,
      PERMISSIONS.DELETE_INSTRUCTORS,
      // Lesson Management
      PERMISSIONS.TEACH_LESSONS,
      PERMISSIONS.BOOK_LESSONS,
      PERMISSIONS.CANCEL_LESSONS,
      PERMISSIONS.MANAGE_SCHEDULE,
      PERMISSIONS.MANAGE_BOOKINGS,
      // Document Management
      PERMISSIONS.CREATE_DOCUMENTS,
      PERMISSIONS.READ_DOCUMENTS,
      PERMISSIONS.UPDATE_DOCUMENTS,
      PERMISSIONS.DELETE_DOCUMENTS,
      PERMISSIONS.SIGN_DOCUMENTS,
      // Document Templates
      PERMISSIONS.CREATE_DOCUMENT_TEMPLATE,
      PERMISSIONS.READ_DOCUMENT_TEMPLATE,
      PERMISSIONS.UPDATE_DOCUMENT_TEMPLATE,
      PERMISSIONS.DELETE_DOCUMENT_TEMPLATE,
      // Student Documents
      PERMISSIONS.CREATE_STUDENT_DOCUMENT,
      PERMISSIONS.READ_STUDENT_DOCUMENT,
      PERMISSIONS.UPDATE_STUDENT_DOCUMENT,
      PERMISSIONS.DELETE_STUDENT_DOCUMENT,
      PERMISSIONS.GENERATE_DOCUMENT_QR,
      // Invoices
      PERMISSIONS.CREATE_INVOICES,
      PERMISSIONS.READ_INVOICES,
      PERMISSIONS.UPDATE_INVOICES,
      PERMISSIONS.DELETE_INVOICES,
      PERMISSIONS.MANAGE_PAYMENTS,
      // Financial Reports
      PERMISSIONS.READ_FINANCIAL_REPORTS,
      // Exams
      PERMISSIONS.SCHEDULE_EXAMS,
      PERMISSIONS.MANAGE_EXAM_RESULTS,
      // Vehicles
      PERMISSIONS.CREATE_VEHICLES,
      PERMISSIONS.READ_VEHICLES,
      PERMISSIONS.UPDATE_VEHICLES,
      PERMISSIONS.DELETE_VEHICLES,
      // Reports
      PERMISSIONS.CREATE_REPORTS,
      PERMISSIONS.READ_REPORTS,
      PERMISSIONS.UPDATE_REPORTS,
      PERMISSIONS.DELETE_REPORTS,
      // Audit Logs
      PERMISSIONS.READ_AUDIT_LOGS,
      // System (limited)
      PERMISSIONS.MANAGE_COMPANY_SETTINGS,
      PERMISSIONS.MANAGE_BRANCHES,
      PERMISSIONS.READ_BRANCHES,
      PERMISSIONS.MANAGE_FAHRSCHULE,
      PERMISSIONS.READ_FAHRSCHULE,
      PERMISSIONS.MANAGE_NOTIFICATIONS,
      // Data Retention
      PERMISSIONS.READ_RETENTION_CONFIGS,
      PERMISSIONS.UPDATE_RETENTION_CONFIGS,
      PERMISSIONS.READ_RETENTION_LOGS,
      PERMISSIONS.RUN_CLEANUP,
      // Analytics
      PERMISSIONS.READ_ANALYTICS,
      PERMISSIONS.READ_FINANCIAL_ANALYTICS,
      // Contacts
      PERMISSIONS.CREATE_CONTACTS,
      PERMISSIONS.READ_CONTACTS,
      PERMISSIONS.UPDATE_CONTACTS,
      PERMISSIONS.DELETE_CONTACTS,
      PERMISSIONS.MANAGE_CONTACTS,
      // Cost Estimates
      PERMISSIONS.CREATE_COST_ESTIMATE,
      PERMISSIONS.READ_COST_ESTIMATE,
      PERMISSIONS.UPDATE_COST_ESTIMATE,
      PERMISSIONS.DELETE_COST_ESTIMATE,
      // Leave Management
      PERMISSIONS.APPROVE_LEAVE_REQUESTS,
    ],
  },
  {
    name: ROLES.OWNER,
    description: "Inhaber mit Verwaltungsrechten für die eigene Fahrschule",
    isSystem: true,
    permissions: [
      // User Management (limited - can create/update but not delete or manage roles)
      PERMISSIONS.CREATE_USERS,
      PERMISSIONS.READ_USERS,
      PERMISSIONS.UPDATE_USERS,
      // Student Management
      PERMISSIONS.CREATE_STUDENTS,
      PERMISSIONS.READ_STUDENTS,
      PERMISSIONS.UPDATE_STUDENTS,
      PERMISSIONS.DELETE_STUDENTS,
      // Instructor Management
      PERMISSIONS.CREATE_INSTRUCTORS,
      PERMISSIONS.READ_INSTRUCTORS,
      PERMISSIONS.UPDATE_INSTRUCTORS,
      PERMISSIONS.DELETE_INSTRUCTORS,
      // Lesson Management
      PERMISSIONS.BOOK_LESSONS,
      PERMISSIONS.CANCEL_LESSONS,
      PERMISSIONS.MANAGE_SCHEDULE,
      PERMISSIONS.MANAGE_BOOKINGS,
      // Document Management
      PERMISSIONS.CREATE_DOCUMENTS,
      PERMISSIONS.READ_DOCUMENTS,
      PERMISSIONS.UPDATE_DOCUMENTS,
      PERMISSIONS.DELETE_DOCUMENTS,
      // Document Templates
      PERMISSIONS.CREATE_DOCUMENT_TEMPLATE,
      PERMISSIONS.READ_DOCUMENT_TEMPLATE,
      PERMISSIONS.UPDATE_DOCUMENT_TEMPLATE,
      PERMISSIONS.DELETE_DOCUMENT_TEMPLATE,
      // Student Documents
      PERMISSIONS.CREATE_STUDENT_DOCUMENT,
      PERMISSIONS.READ_STUDENT_DOCUMENT,
      PERMISSIONS.UPDATE_STUDENT_DOCUMENT,
      PERMISSIONS.DELETE_STUDENT_DOCUMENT,
      PERMISSIONS.GENERATE_DOCUMENT_QR,
      // Invoices
      PERMISSIONS.CREATE_INVOICES,
      PERMISSIONS.READ_INVOICES,
      PERMISSIONS.UPDATE_INVOICES,
      PERMISSIONS.DELETE_INVOICES,
      PERMISSIONS.MANAGE_PAYMENTS,
      // Financial Reports
      PERMISSIONS.READ_FINANCIAL_REPORTS,
      // Exams
      PERMISSIONS.SCHEDULE_EXAMS,
      PERMISSIONS.MANAGE_EXAM_RESULTS,
      // Vehicles
      PERMISSIONS.CREATE_VEHICLES,
      PERMISSIONS.READ_VEHICLES,
      PERMISSIONS.UPDATE_VEHICLES,
      PERMISSIONS.DELETE_VEHICLES,
      // Reports
      PERMISSIONS.CREATE_REPORTS,
      PERMISSIONS.READ_REPORTS,
      PERMISSIONS.UPDATE_REPORTS,
      PERMISSIONS.DELETE_REPORTS,
      // Company settings
      PERMISSIONS.MANAGE_COMPANY_SETTINGS,
      PERMISSIONS.MANAGE_BRANCHES,
      PERMISSIONS.READ_BRANCHES,
      PERMISSIONS.MANAGE_FAHRSCHULE,
      PERMISSIONS.READ_FAHRSCHULE,
      // Data Retention (read-only)
      PERMISSIONS.READ_RETENTION_CONFIGS,
      PERMISSIONS.READ_RETENTION_LOGS,
      // Analytics
      PERMISSIONS.READ_ANALYTICS,
      PERMISSIONS.READ_FINANCIAL_ANALYTICS,
      // Contacts
      PERMISSIONS.CREATE_CONTACTS,
      PERMISSIONS.READ_CONTACTS,
      PERMISSIONS.UPDATE_CONTACTS,
      PERMISSIONS.DELETE_CONTACTS,
      PERMISSIONS.MANAGE_CONTACTS,
      // Cost Estimates
      PERMISSIONS.CREATE_COST_ESTIMATE,
      PERMISSIONS.READ_COST_ESTIMATE,
      PERMISSIONS.UPDATE_COST_ESTIMATE,
      PERMISSIONS.DELETE_COST_ESTIMATE,
      // Leave Management
      PERMISSIONS.APPROVE_LEAVE_REQUESTS,
    ],
  },
  {
    name: ROLES.MANAGER,
    description: "Manager mit Verwaltungsrechten für Fahrlehrer und Schüler",
    isSystem: true,
    permissions: [
      // User Management (read only)
      PERMISSIONS.READ_USERS,
      // Student Management
      PERMISSIONS.CREATE_STUDENTS,
      PERMISSIONS.READ_STUDENTS,
      PERMISSIONS.UPDATE_STUDENTS,
      // Instructor Management (limited - can't delete)
      PERMISSIONS.CREATE_INSTRUCTORS,
      PERMISSIONS.READ_INSTRUCTORS,
      PERMISSIONS.UPDATE_INSTRUCTORS,
      // Lesson Management
      PERMISSIONS.BOOK_LESSONS,
      PERMISSIONS.CANCEL_LESSONS,
      PERMISSIONS.MANAGE_SCHEDULE,
      PERMISSIONS.MANAGE_BOOKINGS,
      // Document Management (limited)
      PERMISSIONS.CREATE_DOCUMENTS,
      PERMISSIONS.READ_DOCUMENTS,
      PERMISSIONS.UPDATE_DOCUMENTS,
      // Document Templates (read only)
      PERMISSIONS.READ_DOCUMENT_TEMPLATE,
      // Student Documents
      PERMISSIONS.CREATE_STUDENT_DOCUMENT,
      PERMISSIONS.READ_STUDENT_DOCUMENT,
      PERMISSIONS.UPDATE_STUDENT_DOCUMENT,
      PERMISSIONS.GENERATE_DOCUMENT_QR,
      // Invoices (read only)
      PERMISSIONS.READ_INVOICES,
      // Financial Reports
      PERMISSIONS.READ_FINANCIAL_REPORTS,
      // Exams
      PERMISSIONS.SCHEDULE_EXAMS,
      PERMISSIONS.MANAGE_EXAM_RESULTS,
      // Vehicles (read + update)
      PERMISSIONS.READ_VEHICLES,
      PERMISSIONS.UPDATE_VEHICLES,
      // Reports (read only)
      PERMISSIONS.READ_REPORTS,
      // Branches (read only)
      PERMISSIONS.READ_BRANCHES,
      // Fahrschule
      PERMISSIONS.READ_FAHRSCHULE,
      // Analytics
      PERMISSIONS.READ_ANALYTICS,
      // Contacts (limited - can create and read/update)
      PERMISSIONS.CREATE_CONTACTS,
      PERMISSIONS.READ_CONTACTS,
      PERMISSIONS.UPDATE_CONTACTS,
    ],
  },
  {
    name: ROLES.INSTRUCTOR,
    description: "Fahrlehrer mit Rechten zur Durchführung von Unterricht",
    isSystem: true,
    permissions: [
      // Student Management (read only)
      PERMISSIONS.READ_STUDENTS,
      // Instructor Management (read own data)
      PERMISSIONS.READ_INSTRUCTORS,
      // Lesson Management
      PERMISSIONS.TEACH_LESSONS,
      PERMISSIONS.MANAGE_SCHEDULE,
      PERMISSIONS.MANAGE_BOOKINGS,
      // Document Management (limited)
      PERMISSIONS.READ_DOCUMENTS,
      PERMISSIONS.SIGN_DOCUMENTS,
      // Document Templates (read only)
      PERMISSIONS.READ_DOCUMENT_TEMPLATE,
      // Student Documents (read only)
      PERMISSIONS.READ_STUDENT_DOCUMENT,
      // Vehicles (read + manage issues for issue reports, maintenance, availability)
      PERMISSIONS.READ_VEHICLES,
      PERMISSIONS.MANAGE_VEHICLE_ISSUES,
      // Fahrschule
      PERMISSIONS.READ_FAHRSCHULE,
      // Analytics (own data only)
      PERMISSIONS.READ_OWN_ANALYTICS,
      // Contacts (read only)
      PERMISSIONS.READ_CONTACTS,
    ],
  },
  {
    name: ROLES.STUDENT,
    description: "Fahrschüler mit Rechten zur Buchung und Einsicht eigener Daten",
    isSystem: true,
    permissions: [
      // Lesson Management (limited)
      PERMISSIONS.BOOK_LESSONS,
      PERMISSIONS.CANCEL_LESSONS,
      // Document Management (own documents)
      PERMISSIONS.READ_DOCUMENTS,
      PERMISSIONS.SIGN_DOCUMENTS,
      // Student Documents (read own)
      PERMISSIONS.READ_STUDENT_DOCUMENT,
      // Invoices (read own)
      PERMISSIONS.READ_INVOICES,
      // Fahrschule
      PERMISSIONS.READ_FAHRSCHULE,
    ],
  },
  {
    name: ROLES.USER,
    description: "Basisbenutzer mit minimalen Rechten",
    isSystem: true,
    permissions: [
      // Basic read access
      PERMISSIONS.READ_FAHRSCHULE,
    ],
  },
];

// ============================================================================
// PERMISSION DESCRIPTIONS (for UI display)
// ============================================================================

export const PERMISSION_DESCRIPTIONS: Record<Permission, string> = {
  // User Management
  [PERMISSIONS.CREATE_USERS]: "Neue Benutzer erstellen",
  [PERMISSIONS.READ_USERS]: "Benutzerinformationen anzeigen",
  [PERMISSIONS.UPDATE_USERS]: "Bestehende Benutzer bearbeiten",
  [PERMISSIONS.DELETE_USERS]: "Benutzer löschen",
  [PERMISSIONS.MANAGE_ROLES]: "Rollen und Berechtigungen verwalten",

  // Student Management
  [PERMISSIONS.CREATE_STUDENTS]: "Neue Schüler erstellen",
  [PERMISSIONS.READ_STUDENTS]: "Schülerdaten anzeigen",
  [PERMISSIONS.UPDATE_STUDENTS]: "Bestehende Schüler bearbeiten",
  [PERMISSIONS.DELETE_STUDENTS]: "Schüler löschen",

  // Instructor Management
  [PERMISSIONS.CREATE_INSTRUCTORS]: "Neue Fahrlehrer erstellen",
  [PERMISSIONS.READ_INSTRUCTORS]: "Fahrlehrerdaten anzeigen",
  [PERMISSIONS.UPDATE_INSTRUCTORS]: "Bestehende Fahrlehrer bearbeiten",
  [PERMISSIONS.DELETE_INSTRUCTORS]: "Fahrlehrer löschen",

  // Lesson Management
  [PERMISSIONS.TEACH_LESSONS]: "Fahrstunden durchführen",
  [PERMISSIONS.BOOK_LESSONS]: "Fahrstunden buchen",
  [PERMISSIONS.CANCEL_LESSONS]: "Fahrstunden stornieren",
  [PERMISSIONS.MANAGE_SCHEDULE]: "Terminplan verwalten",
  [PERMISSIONS.MANAGE_BOOKINGS]: "Buchungsanfragen und Angebote verwalten",

  // Document Management
  [PERMISSIONS.CREATE_DOCUMENTS]: "Neue Dokumente erstellen",
  [PERMISSIONS.READ_DOCUMENTS]: "Dokumente anzeigen",
  [PERMISSIONS.UPDATE_DOCUMENTS]: "Bestehende Dokumente bearbeiten",
  [PERMISSIONS.DELETE_DOCUMENTS]: "Dokumente löschen",
  [PERMISSIONS.SIGN_DOCUMENTS]: "Dokumente unterschreiben",

  // Document Templates
  [PERMISSIONS.CREATE_DOCUMENT_TEMPLATE]: "Dokumentvorlagen erstellen",
  [PERMISSIONS.READ_DOCUMENT_TEMPLATE]: "Dokumentvorlagen anzeigen",
  [PERMISSIONS.UPDATE_DOCUMENT_TEMPLATE]: "Dokumentvorlagen bearbeiten",
  [PERMISSIONS.DELETE_DOCUMENT_TEMPLATE]: "Dokumentvorlagen löschen",

  // Student Documents
  [PERMISSIONS.CREATE_STUDENT_DOCUMENT]: "Schülerdokumente erstellen",
  [PERMISSIONS.READ_STUDENT_DOCUMENT]: "Schülerdokumente anzeigen",
  [PERMISSIONS.UPDATE_STUDENT_DOCUMENT]: "Schülerdokumente bearbeiten",
  [PERMISSIONS.DELETE_STUDENT_DOCUMENT]: "Schülerdokumente löschen",
  [PERMISSIONS.GENERATE_DOCUMENT_QR]: "QR-Codes für Dokumentensignaturen erstellen",

  // Invoices
  [PERMISSIONS.CREATE_INVOICES]: "Neue Rechnungen erstellen",
  [PERMISSIONS.READ_INVOICES]: "Rechnungen anzeigen",
  [PERMISSIONS.UPDATE_INVOICES]: "Bestehende Rechnungen bearbeiten",
  [PERMISSIONS.DELETE_INVOICES]: "Rechnungen löschen",
  [PERMISSIONS.MANAGE_PAYMENTS]: "Zahlungen verwalten",

  // Financial Reports
  [PERMISSIONS.READ_FINANCIAL_REPORTS]: "Finanzberichte anzeigen",

  // Exams
  [PERMISSIONS.SCHEDULE_EXAMS]: "Prüfungen planen",
  [PERMISSIONS.MANAGE_EXAM_RESULTS]: "Prüfungsergebnisse verwalten",

  // Vehicles
  [PERMISSIONS.CREATE_VEHICLES]: "Neue Fahrzeuge erstellen",
  [PERMISSIONS.READ_VEHICLES]: "Fahrzeuge anzeigen",
  [PERMISSIONS.UPDATE_VEHICLES]: "Bestehende Fahrzeuge bearbeiten",
  [PERMISSIONS.DELETE_VEHICLES]: "Fahrzeuge löschen",
  [PERMISSIONS.MANAGE_VEHICLE_ISSUES]:
    "Fahrzeugprobleme melden, Wartung und Verfügbarkeit verwalten",

  // Reports
  [PERMISSIONS.CREATE_REPORTS]: "Neue Berichte erstellen",
  [PERMISSIONS.READ_REPORTS]: "Berichte anzeigen",
  [PERMISSIONS.UPDATE_REPORTS]: "Bestehende Berichte bearbeiten",
  [PERMISSIONS.DELETE_REPORTS]: "Berichte löschen",

  // Audit Logs
  [PERMISSIONS.READ_AUDIT_LOGS]: "Audit-Logs anzeigen",

  // System Administration
  [PERMISSIONS.MANAGE_SYSTEM]: "Systemeinstellungen verwalten",
  [PERMISSIONS.MANAGE_BRANCHES]: "Filialen verwalten",
  [PERMISSIONS.READ_BRANCHES]: "Filialen anzeigen",
  [PERMISSIONS.MANAGE_COMPANY_SETTINGS]: "Unternehmenseinstellungen verwalten",

  // Fahrschule
  [PERMISSIONS.MANAGE_FAHRSCHULE]: "Fahrschule verwalten",
  [PERMISSIONS.READ_FAHRSCHULE]: "Fahrschule anzeigen",

  // Notifications
  [PERMISSIONS.MANAGE_NOTIFICATIONS]: "Benachrichtigungen verwalten",

  // Data Retention
  [PERMISSIONS.READ_RETENTION_CONFIGS]: "Aufbewahrungsrichtlinien anzeigen",
  [PERMISSIONS.UPDATE_RETENTION_CONFIGS]: "Aufbewahrungsrichtlinien bearbeiten",
  [PERMISSIONS.READ_RETENTION_LOGS]: "Löschprotokolle anzeigen",
  [PERMISSIONS.RUN_CLEANUP]: "Datenbereinigung durchführen",

  // Analytics
  [PERMISSIONS.READ_ANALYTICS]: "Analysen und Berichte anzeigen",
  [PERMISSIONS.READ_FINANCIAL_ANALYTICS]: "Finanzanalysen anzeigen",
  [PERMISSIONS.READ_OWN_ANALYTICS]: "Eigene Analysen anzeigen",

  // Contacts
  [PERMISSIONS.CREATE_CONTACTS]: "Neue Kontakte erstellen",
  [PERMISSIONS.READ_CONTACTS]: "Kontakte anzeigen",
  [PERMISSIONS.UPDATE_CONTACTS]: "Bestehende Kontakte bearbeiten",
  [PERMISSIONS.DELETE_CONTACTS]: "Kontakte löschen",
  [PERMISSIONS.MANAGE_CONTACTS]: "Kontakteinstellungen verwalten",

  // Cost Estimates
  [PERMISSIONS.CREATE_COST_ESTIMATE]: "Kostenvoranschläge erstellen",
  [PERMISSIONS.READ_COST_ESTIMATE]: "Kostenvoranschläge anzeigen",
  [PERMISSIONS.UPDATE_COST_ESTIMATE]: "Kostenvoranschläge bearbeiten",
  [PERMISSIONS.DELETE_COST_ESTIMATE]: "Kostenvoranschläge löschen",

  // Instructor Mobile Access
  [PERMISSIONS.MANAGE_INSTRUCTOR_MOBILE_ACCESS]: "Mobile Einstellungen der Fahrlehrer verwalten",

  // Leave Management
  [PERMISSIONS.APPROVE_LEAVE_REQUESTS]: "Urlaubsanträge genehmigen oder ablehnen",
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Get category for a permission
 */
export function getPermissionCategory(permission: Permission): string | null {
  for (const [category, permissions] of Object.entries(PERMISSION_CATEGORIES)) {
    if ((permissions as readonly Permission[]).includes(permission)) {
      return category;
    }
  }
  return null;
}

/**
 * Get all permissions for a role
 */
export function getRolePermissions(role: Role): Permission[] {
  const definition = ROLE_DEFINITIONS.find(r => r.name === role);
  return definition?.permissions || [];
}

/**
 * Check if a role has a specific permission
 */
export function roleHasPermission(role: Role, permission: Permission): boolean {
  return getRolePermissions(role).includes(permission);
}

/**
 * Get all system roles
 */
export function getSystemRoles(): RoleDefinition[] {
  return ROLE_DEFINITIONS.filter(r => r.isSystem);
}

/**
 * Check if multiple roles collectively have a permission
 */
export function rolesHavePermission(roles: Role[], permission: Permission): boolean {
  return roles.some(role => roleHasPermission(role, permission));
}

/**
 * Get all permissions
 */
export function getAllPermissions(): Permission[] {
  return Object.values(PERMISSIONS);
}
