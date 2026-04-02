import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { createStudentService } from "./students.js";
import { createStudentAccountService } from "@/services/db/auth/account-service.js";
import { logger } from "@/utils/logger.js";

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
  salutation?: string | null;
  middle_name?: string | null;
  birthday?: string | null;
  place_of_birth?: string | null;
  address?: string | null;
  city?: string | null;
  postcode?: string | null;
  country?: string | null;
  class_id?: string | null;
  branch_id?: string | null;
  issue_type?: string | null;
  languages?: string[] | null;
  guardian_name?: string | null;
  guardian_phone?: string | null;
  guardian_email?: string | null;
  guardian_relationship?: string | null;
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
      salutation: data.salutation ?? null,
      middle_name: data.middle_name ?? null,
      birthday: data.birthday ?? null,
      place_of_birth: data.place_of_birth ?? null,
      address: data.address ?? null,
      city: data.city ?? null,
      postcode: data.postcode ?? null,
      country: data.country ?? null,
      class_id: data.class_id ?? null,
      branch_id: data.branch_id ?? null,
      issue_type: data.issue_type ?? null,
      languages: data.languages ? JSON.stringify(data.languages) : null,
      guardian_name: data.guardian_name ?? null,
      guardian_phone: data.guardian_phone ?? null,
      guardian_email: data.guardian_email ?? null,
      guardian_relationship: data.guardian_relationship ?? null,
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
    branch_id?: string[];
    class_id?: string[];
    issue_type?: string[];
    created_at_from?: string;
    created_at_to?: string;
    has_documents?: boolean;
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

  if (filters?.branch_id && filters.branch_id.length > 0) {
    where.branch_id = { in: filters.branch_id };
  }

  if (filters?.class_id && filters.class_id.length > 0) {
    where.class_id = { in: filters.class_id };
  }

  if (filters?.issue_type && filters.issue_type.length > 0) {
    where.issue_type = { in: filters.issue_type };
  }

  if (filters?.created_at_from || filters?.created_at_to) {
    const dateFilter: Prisma.DateTimeFilter = {};
    if (filters?.created_at_from) {
      dateFilter.gte = new Date(filters.created_at_from);
    }
    if (filters?.created_at_to) {
      dateFilter.lte = new Date(filters.created_at_to);
    }
    where.created_at = dateFilter;
  }

  if (filters?.has_documents === true) {
    where.documents = { some: {} };
  } else if (filters?.has_documents === false) {
    where.documents = { none: {} };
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

/**
 * Create a Student + Account from an approved & paid registration lead.
 * If a student with the same email already exists, the new class is added
 * to their profile instead of creating a duplicate.
 */
async function createStudentFromLead(id: string, createdBy?: string) {
  const lead = await getLead(id);

  // Only allow creation from PAYMENT_COMPLETED or APPROVED status
  if (lead.status !== "PAYMENT_COMPLETED" && lead.status !== "APPROVED") {
    throw new BadRequestError(
      "Student can only be created after payment is completed or lead is approved"
    );
  }

  // Prevent duplicate creation
  if (lead.student_id) {
    throw new BadRequestError("A student account has already been created for this lead");
  }

  // Check if a student with this email already exists
  const existingStudent = await prisma.student.findUnique({
    where: { email: lead.email },
    include: { classes: { select: { id: true } } },
  });

  if (existingStudent) {
    // Returning student — add the new class to their profile
    if (lead.class_id) {
      const alreadyHasClass = existingStudent.classes.some(c => c.id === lead.class_id);
      if (!alreadyHasClass) {
        await prisma.student.update({
          where: { id: existingStudent.id },
          data: {
            classes: { connect: { id: lead.class_id } },
          },
        });
      }
    }

    // Link lead to the existing student
    await linkStudentToLead(id, existingStudent.id);

    return {
      student: existingStudent,
      account: null,
      verificationToken: null,
      existingStudent: true,
    };
  }

  // New student — create from scratch
  const genderMap: Record<string, string> = { Herr: "männlich", Frau: "weiblich" };
  const gender = lead.salutation
    ? genderMap[lead.salutation] || "nicht angegeben"
    : "nicht angegeben";

  let languages: string[] = [];
  if (lead.languages) {
    try {
      languages = JSON.parse(lead.languages);
    } catch (e) {
      logger.warn(`[RegistrationLead] Malformed languages JSON for lead: ${lead.id}`);
    }
  }

  const student = await createStudentService({
    id: "",
    first_name: lead.first_name,
    last_name: lead.last_name,
    middle_name: lead.middle_name || undefined,
    email: lead.email,
    telephone: lead.phone,
    gender,
    salutation: lead.salutation || undefined,
    birthday: lead.birthday || "01.01.2000",
    place_of_birth: lead.place_of_birth || undefined,
    address: lead.address || "",
    city: lead.city || "",
    postcode: lead.postcode || "",
    country: lead.country || "Deutschland",
    language: languages.length > 0 ? languages[0] : undefined,
    issue_type: lead.issue_type || undefined,
    guardian_name: lead.guardian_name || undefined,
    guardian_phone: lead.guardian_phone || undefined,
    guardian_email: lead.guardian_email || undefined,
    guardian_relationship: lead.guardian_relationship || undefined,
    classes: lead.class_id ? [lead.class_id] : [],
    instructors: [],
    tuvs: [],
    branch_id: lead.branch_id || undefined,
    registration_date: new Date().toISOString(),
    locale: lead.language || "de",
    created_by: createdBy,
  });

  const { account, verificationToken } = await createStudentAccountService({
    email: lead.email,
    entityId: student.id,
  });

  await linkStudentToLead(id, student.id);

  return {
    student,
    account,
    verificationToken,
    existingStudent: false,
  };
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
  createStudentFromLead,
};
