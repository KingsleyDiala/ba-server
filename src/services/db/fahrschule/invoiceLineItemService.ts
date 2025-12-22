import { Decimal } from "@prisma/client/runtime/library";
import { v4 as uuidv4 } from "uuid";
import { NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import prisma from "../../../prismaClient.js";
import { CoverageCategory, Prisma } from "@prisma/client";

/**
 * Invoice Line Item Service
 * Manages individual line items on training invoices for detailed billing
 */

const invoiceLineItemInclude: Prisma.invoice_line_itemsInclude = {
  TrainingInvoice: true,
  coupons: true,
};

async function getInvoiceLineItemsService(invoiceId: string) {
  return prisma.invoice_line_items.findMany({
    where: { invoice_id: invoiceId },
    include: invoiceLineItemInclude,
    orderBy: { created_at: "asc" },
  });
}

async function getInvoiceLineItemService(id: string) {
  const record = await prisma.invoice_line_items.findUnique({
    where: { id },
    include: invoiceLineItemInclude,
  });
  if (!record) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Invoice line item"));
  }
  return record;
}

async function createInvoiceLineItemService(data: InvoiceLineItemCreateInput) {
  const invoice = await prisma.trainingInvoice.findUnique({
    where: { id: data.invoice_id },
  });
  if (!invoice) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Invoice"));
  }

  const unitPrice = new Decimal(data.unit_price);
  const taxRate = data.tax_rate ? new Decimal(data.tax_rate) : new Decimal(0.19);
  const quantity = data.quantity || 1;

  const lineTotal = unitPrice.times(quantity);
  const lineTax = lineTotal.times(taxRate);

  const lineItem = await prisma.invoice_line_items.create({
    data: {
      id: uuidv4(),
      TrainingInvoice: { connect: { id: data.invoice_id } },
      description: data.description,
      quantity,
      unit_price: unitPrice,
      tax_rate: taxRate,
      line_total: lineTotal,
      line_tax: lineTax,
      category: data.category || "ALL",
      ...(data.appointment_id && { appointment_id: data.appointment_id }),
      ...(data.class_id && { class_id: data.class_id }),
    },
    include: invoiceLineItemInclude,
  });

  await recalculateInvoiceTotals(data.invoice_id);
  return lineItem;
}

async function updateInvoiceLineItemService(id: string, data: InvoiceLineItemUpdateInput) {
  const existing = await prisma.invoice_line_items.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Invoice line item"));
  }

  const unitPrice =
    data.unit_price !== undefined ? new Decimal(data.unit_price) : existing.unit_price;
  const taxRate = data.tax_rate !== undefined ? new Decimal(data.tax_rate) : existing.tax_rate;
  const quantity = data.quantity !== undefined ? data.quantity : existing.quantity;

  const lineTotal = unitPrice.times(quantity);
  const lineTax = lineTotal.times(taxRate);

  const lineItem = await prisma.invoice_line_items.update({
    where: { id },
    data: {
      ...(data.description !== undefined && { description: data.description }),
      ...(data.quantity !== undefined && { quantity: data.quantity }),
      ...(data.unit_price !== undefined && { unit_price: unitPrice }),
      ...(data.tax_rate !== undefined && { tax_rate: taxRate }),
      ...(data.category !== undefined && { category: data.category }),
      line_total: lineTotal,
      line_tax: lineTax,
    },
    include: invoiceLineItemInclude,
  });

  await recalculateInvoiceTotals(existing.invoice_id);
  return lineItem;
}

async function deleteInvoiceLineItemService(id: string) {
  const existing = await prisma.invoice_line_items.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Invoice line item"));
  }

  await prisma.invoice_line_items.delete({ where: { id } });
  await recalculateInvoiceTotals(existing.invoice_id);
  return true;
}

async function recalculateInvoiceTotals(invoiceId: string) {
  const lineItems = await prisma.invoice_line_items.findMany({
    where: { invoice_id: invoiceId },
  });

  let subtotal = new Decimal(0);
  let taxAmount = new Decimal(0);

  for (const item of lineItems) {
    subtotal = subtotal.plus(item.line_total);
    taxAmount = taxAmount.plus(item.line_tax);
  }

  const totalAmount = subtotal.plus(taxAmount);
  const invoice = await prisma.trainingInvoice.findUnique({
    where: { id: invoiceId },
    select: { amount_paid: true },
  });

  const amountPaid = invoice?.amount_paid || new Decimal(0);
  const balanceDue = totalAmount.minus(amountPaid);

  await prisma.trainingInvoice.update({
    where: { id: invoiceId },
    data: { subtotal, tax_amount: taxAmount, total_amount: totalAmount, balance_due: balanceDue },
  });

  return { subtotal, taxAmount, totalAmount, balanceDue };
}

export {
  getInvoiceLineItemsService,
  getInvoiceLineItemService,
  createInvoiceLineItemService,
  updateInvoiceLineItemService,
  deleteInvoiceLineItemService,
  recalculateInvoiceTotals,
};

export type InvoiceLineItemCreateInput = {
  invoice_id: string;
  description: string;
  quantity?: number;
  unit_price: Decimal | number;
  tax_rate?: Decimal | number;
  category?: CoverageCategory;
  appointment_id?: string;
  class_id?: string;
};

export type InvoiceLineItemUpdateInput = {
  description?: string;
  quantity?: number;
  unit_price?: Decimal | number;
  tax_rate?: Decimal | number;
  category?: CoverageCategory;
};
