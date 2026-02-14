import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { checkEmailAccountExists } from "./email-account-service.js";

// =============================================================================
// Types
// =============================================================================

export interface CreateTemplateInput {
  email_account_id?: string | null;
  name: string;
  category: string;
  subject?: string | null;
  body_html: string;
  is_active?: boolean;
}

export interface UpdateTemplateInput {
  name?: string;
  category?: string;
  subject?: string | null;
  body_html?: string;
  is_active?: boolean;
}

export interface TemplateFilters {
  email_account_id?: string;
  category?: string;
  is_active?: boolean;
  search?: string;
  include_deleted?: boolean;
}

export interface TemplateListOptions {
  filters?: TemplateFilters;
  page?: number;
  limit?: number;
  sortBy?: "name" | "category" | "created_at" | "updated_at";
  sortOrder?: "asc" | "desc";
}

// Generic where input type for template queries
interface TemplateWhereInput {
  deleted_at?: null | Date;
  email_account_id?: string | null;
  category?: string;
  is_active?: boolean;
  name?: { contains: string; mode: "insensitive" } | { equals: string; mode: "insensitive" };
  subject?: { contains: string; mode: "insensitive" };
  id?: { not: string };
  OR?: Array<{
    name?: { contains: string; mode: "insensitive" };
    subject?: { contains: string; mode: "insensitive" };
    email_account_id?: string | null;
  }>;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Check if a template exists by ID
 */
async function checkTemplateExists(id: string): Promise<boolean> {
  const template = await (prisma as any).emailTemplate.findFirst({
    where: { id, deleted_at: null },
    select: { id: true },
  });
  return !!template;
}

/**
 * Build Prisma where clause from filters
 */
function buildWhereClause(filters?: TemplateFilters): TemplateWhereInput {
  const where: TemplateWhereInput = {
    deleted_at: null,
  };

  if (!filters) {
    return where;
  }

  if (filters.include_deleted) {
    delete where.deleted_at;
  }

  // Filter by email account (null for global templates)
  if (filters.email_account_id !== undefined) {
    if (filters.email_account_id === null || filters.email_account_id === "") {
      where.email_account_id = null;
    } else {
      where.email_account_id = filters.email_account_id;
    }
  }

  // Filter by category
  if (filters.category) {
    where.category = filters.category;
  }

  // Filter by active status
  if (filters.is_active !== undefined) {
    where.is_active = filters.is_active;
  }

  // Search across name and subject
  if (filters.search) {
    const searchTerm = filters.search.trim();
    where.OR = [
      { name: { contains: searchTerm, mode: "insensitive" } },
      { subject: { contains: searchTerm, mode: "insensitive" } },
    ];
  }

  return where;
}

// =============================================================================
// CRUD Operations
// =============================================================================

/**
 * Get all templates with pagination and filtering
 */
async function getAllTemplates(options: TemplateListOptions = {}) {
  const { filters, page = 1, limit = 50, sortBy = "name", sortOrder = "asc" } = options;

  const where = buildWhereClause(filters);
  const skip = (page - 1) * limit;

  const p = prisma as any;

  const [templates, total] = await Promise.all([
    p.emailTemplate.findMany({
      where,
      include: {
        email_account: {
          select: {
            id: true,
            name: true,
            email_address: true,
          },
        },
      },
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
    }),
    p.emailTemplate.count({ where }),
  ]);

  return {
    data: templates,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Get a single template by ID
 */
async function getTemplate(id: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("template"));
  }

  const template = await (prisma as any).emailTemplate.findFirst({
    where: { id, deleted_at: null },
    include: {
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
  });

  if (!template) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailTemplate"));
  }

  return template;
}

/**
 * Create a new template
 */
async function createTemplate(data: CreateTemplateInput) {
  // Validate required fields
  if (!data.name || data.name.trim().length === 0) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("name"));
  }

  if (!data.category || data.category.trim().length === 0) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("category"));
  }

  if (!data.body_html || data.body_html.trim().length === 0) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("body_html"));
  }

  // Check if email account exists (if provided)
  if (data.email_account_id) {
    const accountExists = await checkEmailAccountExists(data.email_account_id);
    if (!accountExists) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
    }
  }

  const p = prisma as any;

  // Check for duplicate name within the same scope (email account or global)
  const existingTemplate = await p.emailTemplate.findFirst({
    where: {
      name: { equals: data.name, mode: "insensitive" },
      email_account_id: data.email_account_id ?? null,
      deleted_at: null,
    },
  });

  if (existingTemplate) {
    throw new ConflictError(serviceMessages.validation.alreadyExists("Template with this name"));
  }

  const template = await p.emailTemplate.create({
    data: {
      email_account_id: data.email_account_id ?? null,
      name: data.name.trim(),
      category: data.category.trim(),
      subject: data.subject?.trim() ?? null,
      body_html: data.body_html,
      is_active: data.is_active ?? true,
    },
    include: {
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
  });

  return template;
}

/**
 * Update an existing template
 */
async function updateTemplate(id: string, data: UpdateTemplateInput) {
  const p = prisma as any;

  const template = await p.emailTemplate.findFirst({
    where: { id, deleted_at: null },
    select: { id: true, email_account_id: true },
  });

  if (!template) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailTemplate"));
  }

  // Check for duplicate name if name is being changed
  if (data.name) {
    const existingTemplate = await p.emailTemplate.findFirst({
      where: {
        name: { equals: data.name, mode: "insensitive" },
        email_account_id: template.email_account_id,
        id: { not: id },
        deleted_at: null,
      },
    });

    if (existingTemplate) {
      throw new ConflictError(serviceMessages.validation.alreadyExists("Template with this name"));
    }
  }

  const updatedTemplate = await p.emailTemplate.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name.trim() }),
      ...(data.category !== undefined && { category: data.category.trim() }),
      ...(data.subject !== undefined && { subject: data.subject?.trim() ?? null }),
      ...(data.body_html !== undefined && { body_html: data.body_html }),
      ...(data.is_active !== undefined && { is_active: data.is_active }),
    },
    include: {
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
  });

  return updatedTemplate;
}

/**
 * Soft delete a template
 */
async function deleteTemplate(id: string): Promise<void> {
  const exists = await checkTemplateExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailTemplate"));
  }

  await (prisma as any).emailTemplate.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

/**
 * Bulk delete templates
 */
async function deleteTemplates(ids: string[]): Promise<number> {
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("template"));
  }

  const p = prisma as any;

  // Verify all templates exist
  const existingTemplates = await p.emailTemplate.findMany({
    where: { id: { in: ids }, deleted_at: null },
    select: { id: true },
  });

  if (existingTemplates.length !== ids.length) {
    const existingIds = existingTemplates.map((t: any) => t.id);
    const invalidIds = ids.filter(id => !existingIds.includes(id));
    throw new NotFoundError(
      serviceMessages.validation.invalidIds("template", invalidIds.join(", "))
    );
  }

  // Soft delete the templates
  const result = await p.emailTemplate.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return result.count;
}

// =============================================================================
// Category Operations
// =============================================================================

/**
 * Get all unique template categories
 */
async function getTemplateCategories(emailAccountId?: string): Promise<string[]> {
  const where: TemplateWhereInput = {
    deleted_at: null,
    is_active: true,
  };

  if (emailAccountId !== undefined) {
    // Include both account-specific and global templates
    where.OR = [{ email_account_id: emailAccountId }, { email_account_id: null }];
  }

  const templates = await (prisma as any).emailTemplate.findMany({
    where,
    select: { category: true },
    distinct: ["category"],
    orderBy: { category: "asc" },
  });

  return templates.map((t: any) => t.category);
}

/**
 * Get templates by category
 */
async function getTemplatesByCategory(category: string, emailAccountId?: string) {
  const where: TemplateWhereInput = {
    category,
    deleted_at: null,
    is_active: true,
  };

  if (emailAccountId !== undefined) {
    // Include both account-specific and global templates
    where.OR = [{ email_account_id: emailAccountId }, { email_account_id: null }];
  }

  const templates = await (prisma as any).emailTemplate.findMany({
    where,
    include: {
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return templates;
}

/**
 * Duplicate a template
 */
async function duplicateTemplate(id: string, newName?: string) {
  const template = await getTemplate(id);

  const duplicateName = newName || `${template.name} (Copy)`;

  const p = prisma as any;

  // Check if duplicate name already exists
  const existingTemplate = await p.emailTemplate.findFirst({
    where: {
      name: { equals: duplicateName, mode: "insensitive" },
      email_account_id: template.email_account_id,
      deleted_at: null,
    },
  });

  if (existingTemplate) {
    throw new ConflictError(serviceMessages.validation.alreadyExists("Template with this name"));
  }

  const newTemplate = await p.emailTemplate.create({
    data: {
      email_account_id: template.email_account_id,
      name: duplicateName,
      category: template.category,
      subject: template.subject,
      body_html: template.body_html,
      is_active: false, // Duplicates are inactive by default
    },
    include: {
      email_account: {
        select: {
          id: true,
          name: true,
          email_address: true,
        },
      },
    },
  });

  return newTemplate;
}

// =============================================================================
// Exports
// =============================================================================

export {
  getAllTemplates,
  getTemplate,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  deleteTemplates,
  checkTemplateExists,
  getTemplateCategories,
  getTemplatesByCategory,
  duplicateTemplate,
};
