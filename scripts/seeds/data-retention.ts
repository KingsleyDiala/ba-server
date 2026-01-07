import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface RetentionConfigSeed {
  entity_name: string;
  display_name: string;
  category: "user" | "financial" | "operational" | "audit";
  soft_delete_days: number;
  min_retention_days: number;
  allow_hard_delete: boolean;
  requires_anonymization: boolean;
  legal_basis?: string;
  delete_permission?: string;
}

const DATA_RETENTION_CONFIGS: RetentionConfigSeed[] = [
  // User entities
  {
    entity_name: "User",
    display_name: "Users",
    category: "user",
    soft_delete_days: 90,
    min_retention_days: 0,
    allow_hard_delete: true,
    requires_anonymization: true,
    legal_basis: "GDPR Art. 17 - Right to erasure",
    delete_permission: "users:delete",
  },
  {
    entity_name: "Account",
    display_name: "Accounts",
    category: "user",
    soft_delete_days: 90,
    min_retention_days: 0,
    allow_hard_delete: false,
    requires_anonymization: false,
    delete_permission: "users:delete",
  },
  {
    entity_name: "Student",
    display_name: "Students",
    category: "user",
    soft_delete_days: 90,
    min_retention_days: 3650, // 10 years - German driving school law
    allow_hard_delete: false,
    requires_anonymization: true,
    legal_basis: "FahsechG § 48 - Fahrschülerausbildung Aufbewahrung (10 Jahre)",
    delete_permission: "students:delete",
  },
  {
    entity_name: "DrivingInstructor",
    display_name: "Driving Instructors",
    category: "user",
    soft_delete_days: 90,
    min_retention_days: 3650, // 10 years - Employment records
    allow_hard_delete: false,
    requires_anonymization: true,
    legal_basis: "German employment law - personnel records (10 Jahre)",
    delete_permission: "instructors:delete",
  },

  // Financial entities
  {
    entity_name: "TrainingInvoice",
    display_name: "Training Invoices",
    category: "financial",
    soft_delete_days: 90,
    min_retention_days: 3650, // 10 years - Tax law
    allow_hard_delete: false,
    requires_anonymization: false,
    legal_basis: "AO § 147 - Ordnungsvorschriften für Buchführung (10 Jahre)",
  },
  {
    entity_name: "CreditTransaction",
    display_name: "Credit Transactions",
    category: "financial",
    soft_delete_days: 90,
    min_retention_days: 3650, // 10 years - Financial records
    allow_hard_delete: false,
    requires_anonymization: false,
    legal_basis: "HGB § 257 - Aufbewahrung von Unterlagen (10 Jahre)",
  },
  {
    entity_name: "Payment",
    display_name: "Payments",
    category: "financial",
    soft_delete_days: 90,
    min_retention_days: 3650, // 10 years
    allow_hard_delete: false,
    requires_anonymization: false,
    legal_basis: "AO § 147 - Ordnungsvorschriften für Buchführung (10 Jahre)",
  },

  // Operational entities
  {
    entity_name: "TrainingAppointment",
    display_name: "Training Appointments",
    category: "operational",
    soft_delete_days: 60,
    min_retention_days: 365, // 1 year
    allow_hard_delete: false,
    requires_anonymization: false,
    delete_permission: "appointments:delete",
  },
  {
    entity_name: "Lesson",
    display_name: "Lessons",
    category: "operational",
    soft_delete_days: 60,
    min_retention_days: 3650, // 10 years - Part of training records
    allow_hard_delete: false,
    requires_anonymization: false,
    legal_basis: "FahsechG § 48 - Fahrschülerausbildung Aufbewahrung",
    delete_permission: "lessons:delete",
  },
  {
    entity_name: "BookingRequest",
    display_name: "Booking Requests",
    category: "operational",
    soft_delete_days: 60,
    min_retention_days: 365, // 1 year
    allow_hard_delete: false,
    requires_anonymization: false,
  },
  {
    entity_name: "LessonOffer",
    display_name: "Lesson Offers",
    category: "operational",
    soft_delete_days: 30,
    min_retention_days: 90,
    allow_hard_delete: true, // Ephemeral data
    requires_anonymization: false,
  },

  // Audit entities
  {
    entity_name: "AuditLog",
    display_name: "Audit Logs",
    category: "audit",
    soft_delete_days: 365,
    min_retention_days: 2555, // 7 years - Compliance audit
    allow_hard_delete: false,
    requires_anonymization: false,
    legal_basis: "GDPR Art. 30 - Records of processing activities",
  },
  {
    entity_name: "LoginLog",
    display_name: "Login Logs",
    category: "audit",
    soft_delete_days: 30,
    min_retention_days: 90,
    allow_hard_delete: true, // Security logs can be purged
    requires_anonymization: false,
  },
  {
    entity_name: "Session",
    display_name: "Sessions",
    category: "audit",
    soft_delete_days: 7,
    min_retention_days: 30,
    allow_hard_delete: true, // Ephemeral data
    requires_anonymization: false,
  },

  // Additional operational entities
  {
    entity_name: "Vehicle",
    display_name: "Vehicles",
    category: "operational",
    soft_delete_days: 90,
    min_retention_days: 365,
    allow_hard_delete: false,
    requires_anonymization: false,
    delete_permission: "vehicles:delete",
  },
  {
    entity_name: "Branch",
    display_name: "Branches",
    category: "operational",
    soft_delete_days: 90,
    min_retention_days: 365,
    allow_hard_delete: false,
    requires_anonymization: false,
  },
  {
    entity_name: "Role",
    display_name: "Roles",
    category: "user",
    soft_delete_days: 90,
    min_retention_days: 0,
    allow_hard_delete: false, // Always soft delete (may have historical assignments)
    requires_anonymization: false,
    delete_permission: "roles:delete",
  },
];

export async function seedDataRetentionConfigs() {
  console.log("🌱 Seeding data retention configurations...");

  let created = 0;
  let updated = 0;

  for (const config of DATA_RETENTION_CONFIGS) {
    const existing = await prisma.dataRetentionConfig.findUnique({
      where: { entity_name: config.entity_name },
    });

    if (existing) {
      // Update existing config (preserve admin customizations for soft_delete_days)
      await prisma.dataRetentionConfig.update({
        where: { id: existing.id },
        data: {
          display_name: config.display_name,
          category: config.category,
          // Don't override soft_delete_days if admin customized it
          min_retention_days: config.min_retention_days,
          allow_hard_delete: config.allow_hard_delete,
          requires_anonymization: config.requires_anonymization,
          legal_basis: config.legal_basis,
          delete_permission: config.delete_permission,
        },
      });
      updated++;
    } else {
      // Create new config
      await prisma.dataRetentionConfig.create({
        data: {
          entity_name: config.entity_name,
          display_name: config.display_name,
          category: config.category,
          soft_delete_days: config.soft_delete_days,
          min_retention_days: config.min_retention_days,
          allow_hard_delete: config.allow_hard_delete,
          requires_anonymization: config.requires_anonymization,
          legal_basis: config.legal_basis,
          delete_permission: config.delete_permission,
        },
      });
      created++;
    }
  }

  console.log(`✅ Data retention configs: ${created} created, ${updated} updated.`);
}
