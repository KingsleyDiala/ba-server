import Handlebars from "handlebars";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import prisma from "../../../prismaClient.js";
import { TrainingInvoice, InvoiceType, InvoiceStatus, Prisma } from "@prisma/client";
import { Browser, Page } from "puppeteer";
import { getPuppeteerBrowser } from "@/utils/puppeteer-browser.js";
import { Decimal } from "@prisma/client/runtime/library";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { getCompanySettings } from "./companySettings.js";
import { getReceiptPDFService } from "./receiptService.js";
import { getGutschriftPDFService } from "./gutschriftService.js";
import { buildOpeningHours } from "@/utils/opening-hours.js";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { env } from "@/config/env.js";
import QRCode from "qrcode";

/**
 * Generate EPC QR Code data string for SEPA bank transfers
 * Format: EPC QR Code Version 002 (European Payments Council)
 *
 * @param iban - IBAN of the beneficiary
 * @param bic - BIC/SWIFT code (optional in SEPA)
 * @param beneficiary - Name of the beneficiary (max 70 chars)
 * @param amount - Amount in EUR
 * @param reference - Payment reference (max 140 chars)
 * @returns EPC QR code data string or null if invalid
 */
function generateEpcQrData(
  iban: string,
  bic: string,
  beneficiary: string,
  amount: number,
  reference: string
): string | null {
  // Clean IBAN - remove spaces and convert to uppercase
  const cleanIban = iban?.replace(/\s/g, "").toUpperCase() || "";

  // Validate IBAN (basic check - starts with 2 letters + numbers)
  if (!cleanIban || !/^[A-Z]{2}[0-9A-Z]+$/.test(cleanIban)) {
    return null;
  }

  // Amount must be positive
  const numericAmount = typeof amount === "number" ? amount : parseFloat(String(amount));
  if (isNaN(numericAmount) || numericAmount <= 0) {
    return null;
  }

  // EPC QR Code format (version 002)
  const lines = [
    "BCD", // Service Tag (fixed)
    "002", // Version
    "1", // Character set (1 = UTF-8)
    "SCT", // Identification (SEPA Credit Transfer)
    (bic || "").toUpperCase(), // BIC (optional in SEPA)
    (beneficiary || "").substring(0, 70), // Beneficiary name (max 70 chars)
    cleanIban, // IBAN
    `EUR${numericAmount.toFixed(2)}`, // Amount in EUR format
    "", // Purpose code (optional)
    (reference || "").substring(0, 140), // Reference (max 140 chars)
    "", // Display text (optional)
  ];

  return lines.join("\n");
}

/**
 * Generate EPC QR Code as base64 PNG data URL
 *
 * @param iban - IBAN of the beneficiary
 * @param bic - BIC/SWIFT code
 * @param beneficiary - Name of the beneficiary
 * @param amount - Amount in EUR
 * @param reference - Payment reference (invoice number)
 * @returns Base64 data URL of the QR code PNG, or null if generation fails
 */
async function generateEpcQrCodeDataUrl(
  iban: string,
  bic: string,
  beneficiary: string,
  amount: number,
  reference: string
): Promise<string | null> {
  const qrData = generateEpcQrData(iban, bic, beneficiary, amount, reference);

  if (!qrData) {
    return null;
  }

  try {
    // Generate QR code as base64 PNG data URL
    // Size 200x200 for good quality when scaled down to 100x100 in PDF
    const dataUrl = await QRCode.toDataURL(qrData, {
      errorCorrectionLevel: "M",
      type: "image/png",
      width: 200,
      margin: 1,
    });
    return dataUrl;
  } catch (error) {
    console.error("Error generating EPC QR code:", error);
    return null;
  }
}

// S3 client for fetching files directly
const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

/**
 * Result from fetching an image from S3
 */
interface S3ImageResult {
  dataUri: string;
  isSvg: boolean;
  svgContent: string;
}

/**
 * Fetch an image from S3 using AWS SDK and convert to base64 data URI for embedding in PDFs.
 * This uses direct S3 access with credentials, which works even for private buckets.
 * For SVG files, also returns the raw SVG content for inline embedding (better PDF rendering).
 *
 * @param fileRecord - The File record with bucket, file_name, and type
 * @returns Object with dataUri, isSvg flag, and svgContent for inline embedding
 */
async function fetchS3ImageAsBase64(
  fileRecord:
    | {
        bucket: string;
        file_name: string;
        type: string;
      }
    | null
    | undefined
): Promise<S3ImageResult> {
  const emptyResult: S3ImageResult = { dataUri: "", isSvg: false, svgContent: "" };

  if (!fileRecord) {
    return emptyResult;
  }

  try {
    const command = new GetObjectCommand({
      Bucket: fileRecord.bucket,
      Key: fileRecord.file_name,
    });

    const response = await s3Client.send(command);

    if (!response.Body) {
      return emptyResult;
    }

    // Convert stream to buffer
    const chunks: Uint8Array[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);

    const contentType = fileRecord.type || response.ContentType || "image/png";
    const isSvg = contentType.includes("svg");

    // For SVG, return both base64 and raw content
    if (isSvg) {
      const svgContent = buffer.toString("utf-8");
      const base64 = buffer.toString("base64");
      return {
        dataUri: `data:${contentType};base64,${base64}`,
        isSvg: true,
        svgContent: svgContent,
      };
    }

    // For other image types, just return base64 data URI
    const base64 = buffer.toString("base64");
    return {
      dataUri: `data:${contentType};base64,${base64}`,
      isSvg: false,
      svgContent: "",
    };
  } catch (error) {
    console.error("Error fetching logo from S3:", error);
    return emptyResult;
  }
}

// Parameters for getAllInvoicesService
interface GetAllInvoicesParams {
  id?: string;
  page?: number;
  limit?: number;
  status?: InvoiceStatus;
  studentId?: string;
  benefactorId?: string;
  search?: string;
}

// Invoice title based on type
const INVOICE_TITLES: Record<InvoiceType, string> = {
  REGISTRATION: "ANMELDERECHNUNG",
  ADVANCE_PAYMENT: "VORAUSZAHLUNG",
  SERVICE: "RECHNUNG",
  CREDIT_NOTE: "GUTSCHRIFT",
  STATEMENT: "KONTOAUSZUG",
  RECEIPT: "QUITTUNG",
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

// Return all invoices with pagination
async function getAllInvoicesService(params: GetAllInvoicesParams) {
  const { id, page = 1, limit = 100, status, studentId, benefactorId, search } = params;

  // Build where clause
  const where: Prisma.TrainingInvoiceWhereInput = {
    deleted_at: null,
    ...(id && { id }),
    ...(status && { status }),
    ...(studentId && { student_id: studentId }),
    ...(benefactorId && { benefactor_id: benefactorId }),
    ...(search && {
      OR: [
        { invoice_number_formatted: { contains: search, mode: "insensitive" as const } },
        { student: { first_name: { contains: search, mode: "insensitive" as const } } },
        { student: { last_name: { contains: search, mode: "insensitive" as const } } },
        { benefactor: { name: { contains: search, mode: "insensitive" as const } } },
      ],
    }),
  };

  // Run queries in parallel for better performance
  const [invoices, total] = await Promise.all([
    prisma.trainingInvoice.findMany({
      where,
      include: {
        student: true,
        benefactor: true,
        invoice_line_items: true,
        credit_transactions: true,
      },
      orderBy: { created_at: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.trainingInvoice.count({ where }),
  ]);

  return { invoices, total, page, limit };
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

  // First check the invoice type to route to the correct PDF generator
  const invoiceCheck = await prisma.trainingInvoice.findUnique({
    where: { id },
    select: { invoice_type: true },
  });

  if (!invoiceCheck) {
    throw new NotFoundError("Invoice not found");
  }

  // Use the receipt-specific PDF generator for RECEIPT type
  if (invoiceCheck.invoice_type === InvoiceType.RECEIPT) {
    return getReceiptPDFService(id);
  }

  // Use the gutschrift-specific PDF generator for CREDIT_NOTE type
  if (invoiceCheck.invoice_type === InvoiceType.CREDIT_NOTE) {
    return getGutschriftPDFService(id);
  }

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

  // Get company settings from database
  const companySettings = await getCompanySettings();

  // Get branch info (from student or use company settings as fallback)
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

  // Determine if draft
  const isDraft = invoice.status === "DRAFT";

  // Calculate amount paid for display
  const amountPaid = Number(invoice.amount_paid || 0);
  const amountPaidDisplay = amountPaid > 0 ? formatGermanNumber(amountPaid) : "";

  // Fetch logo directly from S3 and convert to base64 for PDF embedding
  const logoResult = await fetchS3ImageAsBase64(companySettings.logo_file);

  // Generate EPC QR code for bank transfer (only for unpaid, non-voided, non-draft invoices)
  let qrCodeDataUrl: string | null = null;
  const shouldShowQrCode =
    !isPaid && !isVoid && !isDraft && balanceDue > 0 && companySettings.bank_iban;

  if (shouldShowQrCode) {
    qrCodeDataUrl = await generateEpcQrCodeDataUrl(
      companySettings.bank_iban || "",
      companySettings.bank_bic || "",
      companySettings.bank_account_holder || companySettings.company_name || "",
      balanceDue,
      invoice.invoice_number_formatted ||
        `${invoice.invoice_prefix}-${invoice.invoice_year}-${String(invoice.invoice_sequence || invoice.invoice_number).padStart(5, "0")}`
    );
  }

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
      delivery_date: formatGermanDate(invoice.delivery_date || invoice.issue_date),
      service_period: formatGermanDate(invoice.issue_date), // Could be enhanced with actual period
      payment_terms: String(companySettings.invoice_payment_terms_days || 14),
      items: invoiceItems,
      subtotal_net: formatGermanNumber(subtotalNet),
      vat_rate: String(Math.round((Number(companySettings.default_tax_rate) || 0.19) * 100)),
      vat_amount: formatGermanNumber(taxAmount),
      total_gross: formatGermanNumber(totalGross),
      amount_due: formatGermanNumber(balanceDue),
      amount_paid_display: amountPaidDisplay,
      is_paid: isPaid,
      is_overdue: isOverdue,
      is_void: isVoid,
      is_draft: isDraft,
      payment_status: isVoid
        ? "voided"
        : isPaid
          ? "paid"
          : isOverdue
            ? "overdue"
            : isDraft
              ? "draft"
              : "pending",
      payment_date: invoice.paid_at ? formatGermanDate(invoice.paid_at) : "",
      overdue_days: overdueDays,
      late_fee_rate: "5",
      voided_at: invoice.voided_at ? formatGermanDate(invoice.voided_at) : "",
      void_reason: invoice.void_reason || "",
      credit_note_number: "", // Could be fetched from related credit note
      is_advance_payment: invoiceType === InvoiceType.ADVANCE_PAYMENT,
      is_service: invoiceType === InvoiceType.SERVICE,
      // Show bank details unless voided, or if setting is enabled and invoice is paid
      show_bank_details: !isVoid && (!companySettings.invoice_hide_bank_when_paid || !isPaid),
    },
    branch: {
      // Prefer branch data, fall back to company settings
      name: branch?.name || companySettings.company_name,
      logo_url: logoResult.dataUri,
      logo_is_svg: logoResult.isSvg,
      logo_svg_content: logoResult.svgContent,
      address: branch?.address || companySettings.address || "",
      postcode: branch?.postcode || companySettings.postcode || "",
      city: branch?.city || companySettings.city || "",
      phone: branch?.phone || companySettings.company_phone_1 || "",
      email: branch?.email || companySettings.company_email || "",
      website: companySettings.company_website || "",
      // Legal information from company settings
      vat_number: companySettings.vat_number || "",
      tax_number: companySettings.tax_id || "",
      owner_name: companySettings.managing_directors || "",
      court_jurisdiction: companySettings.registration_court || companySettings.city || "",
      registration_number: companySettings.registration_number || "",
      accounting_contact: "Buchhaltung",
      accounting_email: companySettings.company_email || "",
      // Display toggles for invoice
      show_tax_id: companySettings.invoice_show_tax_id !== false,
      show_vat_number: companySettings.invoice_show_vat_number !== false,
      show_registration: companySettings.invoice_show_registration === true,
      show_court: companySettings.invoice_show_court === true,
      show_directors: companySettings.invoice_show_directors === true,
      show_contact: companySettings.invoice_show_contact === true,
    },
    // Custom invoice texts
    custom_texts: {
      footer_text: companySettings.invoice_footer_text || "",
      payment_instructions: companySettings.invoice_payment_instructions || "",
      terms_conditions: companySettings.invoice_terms_conditions || "",
      legal_disclaimer: companySettings.invoice_legal_disclaimer || "",
    },
    customer: invoice.student_id
      ? {
          salutation: invoice.student?.salutation || "",
          first_name: invoice.student?.first_name || "",
          last_name: invoice.student?.last_name || "",
          address: invoice.student?.address || "",
          postcode: invoice.student?.postcode || "",
          city: invoice.student?.city || "",
          company: "",
          number: invoice.student?.id || invoice.student_id, // Student ID is the student number
        }
      : {
          salutation: "", // Benefactors don't have salutation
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
      name: companySettings.bank_name || "",
      iban: companySettings.bank_iban || "",
      bic: companySettings.bank_bic || "",
      account_holder: companySettings.bank_account_holder || companySettings.company_name,
    },
    document: {
      id: invoice.id,
      generated_date: formatGermanDate(new Date()),
    },
    opening_hours: buildOpeningHours(companySettings),
    // EPC QR code for bank transfer (only shown for unpaid invoices with amount due)
    qr_code_data_url: qrCodeDataUrl,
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
    margin: { top: "0", right: "0", bottom: "0", left: "0" }, // Template has built-in padding
  });

  await page.close();
  // Note: Do NOT close browser - it's a shared singleton managed by getPuppeteerBrowser()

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

/**
 * Regenerate all invoice PDFs with the updated template design
 * This function fetches all non-RECEIPT and non-CREDIT_NOTE invoices and regenerates their PDFs
 * (RECEIPT and CREDIT_NOTE types have their own regeneration functions)
 */
async function regenerateAllInvoicePDFs(): Promise<{
  total: number;
  success: number;
  failed: number;
  errors: Array<{ invoiceId: string; error: string }>;
}> {
  // Find all invoices that use the rechnung.html template (excluding RECEIPT and CREDIT_NOTE)
  const invoices = await prisma.trainingInvoice.findMany({
    where: {
      invoice_type: {
        notIn: [InvoiceType.RECEIPT, InvoiceType.CREDIT_NOTE],
      },
      deleted_at: null,
    },
    select: {
      id: true,
      invoice_number_formatted: true,
      invoice_type: true,
    },
  });

  const results = {
    total: invoices.length,
    success: 0,
    failed: 0,
    errors: [] as Array<{ invoiceId: string; error: string }>,
  };

  console.log(`🔄 Starting regeneration of ${invoices.length} invoice PDFs...`);

  for (const invoice of invoices) {
    try {
      console.log(
        `  📄 Regenerating PDF for ${invoice.invoice_type} ${invoice.invoice_number_formatted}...`
      );

      // Generate new PDF
      const pdfBuffer = await getInvoicePDFService(invoice.id);

      // Upload to S3 and update invoice record
      const { uploadFileService } = await import("./files-service.js");
      const fileName = `Rechnung-${invoice.invoice_number_formatted}.pdf`;

      const file = {
        name: fileName,
        data: pdfBuffer,
        mimetype: "application/pdf",
        size: pdfBuffer.length,
      };

      const { fileRecord } = await uploadFileService({
        file,
        bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
      });

      // Connect new file to invoice
      await prisma.trainingInvoice.update({
        where: { id: invoice.id },
        data: { file: { connect: { id: fileRecord.id } } },
      });

      results.success++;
      console.log(`  ✅ Success: ${invoice.invoice_number_formatted}`);
    } catch (error) {
      results.failed++;
      const errorMessage = error instanceof Error ? error.message : String(error);
      results.errors.push({ invoiceId: invoice.id, error: errorMessage });
      console.error(`  ❌ Failed: ${invoice.invoice_number_formatted} - ${errorMessage}`);
    }
  }

  console.log(`\n📊 Regeneration complete:`);
  console.log(`   Total: ${results.total}`);
  console.log(`   Success: ${results.success}`);
  console.log(`   Failed: ${results.failed}`);

  return results;
}

/**
 * Regenerate PDFs for all OPEN invoices (SENT, OVERDUE status)
 * Used to update invoices with new features like QR codes
 */
async function regenerateOpenInvoicePDFs(): Promise<{
  total: number;
  success: number;
  failed: number;
  errors: Array<{ invoiceId: string; error: string }>;
}> {
  // Find all open invoices (SENT or OVERDUE, excluding RECEIPT and CREDIT_NOTE types)
  const invoices = await prisma.trainingInvoice.findMany({
    where: {
      status: { in: [InvoiceStatus.SENT, InvoiceStatus.OVERDUE] },
      invoice_type: {
        notIn: [InvoiceType.RECEIPT, InvoiceType.CREDIT_NOTE],
      },
      deleted_at: null,
    },
    select: {
      id: true,
      invoice_number_formatted: true,
      invoice_type: true,
      status: true,
    },
  });

  const results = {
    total: invoices.length,
    success: 0,
    failed: 0,
    errors: [] as Array<{ invoiceId: string; error: string }>,
  };

  console.log(`🔄 Starting regeneration of ${invoices.length} OPEN invoice PDFs...`);

  for (const invoice of invoices) {
    try {
      console.log(
        `  📄 Regenerating PDF for ${invoice.invoice_type} ${invoice.invoice_number_formatted} (${invoice.status})...`
      );

      // Generate new PDF
      const pdfBuffer = await getInvoicePDFService(invoice.id);

      // Upload to S3 and update invoice record
      const { uploadFileService } = await import("./files-service.js");
      const fileName = `Rechnung-${invoice.invoice_number_formatted}.pdf`;

      const file = {
        name: fileName,
        data: pdfBuffer,
        mimetype: "application/pdf",
        size: pdfBuffer.length,
      };

      const { fileRecord } = await uploadFileService({
        file,
        bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
      });

      // Connect new file to invoice
      await prisma.trainingInvoice.update({
        where: { id: invoice.id },
        data: { file: { connect: { id: fileRecord.id } } },
      });

      results.success++;
      console.log(`  ✅ Success: ${invoice.invoice_number_formatted}`);
    } catch (error) {
      results.failed++;
      const errorMessage = error instanceof Error ? error.message : String(error);
      results.errors.push({ invoiceId: invoice.id, error: errorMessage });
      console.error(`  ❌ Failed: ${invoice.invoice_number_formatted} - ${errorMessage}`);
    }
  }

  console.log(`\n📊 Open invoice regeneration complete:`);
  console.log(`   Total: ${results.total}`);
  console.log(`   Success: ${results.success}`);
  console.log(`   Failed: ${results.failed}`);

  return results;
}

/**
 * Get filter dependencies for the invoice page
 * Returns students and benefactors for filtering invoices
 */
async function getInvoiceFilterDependencies() {
  const [students, benefactors] = await Promise.all([
    prisma.student.findMany({
      where: {
        deleted_at: null,
      },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        email: true,
        image: {
          select: {
            url: true,
          },
        },
      },
      orderBy: [{ first_name: "asc" }, { last_name: "asc" }],
    }),
    prisma.benefactor.findMany({
      where: {
        deleted_at: null,
        archived_at: null,
      },
      select: {
        id: true,
        name: true,
        email: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  // Transform to include avatar URL
  const transformedStudents = students.map(student => ({
    id: student.id,
    first_name: student.first_name,
    last_name: student.last_name,
    email: student.email,
    avatar: student.image?.url ?? null,
  }));

  return {
    students: transformedStudents,
    benefactors,
  };
}

export {
  getAllInvoicesService,
  getInvoicePDFService,
  createInvoiceService,
  updateInvoiceService,
  deleteInvoicesService,
  checkInvoiceExist,
  validateInvoice,
  regenerateAllInvoicePDFs,
  regenerateOpenInvoicePDFs,
  getInvoiceFilterDependencies,
};
