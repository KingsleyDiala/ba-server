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
 */

// ============================================================================
// PERMISSIONS
// ============================================================================

export const PERMISSIONS = {
  // User Management
  READ_USERS: "READ_USERS",
  WRITE_USERS: "WRITE_USERS",
  DELETE_USERS: "DELETE_USERS",
  MANAGE_ROLES: "MANAGE_ROLES",

  // Student Management
  READ_STUDENTS: "READ_STUDENTS",
  WRITE_STUDENTS: "WRITE_STUDENTS",
  DELETE_STUDENTS: "DELETE_STUDENTS",

  // Instructor Management
  READ_INSTRUCTORS: "READ_INSTRUCTORS",
  WRITE_INSTRUCTORS: "WRITE_INSTRUCTORS",
  DELETE_INSTRUCTORS: "DELETE_INSTRUCTORS",

  // Lesson Management
  TEACH_LESSONS: "TEACH_LESSONS",
  BOOK_LESSONS: "BOOK_LESSONS",
  CANCEL_LESSONS: "CANCEL_LESSONS",
  MANAGE_SCHEDULE: "MANAGE_SCHEDULE",

  // Document Management
  READ_DOCUMENTS: "READ_DOCUMENTS",
  CREATE_DOCUMENTS: "CREATE_DOCUMENTS",
  SIGN_DOCUMENTS: "SIGN_DOCUMENTS",
  MANAGE_TEMPLATES: "MANAGE_TEMPLATES",

  // Document Templates (granular)
  CREATE_DOCUMENT_TEMPLATE: "CREATE_DOCUMENT_TEMPLATE",
  READ_DOCUMENT_TEMPLATE: "READ_DOCUMENT_TEMPLATE",
  UPDATE_DOCUMENT_TEMPLATE: "UPDATE_DOCUMENT_TEMPLATE",
  DELETE_DOCUMENT_TEMPLATE: "DELETE_DOCUMENT_TEMPLATE",

  // Student Documents (granular)
  CREATE_STUDENT_DOCUMENT: "CREATE_STUDENT_DOCUMENT",
  READ_STUDENT_DOCUMENT: "READ_STUDENT_DOCUMENT",
  UPDATE_STUDENT_DOCUMENT: "UPDATE_STUDENT_DOCUMENT",

  // Financial
  READ_INVOICES: "READ_INVOICES",
  CREATE_INVOICES: "CREATE_INVOICES",
  MANAGE_PAYMENTS: "MANAGE_PAYMENTS",
  VIEW_FINANCIAL_REPORTS: "VIEW_FINANCIAL_REPORTS",

  // Exams
  SCHEDULE_EXAMS: "SCHEDULE_EXAMS",
  MANAGE_EXAM_RESULTS: "MANAGE_EXAM_RESULTS",

  // Vehicles
  READ_VEHICLES: "READ_VEHICLES",
  MANAGE_VEHICLES: "MANAGE_VEHICLES",

  // Reports
  READ_REPORTS: "READ_REPORTS",
  CREATE_REPORTS: "CREATE_REPORTS",

  // System Administration
  MANAGE_SYSTEM: "MANAGE_SYSTEM",
  MANAGE_BRANCHES: "MANAGE_BRANCHES",
  VIEW_AUDIT_LOGS: "VIEW_AUDIT_LOGS",
  MANAGE_COMPANY_SETTINGS: "MANAGE_COMPANY_SETTINGS",

  // Fahrschule specific
  MANAGE_FAHRSCHULE: "MANAGE_FAHRSCHULE",
  VIEW_FAHRSCHULE: "VIEW_FAHRSCHULE",

  // Notifications
  MANAGE_NOTIFICATIONS: "MANAGE_NOTIFICATIONS",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

// ============================================================================
// PERMISSION CATEGORIES (for UI grouping)
// ============================================================================

export const PERMISSION_CATEGORIES = {
  "User Management": [
    PERMISSIONS.READ_USERS,
    PERMISSIONS.WRITE_USERS,
    PERMISSIONS.DELETE_USERS,
    PERMISSIONS.MANAGE_ROLES,
  ],
  "Student Management": [
    PERMISSIONS.READ_STUDENTS,
    PERMISSIONS.WRITE_STUDENTS,
    PERMISSIONS.DELETE_STUDENTS,
  ],
  "Instructor Management": [
    PERMISSIONS.READ_INSTRUCTORS,
    PERMISSIONS.WRITE_INSTRUCTORS,
    PERMISSIONS.DELETE_INSTRUCTORS,
  ],
  "Lesson Management": [
    PERMISSIONS.TEACH_LESSONS,
    PERMISSIONS.BOOK_LESSONS,
    PERMISSIONS.CANCEL_LESSONS,
    PERMISSIONS.MANAGE_SCHEDULE,
  ],
  "Document Management": [
    PERMISSIONS.READ_DOCUMENTS,
    PERMISSIONS.CREATE_DOCUMENTS,
    PERMISSIONS.SIGN_DOCUMENTS,
    PERMISSIONS.MANAGE_TEMPLATES,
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
  ],
  Financial: [
    PERMISSIONS.READ_INVOICES,
    PERMISSIONS.CREATE_INVOICES,
    PERMISSIONS.MANAGE_PAYMENTS,
    PERMISSIONS.VIEW_FINANCIAL_REPORTS,
  ],
  Exams: [PERMISSIONS.SCHEDULE_EXAMS, PERMISSIONS.MANAGE_EXAM_RESULTS],
  Vehicles: [PERMISSIONS.READ_VEHICLES, PERMISSIONS.MANAGE_VEHICLES],
  Reports: [PERMISSIONS.READ_REPORTS, PERMISSIONS.CREATE_REPORTS],
  "System Administration": [
    PERMISSIONS.MANAGE_SYSTEM,
    PERMISSIONS.MANAGE_BRANCHES,
    PERMISSIONS.VIEW_AUDIT_LOGS,
    PERMISSIONS.MANAGE_COMPANY_SETTINGS,
    PERMISSIONS.MANAGE_FAHRSCHULE,
    PERMISSIONS.VIEW_FAHRSCHULE,
    PERMISSIONS.MANAGE_NOTIFICATIONS,
  ],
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

// All permissions for convenience
const ALL_PERMISSIONS = Object.values(PERMISSIONS);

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
      PERMISSIONS.READ_USERS,
      PERMISSIONS.WRITE_USERS,
      PERMISSIONS.DELETE_USERS,
      PERMISSIONS.MANAGE_ROLES,
      // Student Management
      PERMISSIONS.READ_STUDENTS,
      PERMISSIONS.WRITE_STUDENTS,
      PERMISSIONS.DELETE_STUDENTS,
      // Instructor Management
      PERMISSIONS.READ_INSTRUCTORS,
      PERMISSIONS.WRITE_INSTRUCTORS,
      PERMISSIONS.DELETE_INSTRUCTORS,
      // Lesson Management
      PERMISSIONS.TEACH_LESSONS,
      PERMISSIONS.BOOK_LESSONS,
      PERMISSIONS.CANCEL_LESSONS,
      PERMISSIONS.MANAGE_SCHEDULE,
      // Document Management
      PERMISSIONS.READ_DOCUMENTS,
      PERMISSIONS.CREATE_DOCUMENTS,
      PERMISSIONS.SIGN_DOCUMENTS,
      PERMISSIONS.MANAGE_TEMPLATES,
      PERMISSIONS.CREATE_DOCUMENT_TEMPLATE,
      PERMISSIONS.READ_DOCUMENT_TEMPLATE,
      PERMISSIONS.UPDATE_DOCUMENT_TEMPLATE,
      PERMISSIONS.DELETE_DOCUMENT_TEMPLATE,
      PERMISSIONS.CREATE_STUDENT_DOCUMENT,
      PERMISSIONS.READ_STUDENT_DOCUMENT,
      PERMISSIONS.UPDATE_STUDENT_DOCUMENT,
      // Financial
      PERMISSIONS.READ_INVOICES,
      PERMISSIONS.CREATE_INVOICES,
      PERMISSIONS.MANAGE_PAYMENTS,
      PERMISSIONS.VIEW_FINANCIAL_REPORTS,
      // Exams
      PERMISSIONS.SCHEDULE_EXAMS,
      PERMISSIONS.MANAGE_EXAM_RESULTS,
      // Vehicles
      PERMISSIONS.READ_VEHICLES,
      PERMISSIONS.MANAGE_VEHICLES,
      // Reports
      PERMISSIONS.READ_REPORTS,
      PERMISSIONS.CREATE_REPORTS,
      // System (limited)
      PERMISSIONS.VIEW_AUDIT_LOGS,
      PERMISSIONS.MANAGE_COMPANY_SETTINGS,
      PERMISSIONS.MANAGE_FAHRSCHULE,
      PERMISSIONS.VIEW_FAHRSCHULE,
      PERMISSIONS.MANAGE_NOTIFICATIONS,
    ],
  },
  {
    name: ROLES.OWNER,
    description: "Inhaber mit Verwaltungsrechten für die eigene Fahrschule",
    isSystem: true,
    permissions: [
      // User Management (limited)
      PERMISSIONS.READ_USERS,
      PERMISSIONS.WRITE_USERS,
      // Student Management
      PERMISSIONS.READ_STUDENTS,
      PERMISSIONS.WRITE_STUDENTS,
      PERMISSIONS.DELETE_STUDENTS,
      // Instructor Management
      PERMISSIONS.READ_INSTRUCTORS,
      PERMISSIONS.WRITE_INSTRUCTORS,
      PERMISSIONS.DELETE_INSTRUCTORS,
      // Lesson Management
      PERMISSIONS.BOOK_LESSONS,
      PERMISSIONS.CANCEL_LESSONS,
      PERMISSIONS.MANAGE_SCHEDULE,
      // Document Management
      PERMISSIONS.READ_DOCUMENTS,
      PERMISSIONS.CREATE_DOCUMENTS,
      PERMISSIONS.MANAGE_TEMPLATES,
      PERMISSIONS.CREATE_DOCUMENT_TEMPLATE,
      PERMISSIONS.READ_DOCUMENT_TEMPLATE,
      PERMISSIONS.UPDATE_DOCUMENT_TEMPLATE,
      PERMISSIONS.DELETE_DOCUMENT_TEMPLATE,
      PERMISSIONS.CREATE_STUDENT_DOCUMENT,
      PERMISSIONS.READ_STUDENT_DOCUMENT,
      PERMISSIONS.UPDATE_STUDENT_DOCUMENT,
      // Financial
      PERMISSIONS.READ_INVOICES,
      PERMISSIONS.CREATE_INVOICES,
      PERMISSIONS.MANAGE_PAYMENTS,
      PERMISSIONS.VIEW_FINANCIAL_REPORTS,
      // Exams
      PERMISSIONS.SCHEDULE_EXAMS,
      PERMISSIONS.MANAGE_EXAM_RESULTS,
      // Vehicles
      PERMISSIONS.READ_VEHICLES,
      PERMISSIONS.MANAGE_VEHICLES,
      // Reports
      PERMISSIONS.READ_REPORTS,
      PERMISSIONS.CREATE_REPORTS,
      // Company settings
      PERMISSIONS.MANAGE_COMPANY_SETTINGS,
      PERMISSIONS.MANAGE_FAHRSCHULE,
      PERMISSIONS.VIEW_FAHRSCHULE,
    ],
  },
  {
    name: ROLES.MANAGER,
    description: "Manager mit Verwaltungsrechten für Fahrlehrer und Schüler",
    isSystem: true,
    permissions: [
      // User Management (limited)
      PERMISSIONS.READ_USERS,
      // Student Management
      PERMISSIONS.READ_STUDENTS,
      PERMISSIONS.WRITE_STUDENTS,
      // Instructor Management
      PERMISSIONS.READ_INSTRUCTORS,
      PERMISSIONS.WRITE_INSTRUCTORS,
      // Lesson Management
      PERMISSIONS.BOOK_LESSONS,
      PERMISSIONS.CANCEL_LESSONS,
      PERMISSIONS.MANAGE_SCHEDULE,
      // Document Management
      PERMISSIONS.READ_DOCUMENTS,
      PERMISSIONS.CREATE_DOCUMENTS,
      PERMISSIONS.READ_DOCUMENT_TEMPLATE,
      PERMISSIONS.CREATE_STUDENT_DOCUMENT,
      PERMISSIONS.READ_STUDENT_DOCUMENT,
      PERMISSIONS.UPDATE_STUDENT_DOCUMENT,
      // Financial (read-only)
      PERMISSIONS.READ_INVOICES,
      PERMISSIONS.VIEW_FINANCIAL_REPORTS,
      // Exams
      PERMISSIONS.SCHEDULE_EXAMS,
      PERMISSIONS.MANAGE_EXAM_RESULTS,
      // Vehicles
      PERMISSIONS.READ_VEHICLES,
      // Reports
      PERMISSIONS.READ_REPORTS,
      // Fahrschule
      PERMISSIONS.VIEW_FAHRSCHULE,
    ],
  },
  {
    name: ROLES.INSTRUCTOR,
    description: "Fahrlehrer mit Rechten zur Durchführung von Unterricht",
    isSystem: true,
    permissions: [
      // Student Management (limited)
      PERMISSIONS.READ_STUDENTS,
      // Instructor Management (own data)
      PERMISSIONS.READ_INSTRUCTORS,
      // Lesson Management
      PERMISSIONS.TEACH_LESSONS,
      PERMISSIONS.MANAGE_SCHEDULE,
      // Document Management (limited)
      PERMISSIONS.READ_DOCUMENTS,
      PERMISSIONS.SIGN_DOCUMENTS,
      PERMISSIONS.READ_DOCUMENT_TEMPLATE,
      PERMISSIONS.READ_STUDENT_DOCUMENT,
      // Vehicles
      PERMISSIONS.READ_VEHICLES,
      // Fahrschule
      PERMISSIONS.VIEW_FAHRSCHULE,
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
      PERMISSIONS.READ_STUDENT_DOCUMENT,
      // Financial (own invoices)
      PERMISSIONS.READ_INVOICES,
      // Fahrschule
      PERMISSIONS.VIEW_FAHRSCHULE,
    ],
  },
  {
    name: ROLES.USER,
    description: "Basisbenutzer mit minimalen Rechten",
    isSystem: true,
    permissions: [
      // Basic read access
      PERMISSIONS.VIEW_FAHRSCHULE,
    ],
  },
];

// ============================================================================
// PERMISSION DESCRIPTIONS (for UI display)
// ============================================================================

export const PERMISSION_DESCRIPTIONS: Record<Permission, string> = {
  // User Management
  [PERMISSIONS.READ_USERS]: "Benutzerinformationen anzeigen",
  [PERMISSIONS.WRITE_USERS]: "Benutzer erstellen und bearbeiten",
  [PERMISSIONS.DELETE_USERS]: "Benutzer löschen",
  [PERMISSIONS.MANAGE_ROLES]: "Rollen und Berechtigungen verwalten",

  // Student Management
  [PERMISSIONS.READ_STUDENTS]: "Schülerdaten anzeigen",
  [PERMISSIONS.WRITE_STUDENTS]: "Schüler erstellen und bearbeiten",
  [PERMISSIONS.DELETE_STUDENTS]: "Schüler löschen",

  // Instructor Management
  [PERMISSIONS.READ_INSTRUCTORS]: "Fahrlehrerdaten anzeigen",
  [PERMISSIONS.WRITE_INSTRUCTORS]: "Fahrlehrer erstellen und bearbeiten",
  [PERMISSIONS.DELETE_INSTRUCTORS]: "Fahrlehrer löschen",

  // Lesson Management
  [PERMISSIONS.TEACH_LESSONS]: "Fahrstunden durchführen",
  [PERMISSIONS.BOOK_LESSONS]: "Fahrstunden buchen",
  [PERMISSIONS.CANCEL_LESSONS]: "Fahrstunden stornieren",
  [PERMISSIONS.MANAGE_SCHEDULE]: "Terminplan verwalten",

  // Document Management
  [PERMISSIONS.READ_DOCUMENTS]: "Dokumente anzeigen",
  [PERMISSIONS.CREATE_DOCUMENTS]: "Dokumente erstellen",
  [PERMISSIONS.SIGN_DOCUMENTS]: "Dokumente unterschreiben",
  [PERMISSIONS.MANAGE_TEMPLATES]: "Dokumentvorlagen verwalten",

  // Document Templates
  [PERMISSIONS.CREATE_DOCUMENT_TEMPLATE]: "Dokumentvorlagen erstellen",
  [PERMISSIONS.READ_DOCUMENT_TEMPLATE]: "Dokumentvorlagen anzeigen",
  [PERMISSIONS.UPDATE_DOCUMENT_TEMPLATE]: "Dokumentvorlagen bearbeiten",
  [PERMISSIONS.DELETE_DOCUMENT_TEMPLATE]: "Dokumentvorlagen löschen",

  // Student Documents
  [PERMISSIONS.CREATE_STUDENT_DOCUMENT]: "Schülerdokumente erstellen",
  [PERMISSIONS.READ_STUDENT_DOCUMENT]: "Schülerdokumente anzeigen",
  [PERMISSIONS.UPDATE_STUDENT_DOCUMENT]: "Schülerdokumente bearbeiten",

  // Financial
  [PERMISSIONS.READ_INVOICES]: "Rechnungen anzeigen",
  [PERMISSIONS.CREATE_INVOICES]: "Rechnungen erstellen",
  [PERMISSIONS.MANAGE_PAYMENTS]: "Zahlungen verwalten",
  [PERMISSIONS.VIEW_FINANCIAL_REPORTS]: "Finanzberichte anzeigen",

  // Exams
  [PERMISSIONS.SCHEDULE_EXAMS]: "Prüfungen planen",
  [PERMISSIONS.MANAGE_EXAM_RESULTS]: "Prüfungsergebnisse verwalten",

  // Vehicles
  [PERMISSIONS.READ_VEHICLES]: "Fahrzeuge anzeigen",
  [PERMISSIONS.MANAGE_VEHICLES]: "Fahrzeuge verwalten",

  // Reports
  [PERMISSIONS.READ_REPORTS]: "Berichte anzeigen",
  [PERMISSIONS.CREATE_REPORTS]: "Berichte erstellen",

  // System Administration
  [PERMISSIONS.MANAGE_SYSTEM]: "Systemeinstellungen verwalten",
  [PERMISSIONS.MANAGE_BRANCHES]: "Filialen verwalten",
  [PERMISSIONS.VIEW_AUDIT_LOGS]: "Audit-Logs anzeigen",
  [PERMISSIONS.MANAGE_COMPANY_SETTINGS]: "Unternehmenseinstellungen verwalten",
  [PERMISSIONS.MANAGE_FAHRSCHULE]: "Fahrschule verwalten",
  [PERMISSIONS.VIEW_FAHRSCHULE]: "Fahrschule anzeigen",
  [PERMISSIONS.MANAGE_NOTIFICATIONS]: "Benachrichtigungen verwalten",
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
