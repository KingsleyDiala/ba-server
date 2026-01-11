import Handlebars from "handlebars";
import { NotFoundError } from "@/middleware/appError.js";
import prisma from "../../../prismaClient.js";
import { InvoiceType, CreditTransactionType, PaymentType } from "@prisma/client";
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

// Load the gutschrift.html template
const templatePath = path.join(__dirname, "../../../templates/documents/gutschrift.html");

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

// Register Handlebars helpers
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

  return {
    has_hours: !!(monday || tuesday || wednesday || thursday || friday || saturday || sunday),
    monday,
    tuesday,
    wednesday,
    thursday,
    friday,
    saturday,
    sunday,
  };
}

// Map transaction types to German labels
const TRANSACTION_TYPE_LABELS: Record<CreditTransactionType, string> = {
  TOP_UP: "Aufladung",
  DEDUCTION: "Abbuchung",
  ADJUSTMENT: "Anpassung",
  REFUND: "Erstattung",
};

/**
 * Create a Gutschrift (Credit Note) document for a refund transaction
 */
export async function createGutschriftForRefund(
  refundTransactionId: string,
  originalTransaction: {
    id: string;
    type: CreditTransactionType;
    amount: Decimal;
    description: string | null;
    date: Date | null;
    student_id: string | null;
    benefactor_id?: string | null;
  },
  refundAmount: Decimal,
  reason?: string,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
): Promise<string> {
  return await prisma.$transaction(async tx => {
    // Generate GS-prefixed invoice number
    const { prefix, year, sequence, formatted } = await generateInvoiceNumber("CREDIT_NOTE", tx);

    // Credit notes (refunds) don't have VAT - they refund prepayments which were never taxed
    // VAT is only due when the actual service is rendered, not on prepayments or refunds
    const grossAmount = refundAmount.abs();

    // Create the Gutschrift (Credit Note) record
    const gutschrift = await tx.trainingInvoice.create({
      data: {
        id: uuidv4(),
        ...(originalTransaction.student_id && {
          student: { connect: { id: originalTransaction.student_id } },
        }),
        invoice_prefix: prefix,
        invoice_year: year,
        invoice_sequence: sequence,
        invoice_number_formatted: formatted,
        invoice_type: InvoiceType.CREDIT_NOTE,
        payment_type: PaymentType.CREDIT,
        issue_date: new Date(),
        due_date: new Date(), // Credit notes are immediate
        delivery_date: new Date(),
        subtotal: grossAmount.negated(), // No net/gross distinction - no VAT on refunds
        tax_amount: new Decimal(0), // No VAT on refunds
        total_amount: grossAmount.negated(),
        amount_paid: new Decimal(0),
        balance_due: new Decimal(0),
        status: "VOID", // Credit notes are settled/closed documents
        paid_at: null, // Credit notes don't have a payment date
        note: reason || "Rückerstattung",
      },
    });

    // Create line item for the credit note (no VAT)
    await tx.invoice_line_items.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: gutschrift.id } },
        description:
          reason ||
          `Erstattung: ${originalTransaction.description || TRANSACTION_TYPE_LABELS[originalTransaction.type]}`,
        quantity: -1, // Negative quantity for credit
        unit_price: grossAmount, // Full amount - no VAT
        tax_rate: new Decimal(0), // No VAT on refunds
        line_total: grossAmount.negated(),
        line_tax: new Decimal(0), // No VAT on refunds
      },
    });

    // Link the refund transaction to this Gutschrift
    await tx.creditTransaction.update({
      where: { id: refundTransactionId },
      data: {
        invoice: { connect: { id: gutschrift.id } },
      },
    });

    // Create audit log
    await tx.invoiceAuditLog.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: gutschrift.id } },
        action: "CREATED",
        performed_by: auditContext?.userId,
        ip_address: auditContext?.ipAddress,
        user_agent: auditContext?.userAgent,
        field_changes: {
          type: { old: null, new: "CREDIT_NOTE" },
          status: { old: null, new: "VOID" },
          total_amount: { old: null, new: grossAmount.negated().toString() },
          credit_note_number: { old: null, new: formatted },
          original_transaction_id: { old: null, new: originalTransaction.id },
          refund_transaction_id: { old: null, new: refundTransactionId },
        },
      },
    });

    return gutschrift.id;
  });
}

/**
 * Generate PDF for a Gutschrift (Credit Note)
 */
export async function getGutschriftPDFService(gutschriftId: string): Promise<Buffer> {
  const gutschrift = await prisma.trainingInvoice.findUnique({
    where: { id: gutschriftId },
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
      credit_transactions: {
        include: {
          CreditTransaction: true, // The original transaction this refund is linked to
        },
      },
    },
  });

  if (!gutschrift) {
    throw new NotFoundError("Gutschrift not found");
  }

  // Get company settings
  const companySettings = await getCompanySettings();

  // Get branch info
  const branch = gutschrift.student?.branch;

  // Fetch logo directly from S3 and convert to base64 for PDF embedding
  const logoResult = await fetchS3ImageAsBase64(companySettings.logo_file);

  // Build credit note items from line items
  // For legacy credit notes with VAT, calculate gross amounts for display
  const creditNoteItems = gutschrift.invoice_line_items.map((item, index) => {
    const lineTotal = new Decimal(item.line_total || 0).abs();
    const lineTax = new Decimal(item.line_tax || 0).abs();
    const lineGross = lineTotal.plus(lineTax);
    const quantity = Math.abs(item.quantity || 1);
    const unitGross = lineGross.dividedBy(quantity);

    return {
      position: index + 1,
      description: item.description,
      unit_price: formatGermanNumber(unitGross),
      total_price: formatGermanNumber(lineGross),
    };
  });

  // Get the first license class
  const licenseClass = gutschrift.student?.classes?.[0]?.name || "";

  // Get original transaction info from the refund transaction
  const refundTransaction = gutschrift.credit_transactions?.find(t => t.type === "REFUND");
  const originalTransaction = refundTransaction?.CreditTransaction;

  // Build template data
  const templateData = {
    credit_note: {
      number:
        gutschrift.invoice_number_formatted ||
        `GS-${gutschrift.invoice_year}-${String(gutschrift.invoice_sequence).padStart(5, "0")}`,
      date: formatGermanDate(gutschrift.issue_date),
      reason: gutschrift.note || "",
      original_transaction_id: originalTransaction?.id || "",
      original_transaction_type: originalTransaction
        ? TRANSACTION_TYPE_LABELS[originalTransaction.type as CreditTransactionType] ||
          originalTransaction.type
        : "",
      original_transaction_date: formatGermanDate(originalTransaction?.date),
      original_amount: formatGermanNumber(originalTransaction?.amount?.abs()),
      original_description: originalTransaction?.description || "",
      items: creditNoteItems,
      // Calculate total amount (sum of all line items gross amounts)
      total_amount: formatGermanNumber(gutschrift.total_amount?.abs()),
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
    customer: gutschrift.student_id
      ? {
          first_name: gutschrift.student?.first_name || "",
          last_name: gutschrift.student?.last_name || "",
          address: gutschrift.student?.address || "",
          postcode: gutschrift.student?.postcode || "",
          city: gutschrift.student?.city || "",
          number: gutschrift.student?.id || gutschrift.student_id,
        }
      : {
          first_name: gutschrift.benefactor?.name || "",
          last_name: "",
          address: gutschrift.benefactor?.address || "",
          postcode: gutschrift.benefactor?.postcode || "",
          city: gutschrift.benefactor?.city || "",
          number: gutschrift.benefactor_id || "",
        },
    student: {
      first_name: gutschrift.student?.first_name || "",
      last_name: gutschrift.student?.last_name || "",
      license_class: licenseClass,
    },
    document: {
      id: gutschrift.id,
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
    margin: { top: "0", right: "0", bottom: "0", left: "0" }, // Template has built-in padding
  });

  await page.close();
  // Note: Do NOT close browser - it's a shared singleton managed by getPuppeteerBrowser()

  return Buffer.from(pdfUint8Array);
}

/**
 * Generate and upload Gutschrift PDF to S3, link to record
 * @returns The PDF buffer for optional email attachment
 */
export async function generateAndStoreGutschriftPDF(gutschriftId: string): Promise<Buffer> {
  const gutschrift = await prisma.trainingInvoice.findUnique({
    where: { id: gutschriftId },
    select: { invoice_number_formatted: true, invoice_sequence: true },
  });

  if (!gutschrift) {
    throw new NotFoundError("Gutschrift not found");
  }

  // Generate PDF
  const pdfBuffer = await getGutschriftPDFService(gutschriftId);

  // Use the formatted credit note number in the filename
  const creditNoteNumber =
    gutschrift.invoice_number_formatted || `GS-${gutschrift.invoice_sequence}`;
  const fileName = `Gutschrift-${creditNoteNumber}.pdf`;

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

  // Connect file to gutschrift
  await prisma.trainingInvoice.update({
    where: { id: gutschriftId },
    data: { file: { connect: { id: fileRecord.id } } },
  });

  return pdfBuffer;
}

/**
 * Regenerate PDFs for all existing credit notes (Gutschriften).
 * This is useful when the template has been updated.
 */
export async function regenerateAllGutschriftPDFs(): Promise<{
  total: number;
  success: number;
  failed: number;
  errors: Array<{ gutschriftId: string; error: string }>;
}> {
  // Get all credit notes
  const gutschriften = await prisma.trainingInvoice.findMany({
    where: {
      invoice_type: "CREDIT_NOTE",
    },
    select: {
      id: true,
      invoice_number_formatted: true,
    },
    orderBy: {
      created_at: "asc",
    },
  });

  console.log(`Found ${gutschriften.length} credit notes to regenerate`);

  const results = {
    total: gutschriften.length,
    success: 0,
    failed: 0,
    errors: [] as Array<{ gutschriftId: string; error: string }>,
  };

  for (const gutschrift of gutschriften) {
    try {
      console.log(
        `Regenerating PDF for credit note: ${gutschrift.invoice_number_formatted || gutschrift.id}`
      );
      await generateAndStoreGutschriftPDF(gutschrift.id);
      results.success++;
      console.log(`  ✓ Success`);
    } catch (error) {
      results.failed++;
      const errorMessage = error instanceof Error ? error.message : String(error);
      results.errors.push({ gutschriftId: gutschrift.id, error: errorMessage });
      console.error(`  ✗ Failed: ${errorMessage}`);
    }
  }

  return results;
}

export { formatGermanNumber, formatGermanDate, TRANSACTION_TYPE_LABELS };
