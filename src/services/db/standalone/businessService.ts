import { Prisma, Business, BusinessStatus } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { createServiceMessages, serviceMessages } from "@/utils/service-translation-helper.js";
import { logger } from "@/utils/logger.js";

// ============================================================
// Types
// ============================================================

export type CreateBusinessInput = {
  name: string;
  legal_name?: string | null;
  email: string;
  phone?: string | null;
  website?: string | null;
  address?: string | null;
  city?: string | null;
  postcode?: string | null;
  country?: string | null;
  tax_id?: string | null;
  vat_number?: string | null;
  registration_number?: string | null;
  registration_court?: string | null;
  managing_directors?: string | null;
  bank_name?: string | null;
  bank_iban?: string | null;
  bank_bic?: string | null;
  bank_account_holder?: string | null;
  default_tax_rate?: number;
  invoice_payment_terms_days?: number;
  invoice_prefix?: string;
  // Invoice default notes (auto-populate in new invoices)
  default_customer_notes?: string | null;
  default_payment_terms?: string | null;
};

export type UpdateBusinessInput = Partial<CreateBusinessInput> & {
  status?: BusinessStatus;
};

export type BusinessListParams = {
  search?: string;
  status?: BusinessStatus;
  limit?: number;
  offset?: number;
};

// ============================================================
// Include Objects
// ============================================================

export const businessInclude: Prisma.BusinessInclude = {
  branding: {
    include: {
      logo_file: true,
    },
  },
  payment_settings: true,
  _count: {
    select: {
      customers: { where: { deleted_at: null } },
      products: { where: { deleted_at: null } },
      invoices: { where: { deleted_at: null } },
    },
  },
};

export const businessListInclude: Prisma.BusinessInclude = {
  _count: {
    select: {
      customers: { where: { deleted_at: null } },
      invoices: { where: { deleted_at: null } },
    },
  },
};

// ============================================================
// Service Functions
// ============================================================

/**
 * Get all businesses with optional filtering
 */
export async function getAllBusinessesService(
  params?: BusinessListParams,
  _language?: string
): Promise<{ data: Business[]; total: number }> {
  const { search, status, limit, offset } = params || {};

  const where: Prisma.BusinessWhereInput = {
    deleted_at: null,
  };

  // Filter by status
  if (status) {
    where.status = status;
  }

  // Search by name or email
  if (search && search.trim().length > 0) {
    const searchTerm = search.trim();
    where.OR = [
      { name: { contains: searchTerm, mode: "insensitive" } },
      { email: { contains: searchTerm, mode: "insensitive" } },
      { legal_name: { contains: searchTerm, mode: "insensitive" } },
    ];
  }

  const [data, total] = await Promise.all([
    prisma.business.findMany({
      where,
      include: businessListInclude,
      orderBy: { name: "asc" },
      ...(limit && { take: limit }),
      ...(offset && { skip: offset }),
    }),
    prisma.business.count({ where }),
  ]);

  return { data, total };
}

/**
 * Get the current (first active) business.
 * This system is single-tenant so there is only one business.
 * Auto-creates a default business if none exists.
 */
export async function getCurrentBusinessService(_language?: string): Promise<Business> {
  let business = await prisma.business.findFirst({
    where: {
      deleted_at: null,
      status: "ACTIVE",
    },
    include: businessInclude,
    orderBy: { created_at: "asc" },
  });

  if (!business) {
    // Auto-create a default business for single-tenant setup
    business = await prisma.business.create({
      data: {
        name: "Mein Unternehmen",
        email: "info@example.de",
        status: "ACTIVE",
      },
      include: businessInclude,
    });
    logger.info(`[Business] Auto-created default business: ${business.id}`);
  }

  return business;
}

/**
 * Get a single business by ID
 */
export async function getBusinessService(id: string, language?: string): Promise<Business> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!id) {
    throw new BadRequestError(messages.validation.idRequired("business"));
  }

  const business = await prisma.business.findFirst({
    where: {
      id,
      deleted_at: null,
    },
    include: businessInclude,
  });

  if (!business) {
    throw new NotFoundError(messages.validation.recordNotFound("Business"));
  }

  return business;
}

/**
 * Check if a business exists by ID or email
 */
export async function checkBusinessExistsService(params: {
  id?: string;
  email?: string;
}): Promise<boolean> {
  const { id, email } = params;

  const business = await prisma.business.findFirst({
    where: {
      OR: [...(id ? [{ id }] : []), ...(email ? [{ email }] : [])],
      deleted_at: null,
    },
  });

  return !!business;
}

/**
 * Create a new business
 */
export async function createBusinessService(
  data: CreateBusinessInput,
  language?: string
): Promise<Business> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if email already exists
  const emailExists = await checkBusinessExistsService({ email: data.email });
  if (emailExists) {
    throw new ConflictError(messages.validation.alreadyExists("Business with this email"));
  }

  // Create the business with default branding and payment settings
  const business = await prisma.$transaction(async tx => {
    const newBusiness = await tx.business.create({
      data: {
        name: data.name,
        legal_name: data.legal_name,
        email: data.email,
        phone: data.phone,
        website: data.website,
        address: data.address,
        city: data.city,
        postcode: data.postcode,
        country: data.country || "DE",
        tax_id: data.tax_id,
        vat_number: data.vat_number,
        registration_number: data.registration_number,
        registration_court: data.registration_court,
        managing_directors: data.managing_directors,
        bank_name: data.bank_name,
        bank_iban: data.bank_iban,
        bank_bic: data.bank_bic,
        bank_account_holder: data.bank_account_holder,
        default_tax_rate: data.default_tax_rate ?? 0.19,
        invoice_payment_terms_days: data.invoice_payment_terms_days ?? 14,
        invoice_prefix: data.invoice_prefix ?? "INV",
      },
      include: businessInclude,
    });

    // Create default branding settings
    await tx.businessBranding.create({
      data: {
        business_id: newBusiness.id,
      },
    });

    // Create default payment settings
    await tx.businessPaymentSettings.create({
      data: {
        business_id: newBusiness.id,
        bank_transfer_enabled: true,
      },
    });

    return newBusiness;
  });

  // Fetch the complete business with all relations
  return getBusinessService(business.id, language);
}

/**
 * Update a business
 */
export async function updateBusinessService(
  id: string,
  data: UpdateBusinessInput,
  language?: string
): Promise<Business> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if business exists
  const exists = await checkBusinessExistsService({ id });
  if (!exists) {
    throw new NotFoundError(messages.validation.recordNotFound("Business"));
  }

  // If email is being changed, check for conflicts
  if (data.email) {
    const existingBusiness = await prisma.business.findFirst({
      where: {
        email: data.email,
        id: { not: id },
        deleted_at: null,
      },
    });

    if (existingBusiness) {
      throw new ConflictError(messages.validation.alreadyExists("Business with this email"));
    }
  }

  const updated = await prisma.business.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.legal_name !== undefined && { legal_name: data.legal_name }),
      ...(data.email !== undefined && { email: data.email }),
      ...(data.phone !== undefined && { phone: data.phone }),
      ...(data.website !== undefined && { website: data.website }),
      ...(data.address !== undefined && { address: data.address }),
      ...(data.city !== undefined && { city: data.city }),
      ...(data.postcode !== undefined && { postcode: data.postcode }),
      ...(data.country !== undefined && { country: data.country }),
      ...(data.tax_id !== undefined && { tax_id: data.tax_id }),
      ...(data.vat_number !== undefined && { vat_number: data.vat_number }),
      ...(data.registration_number !== undefined && {
        registration_number: data.registration_number,
      }),
      ...(data.registration_court !== undefined && {
        registration_court: data.registration_court,
      }),
      ...(data.managing_directors !== undefined && {
        managing_directors: data.managing_directors,
      }),
      ...(data.bank_name !== undefined && { bank_name: data.bank_name }),
      ...(data.bank_iban !== undefined && { bank_iban: data.bank_iban }),
      ...(data.bank_bic !== undefined && { bank_bic: data.bank_bic }),
      ...(data.bank_account_holder !== undefined && {
        bank_account_holder: data.bank_account_holder,
      }),
      ...(data.default_tax_rate !== undefined && {
        default_tax_rate: data.default_tax_rate,
      }),
      ...(data.invoice_payment_terms_days !== undefined && {
        invoice_payment_terms_days: data.invoice_payment_terms_days,
      }),
      ...(data.invoice_prefix !== undefined && {
        invoice_prefix: data.invoice_prefix,
      }),
      ...(data.default_customer_notes !== undefined && {
        default_customer_notes: data.default_customer_notes,
      }),
      ...(data.default_payment_terms !== undefined && {
        default_payment_terms: data.default_payment_terms,
      }),
      ...(data.status !== undefined && { status: data.status }),
    },
    include: businessInclude,
  });

  return updated;
}

/**
 * Soft delete businesses
 */
export async function deleteBusinessesService(
  ids: string[],
  language?: string
): Promise<Prisma.BatchPayload> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(messages.validation.idsRequired("business"));
  }

  // Validate all IDs exist
  const existingBusinesses = await prisma.business.findMany({
    where: {
      id: { in: ids },
      deleted_at: null,
    },
    select: { id: true },
  });

  const existingIds = existingBusinesses.map(b => b.id);
  const invalidIds = ids.filter(id => !existingIds.includes(id));

  if (invalidIds.length > 0) {
    throw new NotFoundError(messages.validation.invalidIds("business", invalidIds.join(", ")));
  }

  // Soft delete
  const result = await prisma.business.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return result;
}

/**
 * Archive a business
 */
export async function archiveBusinessService(id: string, language?: string): Promise<Business> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  const exists = await checkBusinessExistsService({ id });
  if (!exists) {
    throw new NotFoundError(messages.validation.recordNotFound("Business"));
  }

  const archived = await prisma.business.update({
    where: { id },
    data: {
      status: "INACTIVE",
      archived_at: new Date(),
    },
    include: businessInclude,
  });

  return archived;
}

/**
 * Get business statistics
 */
export async function getBusinessStatsService(
  id: string,
  language?: string
): Promise<{
  totalCustomers: number;
  totalProducts: number;
  totalInvoices: number;
  totalRevenue: number;
  outstandingBalance: number;
}> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  const exists = await checkBusinessExistsService({ id });
  if (!exists) {
    throw new NotFoundError(messages.validation.recordNotFound("Business"));
  }

  const [customerCount, productCount, invoiceStats] = await Promise.all([
    prisma.customer.count({
      where: { business_id: id, deleted_at: null },
    }),
    prisma.product.count({
      where: { business_id: id, deleted_at: null },
    }),
    prisma.standaloneInvoice.aggregate({
      where: { business_id: id, deleted_at: null },
      _count: { id: true },
      _sum: {
        total_amount: true,
        balance_due: true,
      },
    }),
  ]);

  return {
    totalCustomers: customerCount,
    totalProducts: productCount,
    totalInvoices: invoiceStats._count.id,
    totalRevenue: Number(invoiceStats._sum.total_amount || 0),
    outstandingBalance: Number(invoiceStats._sum.balance_due || 0),
  };
}
