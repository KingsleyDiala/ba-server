import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";
import { getWebsiteSettings } from "./website-settings-service.js";

export type SubmitContactFormData = {
  name: string;
  email: string;
  phone?: string | null;
  subject?: string | null;
  message: string;
  branch_id?: string | null;
  language?: string;
  ip_address?: string | null;
};

/**
 * Submit a contact form (public website).
 * Returns the submission record. Email sending is handled by the controller.
 */
async function submitContactForm(data: SubmitContactFormData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.contactFormSubmission.create({
    data: {
      name: data.name,
      email: data.email,
      phone: data.phone ?? null,
      subject: data.subject ?? null,
      message: data.message,
      branch_id: data.branch_id ?? null,
      language: data.language ?? "de",
      ip_address: data.ip_address ?? null,
    },
  });
}

/**
 * Get the recipient email for a contact form submission.
 * Uses branch-specific email if available, falls back to global default.
 */
async function getContactRecipientEmail(
  branchId?: string | null,
  tx?: Prisma.TransactionClient
): Promise<string | null> {
  const client = tx || prisma;

  // Try branch-specific email first
  if (branchId) {
    const branch = await client.branch.findUnique({
      where: { id: branchId },
      select: { contact_email: true, email: true },
    });

    if (branch?.contact_email) {
      return branch.contact_email;
    }
    if (branch?.email) {
      return branch.email;
    }
  }

  // Fall back to global default
  const settings = await getWebsiteSettings(tx);
  return settings.default_contact_email;
}

/**
 * Get all contact form submissions for admin with pagination
 */
async function getAllSubmissions(
  filters?: {
    is_read?: boolean;
    branch_id?: string;
    page?: number;
    pageSize?: number;
  },
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;
  const page = filters?.page ?? 1;
  const pageSize = filters?.pageSize ?? 20;

  const where: Prisma.ContactFormSubmissionWhereInput = {};

  if (filters?.is_read !== undefined) {
    where.is_read = filters.is_read;
  }
  if (filters?.branch_id) {
    where.branch_id = filters.branch_id;
  }

  const [submissions, total] = await Promise.all([
    client.contactFormSubmission.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    client.contactFormSubmission.count({ where }),
  ]);

  return {
    submissions,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

/**
 * Mark a contact form submission as read
 */
async function markSubmissionAsRead(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.contactFormSubmission.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new NotFoundError("Contact submission not found");
  }

  return client.contactFormSubmission.update({
    where: { id },
    data: {
      is_read: true,
      read_at: new Date(),
    },
  });
}

export { submitContactForm, getContactRecipientEmail, getAllSubmissions, markSubmissionAsRead };
