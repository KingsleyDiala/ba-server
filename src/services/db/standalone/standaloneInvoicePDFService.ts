/**
 * Standalone Invoice PDF Service
 * Handles PDF generation for standalone invoices
 */

import Handlebars from "handlebars";
import prisma from "../../../prismaClient.js";
import { Browser, Page } from "puppeteer";
import { getPuppeteerBrowser } from "@/utils/puppeteer-browser.js";
import { NotFoundError } from "@/middleware/appError.js";
import { StandaloneInvoiceStatus, StandaloneInvoiceType } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { env } from "@/config/env.js";
import QRCode from "qrcode";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Template path
const templatePath = path.join(
  __dirname,
  "..",
  "..",
  "..",
  "templates",
  "documents",
  "standalone-rechnung.html"
);

// Invoice type titles
const INVOICE_TYPE_TITLES: Record<StandaloneInvoiceType, string> = {
  INVOICE: "Rechnung",
  CREDIT_NOTE: "Gutschrift",
  QUOTE: "Angebot",
  RECEIPT: "Quittung",
};

// Status labels in German
const STATUS_LABELS: Record<StandaloneInvoiceStatus, string> = {
  DRAFT: "ENTWURF",
  SENT: "GESENDET",
  VIEWED: "ANGESEHEN",
  PARTIAL: "TEILBEZAHLT",
  PAID: "BEZAHLT",
  OVERDUE: "ÜBERFÄLLIG",
  VOID: "STORNIERT",
};

// Status CSS classes
const STATUS_CLASSES: Record<StandaloneInvoiceStatus, string> = {
  DRAFT: "draft",
  SENT: "sent",
  VIEWED: "sent",
  PARTIAL: "partial",
  PAID: "paid",
  OVERDUE: "overdue",
  VOID: "voided",
};

// S3 client for fetching business logos
const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

/**
 * Format a number as German currency (e.g., 1.234,56)
 */
function formatGermanNumber(value: number | Decimal | null | undefined): string {
  if (value === null || value === undefined) {
    return "0,00";
  }
  const num = typeof value === "number" ? value : Number(value);
  return num.toLocaleString("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Format a date as German date (e.g., 15.02.2026)
 */
function formatGermanDate(date: Date | string | null | undefined): string {
  if (!date) {
    return "";
  }
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/**
 * Fetch an image from S3 and convert to base64
 */
async function fetchS3ImageAsBase64(
  fileRecord: { bucket: string; file_name: string; type: string } | null | undefined
): Promise<{ dataUri: string; isSvg: boolean; svgContent: string }> {
  const emptyResult = { dataUri: "", isSvg: false, svgContent: "" };

  if (!fileRecord) {
    return emptyResult;
  }

  try {
    const command = new GetObjectCommand({
      Bucket: fileRecord.bucket,
      Key: fileRecord.file_name,
    });

    const response = await s3Client.send(command);
    const bodyContents = await response.Body?.transformToByteArray();

    if (!bodyContents) {
      return emptyResult;
    }

    const base64 = Buffer.from(bodyContents).toString("base64");
    const contentType = response.ContentType || "image/png";
    const isSvg = contentType.includes("svg");

    const dataUri = `data:${contentType};base64,${base64}`;

    let svgContent = "";
    if (isSvg) {
      svgContent = Buffer.from(bodyContents).toString("utf-8");
    }

    return { dataUri, isSvg, svgContent };
  } catch (error) {
    console.error("Failed to fetch S3 image:", error);
    return emptyResult;
  }
}

/**
 * Generate EPC QR Code for SEPA bank transfers
 */
async function generateEpcQrCodeDataUrl(
  iban: string,
  bic: string,
  beneficiary: string,
  amount: number,
  reference: string
): Promise<string | null> {
  const cleanIban = iban?.replace(/\s/g, "").toUpperCase() || "";

  if (!cleanIban || !/^[A-Z]{2}[0-9A-Z]+$/.test(cleanIban)) {
    return null;
  }

  if (isNaN(amount) || amount <= 0) {
    return null;
  }

  const lines = [
    "BCD",
    "002",
    "1",
    "SCT",
    (bic || "").toUpperCase(),
    (beneficiary || "").substring(0, 70),
    cleanIban,
    `EUR${amount.toFixed(2)}`,
    "",
    (reference || "").substring(0, 140),
    "",
  ];

  try {
    return await QRCode.toDataURL(lines.join("\n"), {
      errorCorrectionLevel: "M",
      type: "image/png",
      width: 200,
      margin: 1,
    });
  } catch (error) {
    console.error("Error generating EPC QR code:", error);
    return null;
  }
}

/**
 * Generate PDF for a standalone invoice
 */
export async function getStandaloneInvoicePDFService(invoiceId: string): Promise<Buffer> {
  // Fetch invoice with all relations
  const invoice = await prisma.standaloneInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      business: {
        include: {
          branding: {
            include: {
              logo_file: true,
            },
          },
        },
      },
      customer: true,
      sender_preset: true,
      bank_account_preset: true,
      line_items: {
        include: {
          product: true,
        },
        orderBy: { sort_order: "asc" },
      },
    },
  });

  if (!invoice || invoice.deleted_at) {
    throw new NotFoundError("Invoice not found");
  }

  const business = invoice.business;
  const customer = invoice.customer;
  const senderPreset = invoice.sender_preset;
  const bankAccountPreset = invoice.bank_account_preset;

  // Calculate status flags
  const isPaid = invoice.status === StandaloneInvoiceStatus.PAID;
  const isVoid = invoice.status === StandaloneInvoiceStatus.VOID;
  const isOverdue = invoice.status === StandaloneInvoiceStatus.OVERDUE;
  const isQuote = invoice.invoice_type === StandaloneInvoiceType.QUOTE;
  const isCreditNote = invoice.invoice_type === StandaloneInvoiceType.CREDIT_NOTE;

  // Get sender info from sender_preset or invoice captured fields
  const senderName = invoice.sender_name || senderPreset?.sender_name || business.name;
  const senderPhone = invoice.sender_phone || senderPreset?.phone || business.phone;
  const senderAddress =
    invoice.sender_address ||
    senderPreset?.address ||
    [business.address, [business.postcode, business.city].filter(Boolean).join(" ")]
      .filter(Boolean)
      .join(", ");

  // Fetch logo from S3 - use business branding logo
  const logoFile = business.branding?.logo_file;
  const logoResult = await fetchS3ImageAsBase64(logoFile);

  // Calculate balance due
  const totalAmount = Number(invoice.total_amount || 0);
  const amountPaid = Number(invoice.amount_paid || 0);
  const balanceDue = Number(invoice.balance_due || totalAmount - amountPaid);

  // Get bank account info from preset or fall back to business
  const bankIban = bankAccountPreset?.iban || business.bank_iban;
  const bankBic = bankAccountPreset?.bic || business.bank_bic;
  const bankAccountHolder =
    bankAccountPreset?.account_holder || business.bank_account_holder || business.name;
  const bankName = bankAccountPreset?.bank_name || business.bank_name;

  // Generate QR code for unpaid invoices
  let qrCodeDataUrl: string | null = null;
  const shouldShowQr =
    !isPaid &&
    !isVoid &&
    balanceDue > 0 &&
    bankIban &&
    invoice.status !== StandaloneInvoiceStatus.DRAFT;

  if (shouldShowQr) {
    qrCodeDataUrl = await generateEpcQrCodeDataUrl(
      bankIban || "",
      bankBic || "",
      bankAccountHolder,
      balanceDue,
      invoice.invoice_number_formatted || `INV-${invoice.invoice_number}`
    );
  }

  // Group line items by tax rate for tax breakdown
  const taxBreakdown: Map<number, number> = new Map();
  for (const item of invoice.line_items) {
    const rate = Number(item.tax_rate || 0) * 100;
    const taxAmount = Number(item.line_tax || 0);
    taxBreakdown.set(rate, (taxBreakdown.get(rate) || 0) + taxAmount);
  }

  // Build template data
  const templateData = {
    invoice: {
      title: INVOICE_TYPE_TITLES[invoice.invoice_type],
      number:
        invoice.invoice_number_formatted ||
        `${invoice.invoice_prefix}-${invoice.invoice_year}-${String(invoice.invoice_sequence).padStart(5, "0")}`,
      issue_date: formatGermanDate(invoice.issue_date),
      due_date: formatGermanDate(invoice.due_date),
      status: invoice.status,
      status_label: STATUS_LABELS[invoice.status],
      status_class: STATUS_CLASSES[invoice.status],
      is_paid: isPaid,
      is_void: isVoid,
      is_overdue: isOverdue,
      is_proforma: isQuote, // Use isQuote for proforma display
      is_credit_note: isCreditNote,
      items: invoice.line_items.map((item, index) => ({
        position: index + 1,
        description: item.description,
        product_name: item.product?.name || null,
        product_sku: item.product?.sku || null,
        quantity: Number(item.quantity),
        unit_price: formatGermanNumber(item.unit_price),
        tax_rate: Number(item.tax_rate || 0) * 100,
        tax_rate_display: `${Number(item.tax_rate || 0) * 100}%`,
        line_total: formatGermanNumber(item.line_total),
      })),
      show_tax_column: invoice.line_items.some(item => Number(item.tax_rate || 0) > 0),
      subtotal: formatGermanNumber(invoice.subtotal),
      tax_breakdown: Array.from(taxBreakdown.entries()).map(([rate, amount]) => ({
        rate: String(rate),
        amount: formatGermanNumber(amount),
      })),
      total: formatGermanNumber(invoice.total_amount),
      amount_paid_display: amountPaid > 0 ? formatGermanNumber(amountPaid) : null,
      amount_due: formatGermanNumber(balanceDue),
      notes: invoice.notes || null,
      voided_at: invoice.voided_at ? formatGermanDate(invoice.voided_at) : null,
      void_reason: invoice.void_reason || null,
    },
    // Sender info (from preset or invoice captured fields)
    sender: {
      name: senderName,
      phone: senderPhone,
      address: senderAddress,
      logo_url: logoResult.dataUri,
      logo_is_svg: logoResult.isSvg,
      logo_svg_content: logoResult.svgContent,
    },
    // Bank account info (from preset or business)
    bank: {
      name: bankName || "",
      iban: bankIban || "",
      bic: bankBic || "",
      account_holder: bankAccountHolder,
      show_details: !isVoid && !isPaid && !!bankIban,
    },
    customer: {
      name: customer.name,
      address: customer.address || "",
      postcode: customer.postcode || "",
      city: customer.city || "",
      country: customer.country || "",
    },
    // Business tax info (always from business, for legal compliance)
    business: {
      vat_number: business.vat_number || "",
      registration_number: business.registration_number || "",
    },
    qr_code_data_url: qrCodeDataUrl,
  };

  // Load and compile Handlebars template
  const templateHtml = fs.readFileSync(templatePath, "utf-8");
  const template = Handlebars.compile(templateHtml);
  const renderedHtml = template(templateData);

  // Generate PDF with Puppeteer
  const browser: Browser = await getPuppeteerBrowser();
  const page: Page = await browser.newPage();
  await page.setContent(renderedHtml, { waitUntil: "networkidle0" });

  const pdfUint8Array: Uint8Array = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "0", right: "0", bottom: "0", left: "0" },
  });

  await page.close();

  return Buffer.from(pdfUint8Array);
}

/**
 * Generate and upload invoice PDF to S3, returning the file record
 */
export async function generateAndUploadStandaloneInvoicePDF(invoiceId: string): Promise<{
  fileId: string;
  buffer: Buffer;
}> {
  // Generate PDF
  const pdfBuffer = await getStandaloneInvoicePDFService(invoiceId);

  // Get invoice for filename
  const invoice = await prisma.standaloneInvoice.findUnique({
    where: { id: invoiceId },
    select: {
      invoice_number_formatted: true,
      invoice_prefix: true,
      invoice_year: true,
      invoice_sequence: true,
      business_id: true,
    },
  });

  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  const invoiceNumber =
    invoice.invoice_number_formatted ||
    `${invoice.invoice_prefix}-${invoice.invoice_year}-${String(invoice.invoice_sequence).padStart(5, "0")}`;
  const fileName = `Rechnung-${invoiceNumber}.pdf`;

  // Upload to S3 using existing files service
  const { uploadFileService } = await import("../fahrschule/files-service.js");
  const fileRecord = await uploadFileService({
    file: {
      name: fileName,
      data: pdfBuffer,
      mimetype: "application/pdf",
      size: pdfBuffer.length,
    },
  });

  // Update invoice with file reference
  await prisma.standaloneInvoice.update({
    where: { id: invoiceId },
    data: { file_id: fileRecord.fileRecord.id },
  });

  return { fileId: fileRecord.fileRecord.id, buffer: pdfBuffer };
}
