/**
 * Recurring Invoice Service
 * Handles recurring invoice schedule management
 */

import { Decimal } from "@prisma/client/runtime/library";
import {
  RecurrenceFrequency,
  RecurringScheduleStatus,
  StandaloneInvoiceStatus,
  StandaloneInvoiceType,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError, BadRequestError } from "../../../middleware/appError.js";
import { logger } from "../../../utils/logger.js";
import { addDays, addWeeks, addMonths, addYears, startOfDay } from "date-fns";

// ============================================================
// Types
// ============================================================

export interface CreateRecurringScheduleInput {
  business_id: string;
  customer_id: string;
  name: string;
  frequency: RecurrenceFrequency;
  interval?: number;
  anchor_date: string | Date;
  end_date?: string | Date | null;
  max_occurrences?: number | null;
  invoice_prefix: string;
  payment_terms_days?: number;
  notes?: string | null;
  auto_send?: boolean;
  line_items: Array<{
    product_id?: string | null;
    description: string;
    quantity: number;
    unit_price: number;
    tax_rate?: number;
  }>;
}

export interface UpdateRecurringScheduleInput {
  name?: string;
  frequency?: RecurrenceFrequency;
  interval?: number;
  end_date?: string | Date | null;
  max_occurrences?: number | null;
  payment_terms_days?: number;
  notes?: string | null;
  auto_send?: boolean;
  line_items?: Array<{
    product_id?: string | null;
    description: string;
    quantity: number;
    unit_price: number;
    tax_rate?: number;
  }>;
}

export interface RecurringScheduleFilters {
  business_id: string;
  status?: RecurringScheduleStatus;
  customer_id?: string;
  limit?: number;
  offset?: number;
}

// ============================================================
// Frequency Calculations
// ============================================================

/**
 * Calculate the next run date based on frequency and interval
 */
export function calculateNextRunDate(
  currentDate: Date,
  frequency: RecurrenceFrequency,
  interval: number = 1
): Date {
  const baseDate = startOfDay(currentDate);

  switch (frequency) {
    case RecurrenceFrequency.WEEKLY:
      return addWeeks(baseDate, interval);

    case RecurrenceFrequency.BIWEEKLY:
      return addWeeks(baseDate, 2 * interval);

    case RecurrenceFrequency.MONTHLY:
      return addMonths(baseDate, interval);

    case RecurrenceFrequency.QUARTERLY:
      return addMonths(baseDate, 3 * interval);

    case RecurrenceFrequency.SEMI_ANNUALLY:
      return addMonths(baseDate, 6 * interval);

    case RecurrenceFrequency.ANNUALLY:
      return addYears(baseDate, interval);

    case RecurrenceFrequency.CUSTOM:
      // For custom, treat interval as days
      return addDays(baseDate, interval);

    default:
      return addMonths(baseDate, interval);
  }
}

/**
 * Get human-readable frequency label
 */
export function getFrequencyLabel(
  frequency: RecurrenceFrequency,
  interval: number = 1,
  language: string = "de"
): string {
  const labels: Record<RecurrenceFrequency, Record<string, string>> = {
    WEEKLY: {
      de: interval === 1 ? "Wöchentlich" : `Alle ${interval} Wochen`,
      en: interval === 1 ? "Weekly" : `Every ${interval} weeks`,
    },
    BIWEEKLY: { de: "Alle 2 Wochen", en: "Every 2 weeks" },
    MONTHLY: {
      de: interval === 1 ? "Monatlich" : `Alle ${interval} Monate`,
      en: interval === 1 ? "Monthly" : `Every ${interval} months`,
    },
    QUARTERLY: { de: "Vierteljährlich", en: "Quarterly" },
    SEMI_ANNUALLY: { de: "Halbjährlich", en: "Semi-annually" },
    ANNUALLY: {
      de: interval === 1 ? "Jährlich" : `Alle ${interval} Jahre`,
      en: interval === 1 ? "Annually" : `Every ${interval} years`,
    },
    CUSTOM: { de: `Alle ${interval} Tage`, en: `Every ${interval} days` },
  };

  return labels[frequency]?.[language] || labels[frequency]?.de || frequency;
}

// ============================================================
// Schedule CRUD
// ============================================================

/**
 * Get all recurring schedules for a business
 */
export async function getAllRecurringSchedulesService(filters: RecurringScheduleFilters): Promise<{
  data: Array<{
    id: string;
    name: string;
    customer: { id: string; name: string };
    frequency: RecurrenceFrequency;
    interval: number;
    status: RecurringScheduleStatus;
    next_run_date: Date;
    occurrences_count: number;
    max_occurrences: number | null;
    total_amount: number;
    auto_send: boolean;
  }>;
  total: number;
}> {
  const where = {
    business_id: filters.business_id,
    ...(filters.status && { status: filters.status }),
    ...(filters.customer_id && { customer_id: filters.customer_id }),
  };

  const [schedules, total] = await Promise.all([
    prisma.recurringInvoiceSchedule.findMany({
      where,
      include: {
        customer: {
          select: { id: true, name: true },
        },
        line_items: true,
      },
      orderBy: { created_at: "desc" },
      take: filters.limit || 50,
      skip: filters.offset || 0,
    }),
    prisma.recurringInvoiceSchedule.count({ where }),
  ]);

  return {
    data: schedules.map(schedule => {
      const totalAmount = schedule.line_items.reduce((sum, item) => {
        const lineTotal = Number(item.quantity) * Number(item.unit_price);
        const tax = lineTotal * Number(item.tax_rate ?? 0.19);
        return sum + lineTotal + tax;
      }, 0);

      return {
        id: schedule.id,
        name: schedule.name,
        customer: schedule.customer,
        frequency: schedule.frequency,
        interval: schedule.interval,
        status: schedule.status,
        next_run_date: schedule.next_run_date,
        occurrences_count: schedule.occurrences_count,
        max_occurrences: schedule.max_occurrences,
        total_amount: totalAmount,
        auto_send: schedule.auto_send,
      };
    }),
    total,
  };
}

/**
 * Get a single recurring schedule
 */
export async function getRecurringScheduleService(
  scheduleId: string,
  businessId: string
): Promise<typeof schedule> {
  const schedule = await prisma.recurringInvoiceSchedule.findUnique({
    where: { id: scheduleId, business_id: businessId },
    include: {
      customer: true,
      line_items: {
        include: { product: true },
      },
      generated_invoices: {
        select: {
          id: true,
          invoice_number_formatted: true,
          status: true,
          total_amount: true,
          issue_date: true,
        },
        orderBy: { created_at: "desc" },
        take: 10,
      },
    },
  });

  if (!schedule) {
    throw new NotFoundError("Recurring schedule not found");
  }

  return schedule;
}

/**
 * Create a new recurring schedule
 */
export async function createRecurringScheduleService(
  input: CreateRecurringScheduleInput
): Promise<typeof schedule> {
  // Validate customer belongs to business
  const customer = await prisma.customer.findFirst({
    where: { id: input.customer_id, business_id: input.business_id, deleted_at: null },
  });

  if (!customer) {
    throw new NotFoundError("Customer not found");
  }

  // Validate line items
  if (!input.line_items || input.line_items.length === 0) {
    throw new BadRequestError("At least one line item is required");
  }

  const anchorDate = new Date(input.anchor_date);
  const nextRunDate =
    startOfDay(anchorDate) > startOfDay(new Date())
      ? startOfDay(anchorDate)
      : calculateNextRunDate(new Date(), input.frequency, input.interval || 1);

  const schedule = await prisma.recurringInvoiceSchedule.create({
    data: {
      business_id: input.business_id,
      customer_id: input.customer_id,
      name: input.name,
      frequency: input.frequency,
      interval: input.interval || 1,
      anchor_date: anchorDate,
      next_run_date: nextRunDate,
      end_date: input.end_date ? new Date(input.end_date) : null,
      max_occurrences: input.max_occurrences || null,
      invoice_prefix: input.invoice_prefix,
      payment_terms_days: input.payment_terms_days || 14,
      notes: input.notes || null,
      auto_send: input.auto_send ?? true,
      status: RecurringScheduleStatus.ACTIVE,
      line_items: {
        create: input.line_items.map((item, index) => ({
          product_id: item.product_id || null,
          description: item.description,
          quantity: new Decimal(item.quantity),
          unit_price: new Decimal(item.unit_price),
          tax_rate: new Decimal(item.tax_rate ?? 0.19),
          sort_order: index,
        })),
      },
    },
    include: {
      customer: true,
      line_items: true,
    },
  });

  logger.info(`Created recurring schedule ${schedule.id}`, {
    businessId: input.business_id,
    customerId: input.customer_id,
    frequency: input.frequency,
  });

  return schedule;
}

/**
 * Update a recurring schedule
 */
export async function updateRecurringScheduleService(
  scheduleId: string,
  businessId: string,
  input: UpdateRecurringScheduleInput
): Promise<typeof schedule> {
  const existing = await prisma.recurringInvoiceSchedule.findUnique({
    where: { id: scheduleId, business_id: businessId },
  });

  if (!existing) {
    throw new NotFoundError("Recurring schedule not found");
  }

  if (existing.status === RecurringScheduleStatus.CANCELLED) {
    throw new BadRequestError("Cannot update a cancelled schedule");
  }

  // If frequency or interval changed, recalculate next run date
  let nextRunDate = existing.next_run_date;
  if (input.frequency || input.interval) {
    const frequency = input.frequency || existing.frequency;
    const interval = input.interval || existing.interval;
    // Only recalculate if the next run date is in the past
    if (nextRunDate < new Date()) {
      nextRunDate = calculateNextRunDate(new Date(), frequency, interval);
    }
  }

  await prisma.$transaction(async tx => {
    // Update line items if provided
    if (input.line_items) {
      // Delete existing line items
      await tx.recurringScheduleItem.deleteMany({
        where: { schedule_id: scheduleId },
      });

      // Create new line items
      await tx.recurringScheduleItem.createMany({
        data: input.line_items.map((item, index) => ({
          schedule_id: scheduleId,
          product_id: item.product_id || null,
          description: item.description,
          quantity: new Decimal(item.quantity),
          unit_price: new Decimal(item.unit_price),
          tax_rate: new Decimal(item.tax_rate ?? 0.19),
          sort_order: index,
        })),
      });
    }

    // Update schedule
    await tx.recurringInvoiceSchedule.update({
      where: { id: scheduleId },
      data: {
        name: input.name,
        frequency: input.frequency,
        interval: input.interval,
        end_date:
          input.end_date !== undefined
            ? input.end_date
              ? new Date(input.end_date)
              : null
            : undefined,
        max_occurrences: input.max_occurrences !== undefined ? input.max_occurrences : undefined,
        payment_terms_days: input.payment_terms_days,
        notes: input.notes,
        auto_send: input.auto_send,
        next_run_date: nextRunDate,
      },
    });
  });

  const schedule = await getRecurringScheduleService(scheduleId, businessId);
  return schedule;
}

/**
 * Pause a recurring schedule
 */
export async function pauseRecurringScheduleService(
  scheduleId: string,
  businessId: string
): Promise<typeof schedule> {
  const existing = await prisma.recurringInvoiceSchedule.findUnique({
    where: { id: scheduleId, business_id: businessId },
  });

  if (!existing) {
    throw new NotFoundError("Recurring schedule not found");
  }

  if (existing.status !== RecurringScheduleStatus.ACTIVE) {
    throw new BadRequestError("Can only pause active schedules");
  }

  const schedule = await prisma.recurringInvoiceSchedule.update({
    where: { id: scheduleId },
    data: {
      status: RecurringScheduleStatus.PAUSED,
      paused_at: new Date(),
    },
    include: { customer: true, line_items: true },
  });

  logger.info(`Paused recurring schedule ${scheduleId}`);
  return schedule;
}

/**
 * Resume a paused schedule
 */
export async function resumeRecurringScheduleService(
  scheduleId: string,
  businessId: string
): Promise<typeof schedule> {
  const existing = await prisma.recurringInvoiceSchedule.findUnique({
    where: { id: scheduleId, business_id: businessId },
  });

  if (!existing) {
    throw new NotFoundError("Recurring schedule not found");
  }

  if (existing.status !== RecurringScheduleStatus.PAUSED) {
    throw new BadRequestError("Can only resume paused schedules");
  }

  // Recalculate next run date from now
  const nextRunDate = calculateNextRunDate(new Date(), existing.frequency, existing.interval);

  const schedule = await prisma.recurringInvoiceSchedule.update({
    where: { id: scheduleId },
    data: {
      status: RecurringScheduleStatus.ACTIVE,
      paused_at: null,
      next_run_date: nextRunDate,
    },
    include: { customer: true, line_items: true },
  });

  logger.info(`Resumed recurring schedule ${scheduleId}`);
  return schedule;
}

/**
 * Cancel a recurring schedule
 */
export async function cancelRecurringScheduleService(
  scheduleId: string,
  businessId: string
): Promise<typeof schedule> {
  const existing = await prisma.recurringInvoiceSchedule.findUnique({
    where: { id: scheduleId, business_id: businessId },
  });

  if (!existing) {
    throw new NotFoundError("Recurring schedule not found");
  }

  if (existing.status === RecurringScheduleStatus.CANCELLED) {
    throw new BadRequestError("Schedule is already cancelled");
  }

  const schedule = await prisma.recurringInvoiceSchedule.update({
    where: { id: scheduleId },
    data: {
      status: RecurringScheduleStatus.CANCELLED,
      cancelled_at: new Date(),
    },
    include: { customer: true, line_items: true },
  });

  logger.info(`Cancelled recurring schedule ${scheduleId}`);
  return schedule;
}

// ============================================================
// Invoice Generation
// ============================================================

/**
 * Generate an invoice from a recurring schedule
 */
export async function generateInvoiceFromScheduleService(
  scheduleId: string
): Promise<{ invoiceId: string; invoiceNumber: string }> {
  const schedule = await prisma.recurringInvoiceSchedule.findUnique({
    where: { id: scheduleId },
    include: {
      business: true,
      customer: true,
      line_items: {
        orderBy: { sort_order: "asc" },
      },
    },
  });

  if (!schedule) {
    throw new NotFoundError("Recurring schedule not found");
  }

  if (schedule.status !== RecurringScheduleStatus.ACTIVE) {
    throw new BadRequestError("Schedule is not active");
  }

  // Check if max occurrences reached
  if (schedule.max_occurrences && schedule.occurrences_count >= schedule.max_occurrences) {
    // Mark schedule as completed
    await prisma.recurringInvoiceSchedule.update({
      where: { id: scheduleId },
      data: { status: RecurringScheduleStatus.COMPLETED },
    });
    throw new BadRequestError("Maximum occurrences reached");
  }

  // Check if end date passed
  if (schedule.end_date && schedule.end_date < new Date()) {
    await prisma.recurringInvoiceSchedule.update({
      where: { id: scheduleId },
      data: { status: RecurringScheduleStatus.COMPLETED },
    });
    throw new BadRequestError("Schedule end date has passed");
  }

  // Generate invoice number
  const year = new Date().getFullYear();
  const lastInvoice = await prisma.standaloneInvoice.findFirst({
    where: {
      business_id: schedule.business_id,
      invoice_prefix: schedule.invoice_prefix,
      invoice_year: year,
    },
    orderBy: { invoice_sequence: "desc" },
    select: { invoice_sequence: true },
  });

  const sequence = (lastInvoice?.invoice_sequence || 0) + 1;
  const invoiceNumber = sequence;
  const invoiceNumberFormatted = `${schedule.invoice_prefix}-${year}-${String(sequence).padStart(5, "0")}`;

  // Calculate totals
  const lineItemsData = schedule.line_items.map((item, index) => {
    const lineTotal = Number(item.quantity) * Number(item.unit_price);
    const lineTax = lineTotal * Number(item.tax_rate ?? 0.19);
    return {
      product_id: item.product_id,
      description: item.description,
      quantity: item.quantity,
      unit_price: item.unit_price,
      tax_rate: item.tax_rate,
      line_total: new Decimal(lineTotal),
      line_tax: new Decimal(lineTax),
      sort_order: index,
    };
  });

  const subtotal = lineItemsData.reduce((sum, item) => sum + Number(item.line_total), 0);
  const taxAmount = lineItemsData.reduce((sum, item) => sum + Number(item.line_tax), 0);
  const totalAmount = subtotal + taxAmount;

  const issueDate = new Date();
  const dueDate = addDays(issueDate, schedule.payment_terms_days);

  // Create invoice and update schedule in transaction
  const result = await prisma.$transaction(async tx => {
    // Create invoice
    const invoice = await tx.standaloneInvoice.create({
      data: {
        business_id: schedule.business_id,
        customer_id: schedule.customer_id,
        invoice_number: invoiceNumber,
        invoice_prefix: schedule.invoice_prefix,
        invoice_year: year,
        invoice_sequence: sequence,
        invoice_number_formatted: invoiceNumberFormatted,
        invoice_type: StandaloneInvoiceType.INVOICE,
        status: schedule.auto_send ? StandaloneInvoiceStatus.SENT : StandaloneInvoiceStatus.DRAFT,
        issue_date: issueDate,
        due_date: dueDate,
        subtotal: new Decimal(subtotal),
        tax_amount: new Decimal(taxAmount),
        total_amount: new Decimal(totalAmount),
        balance_due: new Decimal(totalAmount),
        notes: schedule.notes,
        recurring_schedule_id: schedule.id,
        sent_at: schedule.auto_send ? new Date() : null,
        line_items: {
          create: lineItemsData,
        },
      },
    });

    // Calculate next run date
    const nextRunDate = calculateNextRunDate(
      schedule.next_run_date,
      schedule.frequency,
      schedule.interval
    );

    // Check if this was the last occurrence
    const newOccurrencesCount = schedule.occurrences_count + 1;
    const shouldComplete =
      (schedule.max_occurrences && newOccurrencesCount >= schedule.max_occurrences) ||
      (schedule.end_date && nextRunDate > schedule.end_date);

    // Update schedule
    await tx.recurringInvoiceSchedule.update({
      where: { id: scheduleId },
      data: {
        occurrences_count: newOccurrencesCount,
        next_run_date: nextRunDate,
        status: shouldComplete ? RecurringScheduleStatus.COMPLETED : undefined,
      },
    });

    return invoice;
  });

  logger.info(`Generated invoice ${invoiceNumberFormatted} from recurring schedule ${scheduleId}`);

  return {
    invoiceId: result.id,
    invoiceNumber: invoiceNumberFormatted,
  };
}

/**
 * Get schedules due for processing
 */
export async function getDueSchedulesService(): Promise<
  Array<{
    id: string;
    business_id: string;
    customer_id: string;
    name: string;
  }>
> {
  const now = new Date();

  return prisma.recurringInvoiceSchedule.findMany({
    where: {
      status: RecurringScheduleStatus.ACTIVE,
      next_run_date: { lte: now },
    },
    select: {
      id: true,
      business_id: true,
      customer_id: true,
      name: true,
    },
  });
}

export default {
  calculateNextRunDate,
  getFrequencyLabel,
  getAllRecurringSchedulesService,
  getRecurringScheduleService,
  createRecurringScheduleService,
  updateRecurringScheduleService,
  pauseRecurringScheduleService,
  resumeRecurringScheduleService,
  cancelRecurringScheduleService,
  generateInvoiceFromScheduleService,
  getDueSchedulesService,
};
