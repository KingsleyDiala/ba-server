import Handlebars from "handlebars";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import prisma from "../../../prismaClient.js";
import { TrainingInvoice, InvoiceType } from "@prisma/client";
import { Browser, Page } from "puppeteer";
import { getPuppeteerBrowser } from "@/utils/puppeteer-browser.js";
import { Decimal } from "@prisma/client/runtime/library";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// Invoice title based on type
const INVOICE_TITLES: Record<InvoiceType, string> = {
  REGISTRATION: "ANMELDERECHNUNG",
  ADVANCE_PAYMENT: "VORAUSZAHLUNG",
  SERVICE: "RECHNUNG",
  CREDIT_NOTE: "GUTSCHRIFT",
  STATEMENT: "KONTOAUSZUG",
};

// Get the directory name for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load the rechnung.html template
const templatePath = path.join(__dirname, "../../../templates/documents/rechnung.html");

// Register Handlebars helpers
Handlebars.registerHelper("formatCurrency", function (value: number | Decimal) {
  const num = typeof value === "number" ? value : Number(value);
  return num.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
});

// Return all invoices
async function getAllInvoicesService(props: { id?: string }) {
  const record = await prisma.trainingInvoice.findMany({
    where: { deleted_at: null, ...(props.id && { id: props.id }) },
    include: {
      student: true,
      benefactor: true,
      invoice_line_items: true,
      credit_transactions: true,
    },
  });
  return record;
}

// Format a number as German currency string (without € symbol)
function formatGermanNumber(value: number | Decimal | null | undefined): string {
  if (value === null || value === undefined) {
    return "0,00";
  }
  const num = typeof value === "number" ? value : Number(value);
  return num.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Format a German date string
function formatGermanDate(date: Date | null | undefined): string {
  if (!date) {
    return "";
  }
  return new Date(date).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

// Calculate invoice totals from line items
function calculateInvoiceTotals(
  lineItems: Array<{
    unit_price: Decimal;
    quantity: number;
    tax_rate: Decimal;
    line_total: Decimal;
    line_tax: Decimal;
    discount_amount?: Decimal | null;
  }>
) {
  let subtotalNet = new Decimal(0);
  let totalTax = new Decimal(0);
  let totalDiscount = new Decimal(0);

  for (const item of lineItems) {
    subtotalNet = subtotalNet.plus(item.line_total);
    totalTax = totalTax.plus(item.line_tax);
    if (item.discount_amount) {
      totalDiscount = totalDiscount.plus(item.discount_amount);
    }
  }

  const totalGross = subtotalNet.plus(totalTax);

  return {
    subtotalNet,
    totalTax,
    totalDiscount,
    totalGross,
  };
}

// Return single invoice PDF
async function getInvoicePDFService(id: string) {
  await validateInvoice(id);

  const invoice = await prisma.trainingInvoice.findUnique({
    where: { id },
    include: {
      student: {
        include: {
          branch: true,
          classes: true,
        },
      },
      benefactor: true,
      credit_transactions: true,
      invoice_line_items: {
        orderBy: { created_at: "asc" },
      },
    },
  });

  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  if (!invoice.student_id && !invoice.benefactor_id) {
    throw new BadRequestError(
      "Die Rechnung muss entweder einen Studenten oder einen Kostenträger haben."
    );
  }

  // Get branch info (from student or use defaults)
  const branch = invoice.student?.branch;

  // Calculate totals from line items if they exist, otherwise from credit transactions
  let calculatedTotals;
  let invoiceItems;

  if (invoice.invoice_line_items && invoice.invoice_line_items.length > 0) {
    // Use line items for proper German-compliant invoice
    calculatedTotals = calculateInvoiceTotals(invoice.invoice_line_items);

    invoiceItems = invoice.invoice_line_items.map((item, index) => ({
      position: index + 1,
      date: formatGermanDate(item.created_at),
      description: item.description,
      quantity: item.quantity,
      unit_price: formatGermanNumber(item.unit_price),
      total_price: formatGermanNumber(item.line_total),
      tax_rate: Number(item.tax_rate) * 100,
    }));
  } else {
    // Fallback to credit transactions (for backwards compatibility)
    let subtotal = new Decimal(0);
    for (const tx of invoice.credit_transactions) {
      subtotal = subtotal.plus(tx.amount.abs());
    }

    // Default 19% VAT for Germany
    const vatRate = new Decimal(0.19);
    const netAmount = subtotal.dividedBy(new Decimal(1).plus(vatRate));
    const taxAmount = subtotal.minus(netAmount);

    calculatedTotals = {
      subtotalNet: netAmount,
      totalTax: taxAmount,
      totalDiscount: new Decimal(0),
      totalGross: subtotal,
    };

    invoiceItems = invoice.credit_transactions.map((tx, index) => ({
      position: index + 1,
      date: formatGermanDate(tx.date || tx.created_at),
      description: tx.description || invoice.note || "Zahlung",
      quantity: 1,
      unit_price: formatGermanNumber(tx.amount.abs()),
      total_price: formatGermanNumber(tx.amount.abs()),
    }));
  }

  // Use stored totals if available, otherwise calculated
  const subtotalNet = invoice.subtotal
    ? Number(invoice.subtotal)
    : Number(calculatedTotals.subtotalNet);
  const taxAmount = invoice.tax_amount
    ? Number(invoice.tax_amount)
    : Number(calculatedTotals.totalTax);
  const totalGross = invoice.total_amount
    ? Number(invoice.total_amount)
    : Number(calculatedTotals.totalGross);
  const balanceDue = invoice.balance_due
    ? Number(invoice.balance_due)
    : totalGross - Number(invoice.amount_paid || 0);

  // Determine payment status
  const isPaid = invoice.status === "PAID";
  const isOverdue =
    invoice.status === "OVERDUE" ||
    (invoice.due_date && new Date(invoice.due_date) < new Date() && !isPaid);
  const isVoid = invoice.voided_at !== null;

  // Calculate overdue days
  let overdueDays = 0;
  if (isOverdue && invoice.due_date) {
    const now = new Date();
    const dueDate = new Date(invoice.due_date);
    overdueDays = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
  }

  // Get the first license class (from the classes relation)
  const licenseClass = invoice.student?.classes?.[0]?.name || "N/A";

  // Get invoice title based on type
  const invoiceType = invoice.invoice_type || InvoiceType.SERVICE;
  const invoiceTitle = INVOICE_TITLES[invoiceType];

  // Build template data
  const templateData = {
    invoice: {
      title: invoiceTitle,
      type: invoiceType,
      number:
        invoice.invoice_number_formatted ||
        `${invoice.invoice_prefix}-${invoice.invoice_year}-${String(invoice.invoice_sequence || invoice.invoice_number).padStart(5, "0")}`,
      date: formatGermanDate(invoice.issue_date),
      due_date: formatGermanDate(invoice.due_date),
      service_period: formatGermanDate(invoice.issue_date), // Could be enhanced with actual period
      payment_terms: "14",
      items: invoiceItems,
      subtotal_net: formatGermanNumber(subtotalNet),
      vat_rate: "19",
      vat_amount: formatGermanNumber(taxAmount),
      total_gross: formatGermanNumber(totalGross),
      amount_due: formatGermanNumber(balanceDue),
      is_paid: isPaid,
      is_overdue: isOverdue,
      is_void: isVoid,
      payment_status: isPaid ? "paid" : isOverdue ? "overdue" : "pending",
      payment_date: invoice.paid_at ? formatGermanDate(invoice.paid_at) : "",
      overdue_days: overdueDays,
      late_fee_rate: "5",
      voided_at: invoice.voided_at ? formatGermanDate(invoice.voided_at) : "",
      void_reason: invoice.void_reason || "",
      credit_note_number: "", // Could be fetched from related credit note
    },
    branch: {
      name: branch?.name || "BA Bildungsakademie GmbH",
      address: branch?.address || "Mittelhäuser Str. 70",
      postcode: branch?.postcode || "99089",
      city: branch?.city || "Erfurt",
      phone: branch?.phone || "0361 71014601",
      email: branch?.email || "service@ba-bildungsakademie.de",
      website: "www.ba-bildungsakademie.de",
      vat_number: "DE123456789", // Should come from branch/settings
      tax_number: "151/123/12345", // Should come from branch/settings
      owner_name: "Max Mustermann", // Should come from branch/settings
      court_jurisdiction: branch?.city || "Erfurt",
      accounting_contact: "Buchhaltung",
      accounting_email: branch?.email || "buchhaltung@ba-bildungsakademie.de",
    },
    customer: invoice.student_id
      ? {
          first_name: invoice.student?.first_name || "",
          last_name: invoice.student?.last_name || "",
          address: invoice.student?.address || "",
          postcode: invoice.student?.postcode || "",
          city: invoice.student?.city || "",
          company: "",
          number: invoice.student?.id || invoice.student_id, // Student ID is the student number
        }
      : {
          first_name: invoice.benefactor?.name || "",
          last_name: "",
          address: invoice.benefactor?.address || "",
          postcode: invoice.benefactor?.postcode || "",
          city: invoice.benefactor?.city || "",
          company: invoice.benefactor?.name || "",
          number: invoice.benefactor_id || "",
        },
    student: {
      first_name: invoice.student?.first_name || "",
      last_name: invoice.student?.last_name || "",
      license_class: licenseClass,
    },
    bank: {
      name: "Sparkasse Mittelthüringen", // Should come from branch/settings
      iban: "DE89 3704 0044 0532 0130 00", // Should come from branch/settings
      bic: "COBADEFFXXX", // Should come from branch/settings
    },
    document: {
      id: invoice.id,
      generated_date: formatGermanDate(new Date()),
    },
  };

  // Load and compile template
  const templateHtml = fs.readFileSync(templatePath, "utf-8");
  const template = Handlebars.compile(templateHtml);
  const renderedHtml = template(templateData);

  // Launch Puppeteer to generate PDF
  const browser: Browser = await getPuppeteerBrowser();
  const page: Page = await browser.newPage();
  await page.setContent(renderedHtml, { waitUntil: "networkidle0" });

  const pdfUint8Array: Uint8Array = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "20mm", right: "15mm", bottom: "20mm", left: "15mm" },
  });

  await page.close();
  await browser.close();

  const pdfBuffer: Buffer = Buffer.from(pdfUint8Array);

  return pdfBuffer;
}

// Update invoice
async function updateInvoiceService({ id, data }: { id: string; data: TrainingInvoice }) {
  const record = await prisma.trainingInvoice.update({
    where: { id: id },
    data: data,
  });

  return record;
}

// Create new invoice
async function createInvoiceService(data: TrainingInvoice) {
  const record = prisma.trainingInvoice.create({
    data: data,
  });

  return record;
}

// Delete invoice
async function deleteInvoicesService(ids: string[]): Promise<boolean> {
  await prisma.trainingInvoice.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return true;
}

// Check invoice exist
async function checkInvoiceExist(id: string): Promise<boolean> {
  const record = await prisma.student.findUnique({
    where: { id: id },
  });

  return record ? true : false;
}

async function validateInvoice(ids: string | string[]): Promise<void> {
  if (!ids) {
    throw new BadRequestError("Provide an invoice id.");
  }

  if (Array.isArray(ids)) {
    const records = await prisma.trainingInvoice.findMany({
      where: {
        id: { in: ids },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Check that all ids are valid
    if (records.length < ids.length) {
      // Extract missing ids
      const invoice = records.map(x => x.id);
      const invalidIds = ids.filter(id => !invoice.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(`Invalid invoices ids: ${invalidIds.join(", ")}`);
      }
    }
  } else {
    const record = await prisma.trainingInvoice.findUnique({
      where: { id: ids },
    });

    if (!record) {
      throw new NotFoundError(`Invalid invoice id: ${ids}`);
    }
  }
}

export {
  getAllInvoicesService,
  getInvoicePDFService,
  createInvoiceService,
  updateInvoiceService,
  deleteInvoicesService,
  checkInvoiceExist,
  validateInvoice,
};
