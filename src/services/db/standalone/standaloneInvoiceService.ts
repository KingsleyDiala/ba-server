import {
  Prisma,
  StandaloneInvoice,
  StandaloneInvoiceStatus,
  StandaloneInvoiceType,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { createServiceMessages, serviceMessages } from "@/utils/service-translation-helper.js";
import { logger } from "@/utils/logger.js";
import { env } from "@/config/env.js";
import { generateAndUploadStandaloneInvoicePDF } from "./standaloneInvoicePDFService.js";
import { createStripePaymentLink } from "./standalonePaymentService.js";
import { calculateTax, DEFAULT_TAX_RATE } from "@/utils/tax-utils.js";
import { Decimal } from "@prisma/client/runtime/library";

// ============================================================
// Types
// ============================================================

export type CreateInvoiceLineItemInput = {
  product_id?: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate?: number;
  discount_percent?: number;
};

export type CreateStandaloneInvoiceInput = {
  business_id: string;
  customer_id: string;
  invoice_type?: StandaloneInvoiceType;
  due_date?: Date | string;
  notes?: string | null;
  internal_notes?: string | null;
  // Sender information
  sender_preset_id?: string | null;
  sender_name?: string | null;
  sender_phone?: string | null;
  sender_address?: string | null;
  // Bank account information
  bank_account_preset_id?: string | null;
  line_items: CreateInvoiceLineItemInput[];
};

export type UpdateStandaloneInvoiceInput = {
  customer_id?: string;
  due_date?: Date | string;
  notes?: string | null;
  internal_notes?: string | null;
  line_items?: CreateInvoiceLineItemInput[];
};

export type InvoiceListParams = {
  business_id: string;
  search?: string;
  status?: StandaloneInvoiceStatus;
  customer_id?: string;
  from_date?: Date | string;
  to_date?: Date | string;
  limit?: number;
  offset?: number;
};

// ============================================================
// Include Objects
// ============================================================

export const invoiceInclude: Prisma.StandaloneInvoiceInclude = {
  customer: {
    select: {
      id: true,
      name: true,
      email: true,
      address: true,
      city: true,
      postcode: true,
      country: true,
      vat_number: true,
    },
  },
  business: {
    select: {
      id: true,
      name: true,
      email: true,
      address: true,
      city: true,
      postcode: true,
      country: true,
      vat_number: true,
      bank_name: true,
      bank_iban: true,
      bank_bic: true,
    },
  },
  line_items: {
    include: {
      product: {
        select: {
          id: true,
          name: true,
          sku: true,
        },
      },
    },
    orderBy: { sort_order: "asc" },
  },
  file: true,
};

export const invoiceListInclude: Prisma.StandaloneInvoiceInclude = {
  customer: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
};

// ============================================================
// Helper Functions
// ============================================================

/**
 * Generate unique invoice number components
 */
async function generateInvoiceNumberComponents(
  businessId: string,
  prefix: string = "INV"
): Promise<{
  number: number;
  prefix: string;
  year: number;
  sequence: number;
  formatted: string;
}> {
  const year = new Date().getFullYear();

  // Find the highest sequence for this business, prefix, and year
  const lastInvoice = await prisma.standaloneInvoice.findFirst({
    where: {
      business_id: businessId,
      invoice_prefix: prefix,
      invoice_year: year,
    },
    orderBy: { invoice_sequence: "desc" },
    select: { invoice_sequence: true, invoice_number: true },
  });

  const sequence = (lastInvoice?.invoice_sequence ?? 0) + 1;
  const number = (lastInvoice?.invoice_number ?? 0) + 1;
  const formatted = `${prefix}-${year}-${sequence.toString().padStart(5, "0")}`;

  return { number, prefix, year, sequence, formatted };
}

/**
 * Calculate line item totals using the tax utility.
 * Standalone invoices are B2B, so prices EXCLUDE tax (additive model).
 */
function calculateLineItemTotals(item: CreateInvoiceLineItemInput) {
  const baseAmount = item.quantity * item.unit_price;
  const discountAmount = item.discount_percent ? baseAmount * (item.discount_percent / 100) : 0;
  const lineTotal = baseAmount - discountAmount;

  const taxRate =
    item.tax_rate !== undefined && item.tax_rate !== null
      ? new Decimal(item.tax_rate)
      : DEFAULT_TAX_RATE;

  // B2B: prices exclude tax (additive), lineTotal is the net amount
  const taxResult = calculateTax(new Decimal(lineTotal), taxRate, false);

  return {
    line_total: lineTotal,
    line_tax: Number(taxResult.taxAmount),
    discount_amount: discountAmount,
  };
}

/**
 * Calculate invoice totals from line items.
 * Uses Decimal arithmetic for precision, returns numbers for Prisma compatibility.
 */
function calculateInvoiceTotals(lineItems: CreateInvoiceLineItemInput[]) {
  let subtotal = new Decimal(0);
  let totalTax = new Decimal(0);

  for (const item of lineItems) {
    const { line_total, line_tax } = calculateLineItemTotals(item);
    subtotal = subtotal.plus(line_total);
    totalTax = totalTax.plus(line_tax);
  }

  const totalAmount = subtotal.plus(totalTax);

  return {
    subtotal: Number(subtotal),
    tax_amount: Number(totalTax),
    total_amount: Number(totalAmount),
    balance_due: Number(totalAmount),
  };
}

// ============================================================
// Service Functions
// ============================================================

/** Maximum limit for list queries to prevent excessive data retrieval */
const MAX_LIST_LIMIT = 100;

/**
 * Get all invoices for a business with optional filtering
 */
export async function getAllInvoicesService(
  params: InvoiceListParams,
  _language?: string
): Promise<{ data: StandaloneInvoice[]; total: number }> {
  const { business_id, search, status, customer_id, from_date, to_date, limit, offset } = params;

  // Apply maximum limit to prevent excessive data retrieval
  const effectiveLimit = limit ? Math.min(limit, MAX_LIST_LIMIT) : MAX_LIST_LIMIT;

  const where: Prisma.StandaloneInvoiceWhereInput = {
    business_id,
    deleted_at: null,
  };

  // Filter by status
  if (status) {
    where.status = status;
  }

  // Filter by customer
  if (customer_id) {
    where.customer_id = customer_id;
  }

  // Filter by date range
  if (from_date || to_date) {
    where.issue_date = {};
    if (from_date) {
      where.issue_date.gte = new Date(from_date);
    }
    if (to_date) {
      where.issue_date.lte = new Date(to_date);
    }
  }

  // Search by formatted invoice number or customer name
  if (search && search.trim().length > 0) {
    const searchTerm = search.trim();
    where.OR = [
      { invoice_number_formatted: { contains: searchTerm, mode: "insensitive" } },
      { customer: { name: { contains: searchTerm, mode: "insensitive" } } },
    ];
  }

  const [data, total] = await Promise.all([
    prisma.standaloneInvoice.findMany({
      where,
      include: invoiceListInclude,
      orderBy: { issue_date: "desc" },
      take: effectiveLimit,
      ...(offset && { skip: offset }),
    }),
    prisma.standaloneInvoice.count({ where }),
  ]);

  return { data, total };
}

/**
 * Get a single invoice by ID
 */
export async function getInvoiceService(
  id: string,
  business_id: string,
  language?: string
): Promise<StandaloneInvoice> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!id) {
    throw new BadRequestError(messages.validation.idRequired("invoice"));
  }

  const invoice = await prisma.standaloneInvoice.findFirst({
    where: {
      id,
      business_id,
      deleted_at: null,
    },
    include: invoiceInclude,
  });

  if (!invoice) {
    throw new NotFoundError(messages.validation.recordNotFound("Invoice"));
  }

  return invoice;
}

/**
 * Create a new invoice
 */
export async function createInvoiceService(
  data: CreateStandaloneInvoiceInput,
  language?: string
): Promise<StandaloneInvoice> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Verify business exists
  const business = await prisma.business.findFirst({
    where: { id: data.business_id, deleted_at: null },
    select: { id: true, invoice_prefix: true },
  });

  if (!business) {
    throw new NotFoundError(messages.validation.recordNotFound("Business"));
  }

  // Verify customer exists
  const customer = await prisma.customer.findFirst({
    where: {
      id: data.customer_id,
      business_id: data.business_id,
      deleted_at: null,
    },
  });

  if (!customer) {
    throw new NotFoundError(messages.validation.recordNotFound("Customer"));
  }

  // Validate line items
  if (!data.line_items || data.line_items.length === 0) {
    throw new BadRequestError(messages.custom("invoice.line_items_required"));
  }

  // Generate invoice number components
  const invoiceNum = await generateInvoiceNumberComponents(
    data.business_id,
    business.invoice_prefix || "INV"
  );

  // Calculate totals
  const totals = calculateInvoiceTotals(data.line_items);

  // Create invoice with line items in a transaction
  const invoice = await prisma.$transaction(async tx => {
    const newInvoice = await tx.standaloneInvoice.create({
      data: {
        business_id: data.business_id,
        customer_id: data.customer_id,
        invoice_number: invoiceNum.number,
        invoice_prefix: invoiceNum.prefix,
        invoice_year: invoiceNum.year,
        invoice_sequence: invoiceNum.sequence,
        invoice_number_formatted: invoiceNum.formatted,
        invoice_type: data.invoice_type || "INVOICE",
        issue_date: new Date(),
        due_date: data.due_date
          ? new Date(data.due_date)
          : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        notes: data.notes,
        internal_notes: data.internal_notes,
        // Sender information
        sender_preset_id: data.sender_preset_id,
        sender_name: data.sender_name,
        sender_phone: data.sender_phone,
        sender_address: data.sender_address,
        // Bank account information
        bank_account_preset_id: data.bank_account_preset_id,
        subtotal: totals.subtotal,
        tax_amount: totals.tax_amount,
        total_amount: totals.total_amount,
        balance_due: totals.balance_due,
        status: "DRAFT",
      },
    });

    // Create line items
    for (let i = 0; i < data.line_items.length; i++) {
      const item = data.line_items[i];
      const itemTotals = calculateLineItemTotals(item);
      await tx.standaloneInvoiceLineItem.create({
        data: {
          invoice_id: newInvoice.id,
          product_id: item.product_id,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          tax_rate: item.tax_rate ?? Number(DEFAULT_TAX_RATE),
          line_total: itemTotals.line_total,
          line_tax: itemTotals.line_tax,
          discount_percent: item.discount_percent,
          discount_amount: itemTotals.discount_amount,
          sort_order: i,
        },
      });
    }

    return newInvoice;
  });

  // Fetch complete invoice with relations
  return getInvoiceService(invoice.id, data.business_id, language);
}

/**
 * Update an invoice (only allowed for DRAFT status)
 */
export async function updateInvoiceService(
  id: string,
  business_id: string,
  data: UpdateStandaloneInvoiceInput,
  language?: string
): Promise<StandaloneInvoice> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if invoice exists
  const existingInvoice = await prisma.standaloneInvoice.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!existingInvoice) {
    throw new NotFoundError(messages.validation.recordNotFound("Invoice"));
  }

  const status = existingInvoice.status;

  // PAID and VOID invoices cannot be edited at all
  if (status === "PAID" || status === "VOID") {
    throw new BadRequestError(messages.custom("invoice.not_editable"));
  }

  // SENT and OVERDUE invoices have limited editing
  const isLimitedEdit = status === "SENT" || status === "OVERDUE";

  if (isLimitedEdit) {
    // For SENT/OVERDUE: reject changes to line_items and customer_id
    if (data.line_items !== undefined) {
      throw new BadRequestError(messages.custom("invoice.line_items_locked"));
    }
    if (data.customer_id !== undefined && data.customer_id !== existingInvoice.customer_id) {
      throw new BadRequestError(messages.custom("invoice.customer_locked"));
    }
  }

  // DRAFT invoices: full editing allowed
  // Verify customer exists if being changed (only for DRAFT)
  if (!isLimitedEdit && data.customer_id && data.customer_id !== existingInvoice.customer_id) {
    const customer = await prisma.customer.findFirst({
      where: {
        id: data.customer_id,
        business_id,
        deleted_at: null,
      },
    });

    if (!customer) {
      throw new NotFoundError(messages.validation.recordNotFound("Customer"));
    }
  }

  // Calculate new totals if line items are being updated (only for DRAFT)
  let totals = null;
  if (!isLimitedEdit && data.line_items) {
    if (data.line_items.length === 0) {
      throw new BadRequestError(messages.custom("invoice.line_items_required"));
    }
    totals = calculateInvoiceTotals(data.line_items);
  }

  // Update invoice in a transaction
  await prisma.$transaction(async tx => {
    // Build update data based on status
    const updateData: Prisma.StandaloneInvoiceUpdateInput = {};

    // Fields editable for all editable statuses (DRAFT, SENT, OVERDUE)
    if (data.due_date !== undefined) {
      updateData.due_date = new Date(data.due_date);
    }
    if (data.notes !== undefined) {
      updateData.notes = data.notes;
    }
    if (data.internal_notes !== undefined) {
      updateData.internal_notes = data.internal_notes;
    }

    // Fields only editable for DRAFT invoices
    if (!isLimitedEdit) {
      if (data.customer_id) {
        updateData.customer = { connect: { id: data.customer_id } };
      }
      if (totals) {
        updateData.subtotal = totals.subtotal;
        updateData.tax_amount = totals.tax_amount;
        updateData.total_amount = totals.total_amount;
        updateData.balance_due = totals.balance_due;
      }
    }

    // Update invoice
    await tx.standaloneInvoice.update({
      where: { id },
      data: updateData,
    });

    // Update line items if provided (only for DRAFT)
    if (!isLimitedEdit && data.line_items) {
      // Delete existing line items
      await tx.standaloneInvoiceLineItem.deleteMany({
        where: { invoice_id: id },
      });

      // Create new line items
      for (let i = 0; i < data.line_items.length; i++) {
        const item = data.line_items[i];
        const itemTotals = calculateLineItemTotals(item);
        await tx.standaloneInvoiceLineItem.create({
          data: {
            invoice_id: id,
            product_id: item.product_id,
            description: item.description,
            quantity: item.quantity,
            unit_price: item.unit_price,
            tax_rate: item.tax_rate ?? Number(DEFAULT_TAX_RATE),
            line_total: itemTotals.line_total,
            line_tax: itemTotals.line_tax,
            discount_percent: item.discount_percent,
            discount_amount: itemTotals.discount_amount,
            sort_order: i,
          },
        });
      }
    }
  });

  // Regenerate PDF for SENT/OVERDUE invoices to keep it in sync with updated data
  // (dates, notes, payment terms may have changed)
  if (isLimitedEdit) {
    try {
      await generateAndUploadStandaloneInvoicePDF(id);
    } catch (error) {
      // Log error but don't fail the update - PDF can be regenerated later
      console.error(`Failed to regenerate PDF for invoice ${id}:`, error);
    }
  }

  // Fetch updated invoice
  return getInvoiceService(id, business_id, language);
}

/**
 * Send an invoice by email
 * - For DRAFT invoices: changes status to SENT and sends email
 * - For SENT/OVERDUE invoices: resends the email without changing status
 * @param email - Optional custom email address (if not provided, sends to customer's email)
 */
export async function sendInvoiceService(
  id: string,
  business_id: string,
  language?: string,
  email?: string
): Promise<StandaloneInvoice> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  const invoice = await prisma.standaloneInvoice.findFirst({
    where: { id, business_id, deleted_at: null },
    include: {
      customer: true,
    },
  });

  if (!invoice) {
    throw new NotFoundError(messages.validation.recordNotFound("Invoice"));
  }

  // Only allow sending for DRAFT, SENT, and OVERDUE invoices
  const allowedStatuses = ["DRAFT", "SENT", "OVERDUE"];
  if (!allowedStatuses.includes(invoice.status)) {
    throw new BadRequestError(messages.custom("invoice.cannot_send_status"));
  }

  // Determine recipient email
  const recipientEmail = email || invoice.customer?.email;
  if (!recipientEmail) {
    throw new BadRequestError(messages.custom("invoice.no_recipient_email"));
  }

  // Auto-generate Stripe payment link if configured and invoice has balance due
  let paymentUrl: string | undefined;
  if (invoice.status !== "PAID") {
    try {
      const paymentSettings = await prisma.businessPaymentSettings.findUnique({
        where: { business_id },
      });

      if (paymentSettings?.stripe_enabled && paymentSettings?.stripe_secret_key_encrypted) {
        const result = await createStripePaymentLink({
          invoiceId: id,
          businessId: business_id,
          successUrl: `${env.CLIENT_URL}/invoice/pay/success`,
          cancelUrl: `${env.CLIENT_URL}/invoice/pay/cancel`,
        });
        paymentUrl = result.url;
      }
    } catch (err: any) {
      // Don't block sending if payment link creation fails
      logger.error("Failed to create Stripe payment link — sending invoice without it", {
        error: err?.message || err,
      });
    }
  }

  // Send the email
  const { sendStandaloneInvoiceEmail } =
    await import("../../email/standaloneInvoiceEmailService.js");
  const emailResult = await sendStandaloneInvoiceEmail({
    invoiceId: id,
    recipientEmail,
    businessId: business_id,
    language: language as "de" | "en" | undefined,
    paymentUrl,
  });

  if (!emailResult.success) {
    console.error(`Failed to send invoice email: ${emailResult.error}`);
    throw new Error(`Failed to send invoice email: ${emailResult.error}`);
  }

  // Update status to SENT if it's a DRAFT
  if (invoice.status === "DRAFT") {
    await prisma.standaloneInvoice.update({
      where: { id },
      data: {
        status: "SENT",
        sent_at: new Date(),
      },
    });
  }

  console.log(
    `✅ Invoice ${invoice.invoice_number_formatted} sent successfully to: ${recipientEmail}`
  );

  return getInvoiceService(id, business_id, language);
}

/**
 * Mark invoice as paid
 */
export async function markInvoicePaidService(
  id: string,
  business_id: string,
  paymentData: {
    payment_method?: string;
    payment_reference?: string;
    amount?: number;
  },
  language?: string
): Promise<StandaloneInvoice> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  const invoice = await prisma.standaloneInvoice.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!invoice) {
    throw new NotFoundError(messages.validation.recordNotFound("Invoice"));
  }

  if (invoice.status === "PAID") {
    throw new BadRequestError(messages.custom("invoice.already_paid"));
  }

  if (invoice.status === "VOID") {
    throw new BadRequestError(messages.custom("invoice.already_voided"));
  }

  const paidAmount = paymentData.amount ?? Number(invoice.balance_due);
  const newBalanceDue = Number(invoice.balance_due) - paidAmount;
  const newAmountPaid = Number(invoice.amount_paid) + paidAmount;

  await prisma.standaloneInvoice.update({
    where: { id },
    data: {
      status: newBalanceDue <= 0 ? "PAID" : "PARTIAL",
      paid_at: newBalanceDue <= 0 ? new Date() : null,
      amount_paid: newAmountPaid,
      balance_due: Math.max(0, newBalanceDue),
    },
  });

  return getInvoiceService(id, business_id, language);
}

/**
 * Void an invoice
 */
export async function voidInvoiceService(
  id: string,
  business_id: string,
  reason?: string,
  language?: string
): Promise<StandaloneInvoice> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  const invoice = await prisma.standaloneInvoice.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!invoice) {
    throw new NotFoundError(messages.validation.recordNotFound("Invoice"));
  }

  if (invoice.status === "VOID") {
    throw new BadRequestError(messages.custom("invoice.already_voided"));
  }

  if (invoice.status === "PAID") {
    throw new BadRequestError(messages.custom("invoice.already_paid"));
  }

  await prisma.standaloneInvoice.update({
    where: { id },
    data: {
      status: "VOID",
      voided_at: new Date(),
      void_reason: reason,
    },
  });

  return getInvoiceService(id, business_id, language);
}

/**
 * Soft delete invoices
 */
export async function deleteInvoicesService(
  ids: string[],
  business_id: string,
  language?: string
): Promise<Prisma.BatchPayload> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(messages.validation.idsRequired("invoice"));
  }

  // Validate all IDs exist and are DRAFT or VOID
  const existingInvoices = await prisma.standaloneInvoice.findMany({
    where: {
      id: { in: ids },
      business_id,
      deleted_at: null,
    },
    select: { id: true, status: true },
  });

  const existingIds = existingInvoices.map(i => i.id);
  const invalidIds = ids.filter(id => !existingIds.includes(id));

  if (invalidIds.length > 0) {
    throw new NotFoundError(messages.validation.invalidIds("invoice", invalidIds.join(", ")));
  }

  // Check that all invoices can be deleted
  const nonDeletable = existingInvoices.filter(i => i.status !== "DRAFT" && i.status !== "VOID");

  if (nonDeletable.length > 0) {
    throw new BadRequestError(messages.custom("invoice.only_draft_or_void_deletable"));
  }

  // Soft delete
  const result = await prisma.standaloneInvoice.updateMany({
    where: { id: { in: ids }, business_id },
    data: { deleted_at: new Date() },
  });

  return result;
}

/**
 * Get invoice statistics for a business
 */
export async function getInvoiceStatsService(
  business_id: string,
  _language?: string
): Promise<{
  totalInvoices: number;
  draftCount: number;
  sentCount: number;
  paidCount: number;
  overdueCount: number;
  totalRevenue: number;
  totalOutstanding: number;
}> {
  const now = new Date();

  const [statusCounts, totals, overdueCount] = await Promise.all([
    prisma.standaloneInvoice.groupBy({
      by: ["status"],
      where: { business_id, deleted_at: null },
      _count: { id: true },
    }),
    prisma.standaloneInvoice.aggregate({
      where: { business_id, deleted_at: null },
      _sum: {
        total_amount: true,
        balance_due: true,
      },
      _count: { id: true },
    }),
    prisma.standaloneInvoice.count({
      where: {
        business_id,
        deleted_at: null,
        status: { in: ["SENT", "PARTIAL"] },
        due_date: { lt: now },
      },
    }),
  ]);

  const getCount = (status: StandaloneInvoiceStatus) =>
    statusCounts.find(s => s.status === status)?._count?.id || 0;

  return {
    totalInvoices: totals._count?.id || 0,
    draftCount: getCount("DRAFT"),
    sentCount: getCount("SENT"),
    paidCount: getCount("PAID"),
    overdueCount,
    totalRevenue: Number(totals._sum?.total_amount || 0),
    totalOutstanding: Number(totals._sum?.balance_due || 0),
  };
}
