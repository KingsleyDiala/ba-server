import Handlebars from "handlebars";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import prisma from "../../../prismaClient.js";
import { InvoiceType, PaymentType } from "@prisma/client";
import { Browser, Page } from "puppeteer";
import { getPuppeteerBrowser } from "@/utils/puppeteer-browser.js";
import { Decimal } from "@prisma/client/runtime/library";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { v4 as uuidv4 } from "uuid";
import { getCompanySettings } from "./companySettings.js";
import { generateInvoiceNumber } from "./paymentService.js";
import { uploadFileService } from "./files-service.js";
import { env } from "@/config/env.js";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

// S3 client for fetching files directly
const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

// Get the directory name for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load the quittung.html template
const templatePath = path.join(__dirname, "../../../templates/documents/quittung.html");

// Register Handlebars helpers (same as invoiceService)
Handlebars.registerHelper("formatCurrency", function (value: number | Decimal) {
  const num = typeof value === "number" ? value : Number(value);
  return num.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
});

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

// Format day opening hours
function formatDayHours(
  isOpen: boolean | null | undefined,
  openTime: string | null | undefined,
  closeTime: string | null | undefined
): string | null {
  if (!isOpen) {
    return null;
  }
  if (!openTime || !closeTime) {
    return null;
  }
  return `${openTime} - ${closeTime}`;
}

// Build opening hours object from company settings
function buildOpeningHours(settings: {
  monday_is_open?: boolean | null;
  monday_open_time?: string | null;
  monday_close_time?: string | null;
  tuesday_is_open?: boolean | null;
  tuesday_open_time?: string | null;
  tuesday_close_time?: string | null;
  wednesday_is_open?: boolean | null;
  wednesday_open_time?: string | null;
  wednesday_close_time?: string | null;
  thursday_is_open?: boolean | null;
  thursday_open_time?: string | null;
  thursday_close_time?: string | null;
  friday_is_open?: boolean | null;
  friday_open_time?: string | null;
  friday_close_time?: string | null;
  saturday_is_open?: boolean | null;
  saturday_open_time?: string | null;
  saturday_close_time?: string | null;
  sunday_is_open?: boolean | null;
  sunday_open_time?: string | null;
  sunday_close_time?: string | null;
}) {
  const monday = formatDayHours(
    settings.monday_is_open,
    settings.monday_open_time,
    settings.monday_close_time
  );
  const tuesday = formatDayHours(
    settings.tuesday_is_open,
    settings.tuesday_open_time,
    settings.tuesday_close_time
  );
  const wednesday = formatDayHours(
    settings.wednesday_is_open,
    settings.wednesday_open_time,
    settings.wednesday_close_time
  );
  const thursday = formatDayHours(
    settings.thursday_is_open,
    settings.thursday_open_time,
    settings.thursday_close_time
  );
  const friday = formatDayHours(
    settings.friday_is_open,
    settings.friday_open_time,
    settings.friday_close_time
  );
  const saturday = formatDayHours(
    settings.saturday_is_open,
    settings.saturday_open_time,
    settings.saturday_close_time
  );
  const sunday = formatDayHours(
    settings.sunday_is_open,
    settings.sunday_open_time,
    settings.sunday_close_time
  );

  const hasHours = !!(monday || tuesday || wednesday || thursday || friday || saturday || sunday);

  return {
    has_hours: hasHours,
    monday,
    tuesday,
    wednesday,
    thursday,
    friday,
    saturday,
    sunday,
  };
}

// Map payment methods to German display names
const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: "Barzahlung",
  CARD: "Kartenzahlung",
  BANK_TRANSFER: "Überweisung",
  ONLINE: "Online-Zahlung",
  CREDIT: "Guthaben",
};

/**
 * Input for creating a receipt (Quittung)
 */
export interface CreateReceiptInput {
  student_id?: string;
  benefactor_id?: string;
  amount: Decimal | number;
  description?: string;
  payment_method?: string;
  gateway_reference?: string;
  gateway_provider?: string;
}

/**
 * Create a receipt (Quittung) for a payment received
 * This is used when:
 * 1. Student tops up their account
 * 2. Cash payment is recorded
 * 3. Card payment is processed
 */
export async function createReceiptService(
  data: CreateReceiptInput,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
) {
  // Validate that exactly one of student_id or benefactor_id is present
  if (!data.student_id && !data.benefactor_id) {
    throw new BadRequestError("Either student_id or benefactor_id is required");
  }
  if (data.student_id && data.benefactor_id) {
    throw new BadRequestError("Only one of student_id or benefactor_id should be provided");
  }

  const grossAmount = new Decimal(data.amount);
  if (grossAmount.lessThanOrEqualTo(0)) {
    throw new BadRequestError("Amount must be positive");
  }

  // Note: Top-ups/prepayments are NOT taxable transactions in Germany.
  // VAT is only due when the actual service is rendered.
  // Receipts (Quittungen) for top-ups show only the gross amount received.

  return await prisma.$transaction(async tx => {
    // Generate QU-prefixed receipt number
    const { prefix, year, sequence, formatted } = await generateInvoiceNumber(
      InvoiceType.RECEIPT,
      tx
    );

    // Create the receipt (as a RECEIPT type invoice)
    // No VAT breakdown for top-ups - they're prepayments, not taxable transactions
    const receipt = await tx.trainingInvoice.create({
      data: {
        ...(data.student_id && { student: { connect: { id: data.student_id } } }),
        ...(data.benefactor_id && { benefactor: { connect: { id: data.benefactor_id } } }),
        invoice_prefix: prefix,
        invoice_year: year,
        invoice_sequence: sequence,
        invoice_number_formatted: formatted,
        invoice_type: InvoiceType.RECEIPT,
        issue_date: new Date(),
        due_date: new Date(), // Receipt is immediate
        delivery_date: new Date(), // Service date = payment date
        subtotal: grossAmount, // No net/gross distinction for prepayments
        tax_amount: new Decimal(0), // No VAT on prepayments
        total_amount: grossAmount,
        amount_paid: grossAmount, // Already paid
        balance_due: new Decimal(0),
        status: "PAID",
        paid_at: new Date(),
        payment_type: PaymentType.CREDIT,
        note: data.description || "Zahlungseingang",
      },
    });

    // Create line item for the receipt (no VAT for prepayments)
    await tx.invoice_line_items.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: receipt.id } },
        description: data.description || "Guthaben-Aufladung",
        quantity: 1,
        unit_price: grossAmount,
        tax_rate: new Decimal(0), // No VAT on prepayments
        line_total: grossAmount,
        line_tax: new Decimal(0),
      },
    });

    // Create audit log
    await tx.invoiceAuditLog.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: receipt.id } },
        action: "CREATED",
        performed_by: auditContext?.userId,
        ip_address: auditContext?.ipAddress,
        user_agent: auditContext?.userAgent,
        field_changes: {
          type: { old: null, new: "RECEIPT" },
          status: { old: null, new: "PAID" },
          total_amount: { old: null, new: grossAmount.toString() },
          receipt_number: { old: null, new: formatted },
        },
      },
    });

    return receipt;
  });
}

/**
 * Generate PDF for a receipt (Quittung)
 */
export async function getReceiptPDFService(receiptId: string): Promise<Buffer> {
  const receipt = await prisma.trainingInvoice.findUnique({
    where: { id: receiptId },
    include: {
      student: {
        include: {
          branch: true,
          classes: true,
        },
      },
      benefactor: true,
      invoice_line_items: {
        orderBy: { created_at: "asc" },
      },
      credit_transactions: true,
    },
  });

  if (!receipt) {
    throw new NotFoundError("Receipt not found");
  }

  // Verify this is a receipt
  if (receipt.invoice_type !== InvoiceType.RECEIPT) {
    throw new BadRequestError("This document is not a receipt (Quittung)");
  }

  // Get company settings
  const companySettings = await getCompanySettings();

  // Get branch info
  const branch = receipt.student?.branch;

  // Build receipt items from line items
  // For receipts, we show gross amounts (including any legacy VAT) since no VAT breakdown is displayed
  const receiptItems = receipt.invoice_line_items.map((item, index) => {
    // Calculate gross amount per line item (net + tax)
    const lineTotal = new Decimal(item.line_total || 0);
    const lineTax = new Decimal(item.line_tax || 0);
    const lineGross = lineTotal.plus(lineTax);

    // For unit price, calculate gross per unit
    const quantity = item.quantity || 1;
    const unitGross = lineGross.dividedBy(quantity);

    return {
      position: index + 1,
      description: item.description,
      quantity: quantity,
      unit_price: formatGermanNumber(unitGross),
      total_price: formatGermanNumber(lineGross),
    };
  });

  // Get the first license class
  const licenseClass = receipt.student?.classes?.[0]?.name || "";

  // Determine payment method from gateway or default to "Guthaben"
  const paymentMethod = receipt.credit_transactions?.[0]?.gateway_provider
    ? PAYMENT_METHOD_LABELS[receipt.credit_transactions[0].gateway_provider] || "Zahlung"
    : "Guthaben";

  // Fetch logo directly from S3 and convert to base64 for PDF embedding
  const logoResult = await fetchS3ImageAsBase64(companySettings.logo_file);

  // Build template data
  const templateData = {
    receipt: {
      number:
        receipt.invoice_number_formatted ||
        `QU-${receipt.invoice_year}-${String(receipt.invoice_sequence).padStart(5, "0")}`,
      date: formatGermanDate(receipt.issue_date),
      payment_date: formatGermanDate(receipt.paid_at || receipt.issue_date),
      delivery_date: formatGermanDate(receipt.delivery_date || receipt.issue_date),
      payment_method: paymentMethod,
      reference: receipt.credit_transactions?.[0]?.gateway_reference || "",
      gateway_reference: receipt.credit_transactions?.[0]?.gateway_reference || "",
      items: receiptItems,
      // No VAT breakdown for receipts - top-ups are prepayments, not taxable
      total_amount: formatGermanNumber(receipt.total_amount),
    },
    branch: {
      name: branch?.name || companySettings.company_name,
      logo_url: logoResult.dataUri,
      logo_is_svg: logoResult.isSvg,
      logo_svg_content: logoResult.svgContent,
      address: branch?.address || companySettings.address || "",
      postcode: branch?.postcode || companySettings.postcode || "",
      city: branch?.city || companySettings.city || "",
      country: companySettings.country || "Deutschland",
      phone: branch?.phone || companySettings.company_phone_1 || "",
      email: branch?.email || companySettings.company_email || "",
      website: companySettings.company_website || "",
      vat_number: companySettings.vat_number || "",
      tax_number: companySettings.tax_id || "",
      owner_name: companySettings.managing_directors || "",
      court_jurisdiction: companySettings.registration_court || companySettings.city || "",
      registration_number: companySettings.registration_number || "",
      accounting_contact: "Buchhaltung",
      accounting_email: companySettings.company_email || "",
      // Display toggles
      show_tax_id: companySettings.invoice_show_tax_id !== false,
      show_vat_number: companySettings.invoice_show_vat_number !== false,
      show_registration: companySettings.invoice_show_registration === true,
      show_court: companySettings.invoice_show_court === true,
      show_directors: companySettings.invoice_show_directors === true,
      show_contact: companySettings.invoice_show_contact === true,
    },
    custom_texts: {
      footer_text: companySettings.invoice_footer_text || "",
      legal_disclaimer: companySettings.invoice_legal_disclaimer || "",
    },
    customer: receipt.student_id
      ? {
          salutation: receipt.student?.salutation || "",
          first_name: receipt.student?.first_name || "",
          last_name: receipt.student?.last_name || "",
          address: receipt.student?.address || "",
          postcode: receipt.student?.postcode || "",
          city: receipt.student?.city || "",
          email: receipt.student?.email || "",
          number: receipt.student?.id || receipt.student_id,
        }
      : {
          salutation: "",
          first_name: receipt.benefactor?.name || "",
          last_name: "",
          address: receipt.benefactor?.address || "",
          postcode: receipt.benefactor?.postcode || "",
          city: receipt.benefactor?.city || "",
          email: receipt.benefactor?.email || "",
          number: receipt.benefactor_id || "",
        },
    student: {
      first_name: receipt.student?.first_name || "",
      last_name: receipt.student?.last_name || "",
      license_class: licenseClass,
    },
    document: {
      id: receipt.id,
      generated_date: formatGermanDate(new Date()),
    },
    opening_hours: buildOpeningHours(companySettings),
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
    margin: { top: "0", right: "0", bottom: "0", left: "0" },
  });

  await page.close();
  // Note: Do NOT close browser - it's a shared singleton managed by getPuppeteerBrowser()

  return Buffer.from(pdfUint8Array);
}

/**
 * Generate and upload receipt PDF to S3, link to receipt record
 * @returns The PDF buffer for optional email attachment
 */
export async function generateAndStoreReceiptPDF(receiptId: string): Promise<Buffer> {
  const receipt = await prisma.trainingInvoice.findUnique({
    where: { id: receiptId },
    select: { invoice_number_formatted: true, invoice_sequence: true },
  });

  if (!receipt) {
    throw new NotFoundError("Receipt not found");
  }

  // Generate PDF
  const pdfBuffer = await getReceiptPDFService(receiptId);

  // Use the formatted receipt number in the filename
  const receiptNumber = receipt.invoice_number_formatted || `QU-${receipt.invoice_sequence}`;
  const fileName = `Quittung-${receiptNumber}.pdf`;

  const file = {
    name: fileName,
    data: pdfBuffer,
    mimetype: "application/pdf",
    size: pdfBuffer.length,
  };

  // Upload to S3
  const { fileRecord } = await uploadFileService({
    file,
    bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
  });

  // Connect file to receipt
  await prisma.trainingInvoice.update({
    where: { id: receiptId },
    data: { file: { connect: { id: fileRecord.id } } },
  });

  return pdfBuffer;
}

/**
 * Regenerate all receipt PDFs in S3 with the updated template design
 * This function fetches all RECEIPT type invoices and regenerates their PDFs
 */
export async function regenerateAllReceiptsPDFs(): Promise<{
  total: number;
  success: number;
  failed: number;
  errors: Array<{ receiptId: string; error: string }>;
}> {
  // Find all receipts
  const receipts = await prisma.trainingInvoice.findMany({
    where: {
      invoice_type: InvoiceType.RECEIPT,
    },
    select: {
      id: true,
      invoice_number_formatted: true,
    },
  });

  const results = {
    total: receipts.length,
    success: 0,
    failed: 0,
    errors: [] as Array<{ receiptId: string; error: string }>,
  };

  console.log(`🔄 Starting regeneration of ${receipts.length} receipt PDFs...`);

  for (const receipt of receipts) {
    try {
      console.log(`  📄 Regenerating PDF for receipt ${receipt.invoice_number_formatted}...`);
      await generateAndStoreReceiptPDF(receipt.id);
      results.success++;
      console.log(`  ✅ Success: ${receipt.invoice_number_formatted}`);
    } catch (error) {
      results.failed++;
      const errorMessage = error instanceof Error ? error.message : String(error);
      results.errors.push({ receiptId: receipt.id, error: errorMessage });
      console.error(`  ❌ Failed: ${receipt.invoice_number_formatted} - ${errorMessage}`);
    }
  }

  console.log(`\n📊 Regeneration complete:`);
  console.log(`   Total: ${results.total}`);
  console.log(`   Success: ${results.success}`);
  console.log(`   Failed: ${results.failed}`);

  return results;
}

export { formatGermanNumber, formatGermanDate, PAYMENT_METHOD_LABELS };
