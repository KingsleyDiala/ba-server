import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";

const leadInclude: Prisma.RegistrationLeadInclude = {
  documents: {
    include: {
      file: true,
    },
  },
};

export type CreateLeadData = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  birthday?: string | null;
  address?: string | null;
  city?: string | null;
  postcode?: string | null;
  class_id?: string | null;
  branch_id?: string | null;
  message?: string | null;
  language?: string;
  ip_address?: string | null;
};

export type ReviewLeadData = {
  status: "APPROVED" | "REJECTED";
  reviewed_by: string;
  rejection_reason?: string | null;
};

/**
 * Create a new registration lead (public website submission)
 */
async function createRegistrationLead(data: CreateLeadData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.registrationLead.create({
    data: {
      first_name: data.first_name,
      last_name: data.last_name,
      email: data.email,
      phone: data.phone,
      birthday: data.birthday ?? null,
      address: data.address ?? null,
      city: data.city ?? null,
      postcode: data.postcode ?? null,
      class_id: data.class_id ?? null,
      branch_id: data.branch_id ?? null,
      message: data.message ?? null,
      language: data.language ?? "de",
      ip_address: data.ip_address ?? null,
      status: "NEW",
    },
    include: leadInclude,
  });
}

/**
 * Get all registration leads with filters and pagination (admin)
 */
async function getAllLeads(
  filters?: {
    status?: string;
    page?: number;
    pageSize?: number;
    search?: string;
  },
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;
  const page = filters?.page ?? 1;
  const pageSize = filters?.pageSize ?? 20;

  const where: Prisma.RegistrationLeadWhereInput = {
    deleted_at: null,
  };

  if (filters?.status) {
    where.status = filters.status as Prisma.EnumLeadStatusFilter;
  }

  if (filters?.search) {
    where.OR = [
      { first_name: { contains: filters.search, mode: "insensitive" } },
      { last_name: { contains: filters.search, mode: "insensitive" } },
      { email: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const [leads, total] = await Promise.all([
    client.registrationLead.findMany({
      where,
      include: leadInclude,
      orderBy: { created_at: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    client.registrationLead.count({ where }),
  ]);

  return {
    leads,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

/**
 * Get a single registration lead by ID (admin)
 */
async function getLead(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const lead = await client.registrationLead.findFirst({
    where: { id, deleted_at: null },
    include: leadInclude,
  });

  if (!lead) {
    throw new NotFoundError("Registration lead not found");
  }

  return lead;
}

/**
 * Review (approve or reject) a registration lead
 */
async function reviewLead(id: string, data: ReviewLeadData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const lead = await getLead(id, tx);

  if (lead.status !== "NEW" && lead.status !== "UNDER_REVIEW") {
    throw new BadRequestError(`Cannot review a lead with status "${lead.status}"`);
  }

  return client.registrationLead.update({
    where: { id },
    data: {
      status: data.status,
      reviewed_at: new Date(),
      reviewed_by: data.reviewed_by,
      rejection_reason: data.status === "REJECTED" ? data.rejection_reason : null,
    },
    include: leadInclude,
  });
}

/**
 * Record that a payment link was sent to the lead
 */
async function sendPaymentLink(id: string, paymentLinkUrl: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const lead = await getLead(id, tx);

  if (lead.status !== "APPROVED") {
    throw new BadRequestError("Lead must be approved before sending a payment link");
  }

  return client.registrationLead.update({
    where: { id },
    data: {
      status: "PAYMENT_SENT",
      payment_link_url: paymentLinkUrl,
      payment_link_sent_at: new Date(),
    },
    include: leadInclude,
  });
}

/**
 * Mark payment as completed
 */
async function markPaymentCompleted(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const lead = await getLead(id, tx);

  if (lead.status !== "PAYMENT_SENT" && lead.status !== "APPROVED") {
    throw new BadRequestError("Lead must have a payment link sent or be approved");
  }

  return client.registrationLead.update({
    where: { id },
    data: {
      status: "PAYMENT_COMPLETED",
      payment_completed_at: new Date(),
    },
    include: leadInclude,
  });
}

/**
 * Link a created student to the lead
 */
async function linkStudentToLead(id: string, studentId: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.registrationLead.update({
    where: { id },
    data: {
      status: "ACCOUNT_CREATED",
      student_id: studentId,
    },
    include: leadInclude,
  });
}

/**
 * Add a document to a registration lead
 */
async function addDocumentToLead(
  leadId: string,
  fileId: string,
  label?: string | null,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;

  // Verify lead exists
  await getLead(leadId, tx);

  return client.registrationLeadDocument.create({
    data: {
      lead_id: leadId,
      file_id: fileId,
      label: label ?? null,
    },
    include: {
      file: true,
    },
  });
}

export {
  createRegistrationLead,
  getAllLeads,
  getLead,
  reviewLead,
  sendPaymentLink,
  markPaymentCompleted,
  linkStudentToLead,
  addDocumentToLead,
};
