/**
 * Data Export Service
 * Generates GDPR-compliant data exports for users (Articles 15 & 20).
 * Collects all personal data and sends it as a JSON attachment via email.
 */

import prisma from "../../../prismaClient.js";
import { sendEmail, getEmailCompanyData } from "../../../templates/email/email-service.js";
import { logger } from "../../../utils/logger.js";
import { format } from "date-fns";
import { de } from "date-fns/locale";

/**
 * Rate limit check: 1 export per 24 hours per account
 */
export async function canRequestExport(accountId: string): Promise<{
  allowed: boolean;
  nextAvailableAt: string | null;
}> {
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const recentExport = await prisma.auditLog.findFirst({
    where: {
      account_id: accountId,
      action: "DATA_EXPORT_REQUESTED",
      created_at: { gte: twentyFourHoursAgo },
    },
    orderBy: { created_at: "desc" },
    select: { created_at: true },
  });

  if (recentExport) {
    const nextAvailable = new Date(recentExport.created_at.getTime() + 24 * 60 * 60 * 1000);
    return {
      allowed: false,
      nextAvailableAt: nextAvailable.toISOString(),
    };
  }

  return { allowed: true, nextAvailableAt: null };
}

/**
 * Generate a complete data export for an account
 */
export async function generateDataExport(accountId: string): Promise<Record<string, unknown>> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      email: true,
      entity_type: true,
      entity_id: true,
      is_active: true,
      email_verified: true,
      email_verified_at: true,
      two_factor_enabled: true,
      two_factor_method: true,
      last_login_at: true,
      created_at: true,
      updated_at: true,
    },
  });

  if (!account) {
    throw new Error("Account not found");
  }

  const exportData: Record<string, unknown> = {
    exportDate: new Date().toISOString(),
    exportType: "GDPR_DATA_EXPORT",
    account: {
      email: account.email,
      entityType: account.entity_type,
      isActive: account.is_active,
      emailVerified: account.email_verified,
      emailVerifiedAt: account.email_verified_at,
      twoFactorEnabled: account.two_factor_enabled,
      twoFactorMethod: account.two_factor_method,
      lastLoginAt: account.last_login_at,
      createdAt: account.created_at,
      updatedAt: account.updated_at,
    },
  };

  // Export entity-specific data
  if (account.entity_type === "STUDENT" && account.entity_id) {
    exportData.student = await exportStudentData(account.entity_id);
  } else if (account.entity_type === "INSTRUCTOR" && account.entity_id) {
    exportData.instructor = await exportInstructorData(account.entity_id);
  }

  // Export audit logs (login history, actions)
  exportData.auditLogs = await exportAuditLogs(accountId);

  return exportData;
}

async function exportStudentData(studentId: string): Promise<Record<string, unknown>> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      middle_name: true,
      email: true,
      telephone: true,
      address: true,
      city: true,
      postcode: true,
      birthday: true,
      gender: true,
      salutation: true,
      balance: true,
      paid: true,
      created_at: true,
      registered_at: true,
      updated_at: true,
    },
  });

  if (!student) {
    return {};
  }

  // Get lessons
  const lessons = await prisma.lesson.findMany({
    where: {
      training_course: { students: { some: { id: studentId } } },
      deleted_at: null,
    },
    select: {
      id: true,
      start: true,
      end: true,
      status: true,
      description: true,
      created_at: true,
    },
    orderBy: { start: "desc" },
    take: 500,
  });

  // Get invoices
  const invoices = await prisma.trainingInvoice.findMany({
    where: {
      student_id: studentId,
      deleted_at: null,
    },
    select: {
      id: true,
      invoice_number_formatted: true,
      issue_date: true,
      due_date: true,
      status: true,
      total_amount: true,
      amount_paid: true,
      balance_due: true,
      created_at: true,
    },
    orderBy: { issue_date: "desc" },
    take: 500,
  });

  // Get payment records
  const payments = await prisma.paymentRecord.findMany({
    where: {
      student_id: studentId,
      status: { not: "VOIDED" },
    },
    select: {
      id: true,
      payment_number: true,
      total_amount: true,
      status: true,
      created_at: true,
    },
    orderBy: { created_at: "desc" },
    take: 500,
  });

  // Get booking requests
  const bookingRequests = await prisma.bookingRequest.findMany({
    where: {
      student_id: studentId,
      deleted_at: null,
    },
    select: {
      id: true,
      lesson_type: true,
      requested_start: true,
      requested_end: true,
      status: true,
      pickup_location: true,
      notes: true,
      created_at: true,
    },
    orderBy: { created_at: "desc" },
    take: 500,
  });

  return {
    personalInfo: student,
    lessons,
    invoices,
    payments,
    bookingRequests,
  };
}

async function exportInstructorData(instructorId: string): Promise<Record<string, unknown>> {
  const instructor = await prisma.drivingInstructor.findUnique({
    where: { id: instructorId },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      middle_name: true,
      email: true,
      telephone: true,
      address: true,
      city: true,
      postcode: true,
      birthday: true,
      gender: true,
      salutation: true,
      training_classes: true,
      active_since: true,
      status: true,
      created_at: true,
      updated_at: true,
    },
  });

  if (!instructor) {
    return {};
  }

  // Get lessons taught
  const lessons = await prisma.lesson.findMany({
    where: {
      instructor_id: instructorId,
      deleted_at: null,
    },
    select: {
      id: true,
      start: true,
      end: true,
      status: true,
      description: true,
      created_at: true,
    },
    orderBy: { start: "desc" },
    take: 500,
  });

  // Get booking requests received
  const bookingRequests = await prisma.bookingRequest.findMany({
    where: {
      instructor_id: instructorId,
      deleted_at: null,
    },
    select: {
      id: true,
      lesson_type: true,
      requested_start: true,
      requested_end: true,
      status: true,
      notes: true,
      created_at: true,
    },
    orderBy: { created_at: "desc" },
    take: 500,
  });

  return {
    personalInfo: instructor,
    lessons,
    bookingRequests,
  };
}

async function exportAuditLogs(accountId: string): Promise<unknown[]> {
  const logs = await prisma.auditLog.findMany({
    where: { account_id: accountId },
    select: {
      action: true,
      entity: true,
      ip_address: true,
      created_at: true,
    },
    orderBy: { created_at: "desc" },
    take: 200,
  });

  return logs;
}

/**
 * Request a data export — generates JSON and emails it as an attachment
 */
export async function requestDataExport(accountId: string): Promise<void> {
  // Generate the export data
  const exportData = await generateDataExport(accountId);

  // Get account email
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { email: true, entity_type: true, entity_id: true },
  });

  if (!account) {
    throw new Error("Account not found");
  }

  // Get user name for email
  let userName = account.email;
  if (account.entity_type === "STUDENT" && account.entity_id) {
    const student = await prisma.student.findUnique({
      where: { id: account.entity_id },
      select: { first_name: true, last_name: true },
    });
    if (student) {
      userName = `${student.first_name} ${student.last_name}`;
    }
  } else if (account.entity_type === "INSTRUCTOR" && account.entity_id) {
    const instructor = await prisma.drivingInstructor.findUnique({
      where: { id: account.entity_id },
      select: { first_name: true, last_name: true },
    });
    if (instructor) {
      userName = `${instructor.first_name} ${instructor.last_name}`;
    }
  }

  // Create JSON file content
  const jsonContent = JSON.stringify(exportData, null, 2);
  const dateStr = format(new Date(), "yyyy-MM-dd", { locale: de });
  const filename = `datenexport-${dateStr}.json`;

  // Get company data for email branding
  const companyData = await getEmailCompanyData();

  // Build email
  const html = buildDataExportEmail(userName, companyData.companyName);
  const text = buildDataExportEmailPlainText(userName, companyData.companyName);

  await sendEmail({
    to: account.email,
    subject: `Ihr Datenexport – ${companyData.companyName}`,
    html,
    text,
    attachments: [{ filename, content: Buffer.from(jsonContent, "utf-8") }],
  });

  logger.info("Data export sent", { context: { accountId, email: account.email } });
}

function buildDataExportEmail(userName: string, companyName: string): string {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto;">
  <h2>Ihr Datenexport</h2>
  <p>Hallo ${userName},</p>
  <p>anbei finden Sie Ihren angeforderten Datenexport gemäß Art. 15 DSGVO als JSON-Datei.</p>
  <p>Die Datei enthält alle personenbezogenen Daten, die wir über Sie gespeichert haben, einschließlich:</p>
  <ul>
    <li>Kontoinformationen</li>
    <li>Persönliche Daten</li>
    <li>Unterrichts- und Buchungsdaten</li>
    <li>Rechnungs- und Zahlungsdaten</li>
    <li>Anmeldeprotokoll</li>
  </ul>
  <p>Bei Fragen wenden Sie sich bitte an uns.</p>
  <p>Mit freundlichen Grüßen,<br>${companyName}</p>
</body>
</html>`;
}

function buildDataExportEmailPlainText(userName: string, companyName: string): string {
  return `Ihr Datenexport

Hallo ${userName},

anbei finden Sie Ihren angeforderten Datenexport gemäß Art. 15 DSGVO als JSON-Datei.

Die Datei enthält alle personenbezogenen Daten, die wir über Sie gespeichert haben, einschließlich:
- Kontoinformationen
- Persönliche Daten
- Unterrichts- und Buchungsdaten
- Rechnungs- und Zahlungsdaten
- Anmeldeprotokoll

Bei Fragen wenden Sie sich bitte an uns.

Mit freundlichen Grüßen,
${companyName}`;
}
