import { CostEstimate, CostEstimateStatus, CostEstimateType, Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { logger } from "@/utils/logger.js";
import { calculateTax, getTaxConfig } from "@/utils/tax-utils.js";
import { Decimal } from "@prisma/client/runtime/library";
import { addDays, format } from "date-fns";
import { de } from "date-fns/locale";
import { getPuppeteerBrowser } from "@/utils/puppeteer-browser.js";
import { uploadFileService } from "./files-service.js";
import { getFileSignedUrl } from "@/services/files/signedUrlService.js";
import { env } from "@/config/env.js";
import { getCostEstimateRetentionDays } from "./companySettings.js";
import Handlebars from "handlebars";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

// Get the directory name for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load the kostenvoranschlag.html template
const templatePath = path.join(__dirname, "../../../templates/documents/kostenvoranschlag.html");

// S3 client for fetching files directly
const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

// Category mapping for line items
const CATEGORY_MAPPING: Record<string, string> = {
  FEE: "fees",
  THEORY: "theory",
  PRACTICE: "practice",
  SPECIAL_TRIP: "specialTrips",
  EXAM: "exams",
  MATERIAL: "materials",
  OTHER: "other",
};

// =============================================================================
// Types
// =============================================================================

export interface CostEstimateLineItem {
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
  category?: string;
  tax_rate?: number;
}

export interface CreateCostEstimateInput {
  type: CostEstimateType;
  student_id?: string | null;
  recipient_name: string;
  recipient_email?: string | null;
  recipient_phone?: string | null;
  recipient_address?: string | null;
  recipient_city?: string | null;
  recipient_postcode?: string | null;
  class_id: string;
  price_list_id: string;
  line_items: CostEstimateLineItem[];
  discount_type?: "PERCENTAGE" | "FIXED" | null;
  discount_value?: number | null;
  notes?: string | null;
  valid_days?: number; // Default 30 days
}

export interface UpdateCostEstimateInput {
  recipient_name?: string;
  recipient_email?: string | null;
  recipient_phone?: string | null;
  recipient_address?: string | null;
  recipient_city?: string | null;
  recipient_postcode?: string | null;
  line_items?: CostEstimateLineItem[];
  discount_type?: "PERCENTAGE" | "FIXED" | null;
  discount_value?: number | null;
  notes?: string | null;
}

export interface CostEstimateFilters {
  status?: CostEstimateStatus;
  type?: CostEstimateType;
  student_id?: string;
  search?: string;
  from_date?: Date;
  to_date?: Date;
}

export interface CostEstimateListOptions {
  filters?: CostEstimateFilters;
  page?: number;
  limit?: number;
  sortBy?: "created_at" | "estimate_number" | "total_amount" | "valid_until";
  sortOrder?: "asc" | "desc";
}

// =============================================================================
// Include Objects
// =============================================================================

const costEstimateInclude: Prisma.CostEstimateInclude = {
  student: {
    select: {
      id: true,
      first_name: true,
      last_name: true,
      email: true,
      telephone: true,
      address: true,
      city: true,
      postcode: true,
    },
  },
  class: {
    select: {
      id: true,
      name: true,
      category: true,
    },
  },
  price_list: {
    select: {
      id: true,
      name: true,
    },
  },
  pdf_file: true,
};

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Calculate totals from line items and discount
 * Uses tax utility for correct tax extraction/addition based on company settings
 */
function calculateTotals(
  lineItems: CostEstimateLineItem[],
  discountType?: string | null,
  discountValue?: number | null,
  pricesIncludeTax: boolean = true
): {
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
} {
  const rawSubtotal = lineItems.reduce((sum, item) => sum + item.total, 0);

  let discount_amount = 0;
  if (discountType && discountValue) {
    if (discountType === "PERCENTAGE") {
      discount_amount = rawSubtotal * (discountValue / 100);
    } else if (discountType === "FIXED") {
      discount_amount = discountValue;
    }
  }

  // Calculate tax using tax utility, applying proportional discount per item
  let totalNet = 0;
  let totalTax = 0;

  for (const item of lineItems) {
    // Proportionally apply discount to each item
    const discountProportion = rawSubtotal > 0 ? item.total / rawSubtotal : 0;
    const itemAmount = item.total - discount_amount * discountProportion;
    // tax_rate in CostEstimateLineItem is a percentage (e.g. 19), convert to decimal (0.19)
    const taxRateDecimal = new Decimal((item.tax_rate ?? 0) / 100);
    const taxResult = calculateTax(new Decimal(itemAmount), taxRateDecimal, pricesIncludeTax);
    totalNet += taxResult.netAmount.toNumber();
    totalTax += taxResult.taxAmount.toNumber();
  }

  const total_amount = totalNet + totalTax;

  return {
    subtotal: Math.round(totalNet * 100) / 100,
    discount_amount: Math.round(discount_amount * 100) / 100,
    tax_amount: Math.round(totalTax * 100) / 100,
    total_amount: Math.round(total_amount * 100) / 100,
  };
}

/**
 * Generate formatted estimate number (KV-YYYY-NNNN)
 */
function formatEstimateNumber(estimateNumber: number): string {
  const year = new Date().getFullYear();
  const paddedNumber = String(estimateNumber).padStart(4, "0");
  return `KV-${year}-${paddedNumber}`;
}

/**
 * Build Prisma where clause from filters
 */
function buildWhereClause(filters?: CostEstimateFilters): Prisma.CostEstimateWhereInput {
  const where: Prisma.CostEstimateWhereInput = {
    deleted_at: null,
  };

  if (filters) {
    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.type) {
      where.type = filters.type;
    }

    if (filters.student_id) {
      where.student_id = filters.student_id;
    }

    if (filters.search) {
      where.OR = [
        { recipient_name: { contains: filters.search, mode: "insensitive" } },
        { recipient_email: { contains: filters.search, mode: "insensitive" } },
        { estimate_number_formatted: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    if (filters.from_date) {
      where.created_at = { ...(where.created_at as object), gte: filters.from_date };
    }

    if (filters.to_date) {
      where.created_at = { ...(where.created_at as object), lte: filters.to_date };
    }
  }

  return where;
}

// =============================================================================
// Service Functions
// =============================================================================

/**
 * Create a new cost estimate
 */
export async function createCostEstimate(
  input: CreateCostEstimateInput,
  createdBy?: string,
  language = "de"
): Promise<CostEstimate> {
  const msg = createServiceMessages(language);

  // Validate class exists
  const classExists = await prisma.class.findFirst({
    where: { id: input.class_id, deleted_at: null },
  });
  if (!classExists) {
    throw new NotFoundError(msg.validation.notFound("Führerscheinklasse"));
  }

  // Validate price list exists
  const priceListExists = await prisma.priceList.findFirst({
    where: { id: input.price_list_id, deleted_at: null },
  });
  if (!priceListExists) {
    throw new NotFoundError(msg.validation.notFound("Preisliste"));
  }

  // If student type, validate student exists
  if (input.type === "STUDENT" && input.student_id) {
    const studentExists = await prisma.student.findFirst({
      where: { id: input.student_id, deleted_at: null },
    });
    if (!studentExists) {
      throw new NotFoundError(msg.validation.notFound("Fahrschüler"));
    }
  }

  // Get tax configuration for correct tax calculation
  const ceTaxConfig = await getTaxConfig();

  // Calculate totals
  const totals = calculateTotals(
    input.line_items,
    input.discount_type,
    input.discount_value,
    ceTaxConfig.pricesIncludeTax
  );

  const validDays = input.valid_days ?? 30;
  const validUntil = addDays(new Date(), validDays);

  // Set expires_at based on type:
  // - STUDENT type: null (never auto-delete, stored as part of student's documents)
  // - CUSTOM type: current date + configurable retention days
  let expiresAt: Date | null = null;
  if (input.type === CostEstimateType.CUSTOM) {
    const retentionDays = await getCostEstimateRetentionDays();
    expiresAt = addDays(new Date(), retentionDays);
  }

  const costEstimate = await prisma.costEstimate.create({
    data: {
      type: input.type,
      status: "DRAFT",
      student_id: input.student_id,
      recipient_name: input.recipient_name,
      recipient_email: input.recipient_email,
      recipient_phone: input.recipient_phone,
      recipient_address: input.recipient_address,
      recipient_city: input.recipient_city,
      recipient_postcode: input.recipient_postcode,
      class_id: input.class_id,
      price_list_id: input.price_list_id,
      line_items: input.line_items as unknown as Prisma.JsonValue,
      subtotal: totals.subtotal,
      discount_type: input.discount_type,
      discount_value: input.discount_value,
      discount_amount: totals.discount_amount,
      tax_amount: totals.tax_amount,
      total_amount: totals.total_amount,
      valid_until: validUntil,
      expires_at: expiresAt,
      notes: input.notes,
      created_by: createdBy,
    },
    include: costEstimateInclude,
  });

  // Update formatted estimate number
  const formattedNumber = formatEstimateNumber(costEstimate.estimate_number);
  await prisma.costEstimate.update({
    where: { id: costEstimate.id },
    data: { estimate_number_formatted: formattedNumber },
  });

  logger.info("Cost estimate created", {
    id: costEstimate.id,
    estimate_number: formattedNumber,
    type: input.type,
    total_amount: totals.total_amount,
  });

  return { ...costEstimate, estimate_number_formatted: formattedNumber };
}

/**
 * Get a single cost estimate by ID
 */
export async function getCostEstimate(id: string, language = "de"): Promise<CostEstimate> {
  const msg = createServiceMessages(language);

  const costEstimate = await prisma.costEstimate.findFirst({
    where: { id, deleted_at: null },
    include: costEstimateInclude,
  });

  if (!costEstimate) {
    throw new NotFoundError(msg.validation.notFound("Kostenvoranschlag"));
  }

  return costEstimate;
}

/**
 * List cost estimates with pagination and filters
 */
export async function listCostEstimates(options: CostEstimateListOptions = {}): Promise<{
  data: CostEstimate[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const { filters, page = 1, limit = 20, sortBy = "created_at", sortOrder = "desc" } = options;

  const where = buildWhereClause(filters);
  const skip = (page - 1) * limit;

  const [data, total] = await Promise.all([
    prisma.costEstimate.findMany({
      where,
      include: costEstimateInclude,
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
    }),
    prisma.costEstimate.count({ where }),
  ]);

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Update a cost estimate (only DRAFT status)
 */
export async function updateCostEstimate(
  id: string,
  input: UpdateCostEstimateInput,
  language = "de"
): Promise<CostEstimate> {
  const msg = createServiceMessages(language);

  const existing = await prisma.costEstimate.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError(msg.validation.notFound("Kostenvoranschlag"));
  }

  if (existing.status !== "DRAFT") {
    throw new BadRequestError(msg.costEstimate.onlyDraftCanBeEdited());
  }

  // Get tax configuration for correct tax calculation
  const updateTaxConfig = await getTaxConfig();

  // Recalculate totals if line items or discount changed
  let updateData: Prisma.CostEstimateUpdateInput = {};

  if (input.line_items !== undefined) {
    const totals = calculateTotals(
      input.line_items,
      input.discount_type ?? existing.discount_type,
      input.discount_value !== undefined
        ? input.discount_value
        : existing.discount_value?.toNumber(),
      updateTaxConfig.pricesIncludeTax
    );
    updateData = {
      ...updateData,
      line_items: input.line_items as unknown as Prisma.JsonValue,
      subtotal: totals.subtotal,
      discount_amount: totals.discount_amount,
      tax_amount: totals.tax_amount,
      total_amount: totals.total_amount,
    };
  } else if (input.discount_type !== undefined || input.discount_value !== undefined) {
    const lineItems = existing.line_items as unknown as CostEstimateLineItem[];
    const totals = calculateTotals(
      lineItems,
      input.discount_type ?? existing.discount_type,
      input.discount_value ?? existing.discount_value?.toNumber(),
      updateTaxConfig.pricesIncludeTax
    );
    updateData = {
      ...updateData,
      subtotal: totals.subtotal,
      discount_amount: totals.discount_amount,
      tax_amount: totals.tax_amount,
      total_amount: totals.total_amount,
    };
  }

  // Add other update fields
  if (input.recipient_name !== undefined) {
    updateData.recipient_name = input.recipient_name;
  }
  if (input.recipient_email !== undefined) {
    updateData.recipient_email = input.recipient_email;
  }
  if (input.recipient_phone !== undefined) {
    updateData.recipient_phone = input.recipient_phone;
  }
  if (input.recipient_address !== undefined) {
    updateData.recipient_address = input.recipient_address;
  }
  if (input.recipient_city !== undefined) {
    updateData.recipient_city = input.recipient_city;
  }
  if (input.recipient_postcode !== undefined) {
    updateData.recipient_postcode = input.recipient_postcode;
  }
  if (input.discount_type !== undefined) {
    updateData.discount_type = input.discount_type;
  }
  if (input.discount_value !== undefined) {
    updateData.discount_value = input.discount_value;
  }
  if (input.notes !== undefined) {
    updateData.notes = input.notes;
  }

  const updated = await prisma.costEstimate.update({
    where: { id },
    data: updateData,
    include: costEstimateInclude,
  });

  logger.info("Cost estimate updated", { id, changes: Object.keys(updateData) });

  return updated;
}

/**
 * Delete a cost estimate (soft delete)
 */
export async function deleteCostEstimate(id: string, language = "de"): Promise<void> {
  const msg = createServiceMessages(language);

  const existing = await prisma.costEstimate.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError(msg.validation.notFound("Kostenvoranschlag"));
  }

  await prisma.costEstimate.update({
    where: { id },
    data: { deleted_at: new Date() },
  });

  logger.info("Cost estimate deleted", { id });
}

// =============================================================================
// PDF Template Helper Functions
// =============================================================================

/**
 * Format a number as German currency string
 */
function formatGermanCurrency(value: number): string {
  return value.toLocaleString("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Format a date as German date string
 */
function formatGermanDate(date: Date): string {
  return format(date, "dd.MM.yyyy", { locale: de });
}

/**
 * Fetch an image from S3 and convert to base64 data URI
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
    const contentType = response.ContentType || fileRecord.type || "image/png";
    const isSvg = contentType.includes("svg");

    if (isSvg) {
      const svgContent = Buffer.from(bodyContents).toString("utf-8");
      return {
        dataUri: `data:${contentType};base64,${base64}`,
        isSvg: true,
        svgContent,
      };
    }

    return {
      dataUri: `data:${contentType};base64,${base64}`,
      isSvg: false,
      svgContent: "",
    };
  } catch (error) {
    logger.error("Error fetching logo from S3:", error);
    return emptyResult;
  }
}

/**
 * Build template data from cost estimate line items
 */
function buildTemplateDataFromLineItems(lineItems: CostEstimateLineItem[]): {
  fees: { has_items: boolean; items: any[]; subtotal: string };
  theory: { has_items: boolean; items: any[]; subtotal: string; total_hours: number };
  practice: { has_items: boolean; items: any[]; subtotal: string; estimated_hours: number };
  specialTrips: { has_items: boolean; items: any[]; subtotal: string };
  exams: { has_items: boolean; items: any[]; subtotal: string };
  materials: { has_items: boolean; items: any[]; subtotal: string };
  has_any_items: boolean;
} {
  // Group items by category
  const grouped: Record<string, CostEstimateLineItem[]> = {};
  lineItems.forEach(item => {
    const category = item.category || "OTHER";
    const templateCategory = CATEGORY_MAPPING[category] || "other";
    if (!grouped[templateCategory]) {
      grouped[templateCategory] = [];
    }
    grouped[templateCategory].push(item);
  });

  // Build section data
  const buildSection = (category: string) => {
    const items = grouped[category] || [];
    const subtotal = items.reduce((sum, item) => sum + item.total, 0);
    return {
      has_items: items.length > 0,
      items: items.map(item => ({
        description: item.description,
        quantity: item.quantity,
        unit_price: formatGermanCurrency(item.unit_price),
        total: formatGermanCurrency(item.total),
      })),
      subtotal: formatGermanCurrency(subtotal),
    };
  };

  const fees = buildSection("fees");
  const theory = {
    ...buildSection("theory"),
    total_hours: (grouped["theory"] || []).reduce((sum, item) => sum + item.quantity, 0),
  };
  const practice = {
    ...buildSection("practice"),
    estimated_hours: (grouped["practice"] || []).reduce((sum, item) => sum + item.quantity, 0),
  };
  const specialTrips = buildSection("specialTrips");
  const exams = buildSection("exams");
  const materials = buildSection("materials");

  const has_any_items =
    fees.has_items ||
    theory.has_items ||
    practice.has_items ||
    specialTrips.has_items ||
    exams.has_items ||
    materials.has_items;

  return { fees, theory, practice, specialTrips, exams, materials, has_any_items };
}

/**
 * Generate PDF for a cost estimate
 */
export async function generateCostEstimatePdf(
  id: string,
  language = "de"
): Promise<{ url: string; file_id: string }> {
  const msg = createServiceMessages(language);

  const costEstimate = await prisma.costEstimate.findFirst({
    where: { id, deleted_at: null },
    include: {
      ...costEstimateInclude,
      class: true,
      price_list: true,
    },
  });

  if (!costEstimate) {
    throw new NotFoundError(msg.validation.notFound("Kostenvoranschlag"));
  }

  // Get company settings for letterhead
  const companySettings = await prisma.companySettings.findFirst({
    include: {
      logo_file: true,
    },
  });

  // Get line items and build categorized sections
  const lineItems = costEstimate.line_items as unknown as CostEstimateLineItem[];
  const categorizedSections = buildTemplateDataFromLineItems(lineItems);

  // Fetch logo from S3 and convert to base64
  const logoResult = await fetchS3ImageAsBase64(companySettings?.logo_file);

  // Calculate totals - subtotal already stores NET amount after tax utility update
  const subtotalNet = costEstimate.subtotal.toNumber();
  const vatRate = 19; // Standard German VAT
  const discountAmount = costEstimate.discount_amount?.toNumber() || 0;

  // Build template data matching kostenvoranschlag.html structure
  const templateData = {
    // Student/Recipient info (use student for STUDENT type, recipient for CUSTOM)
    student: {
      first_name:
        costEstimate.student?.first_name || costEstimate.recipient_name.split(" ")[0] || "",
      last_name:
        costEstimate.student?.last_name ||
        costEstimate.recipient_name.split(" ").slice(1).join(" ") ||
        "",
      license_class: costEstimate.class?.name || "",
      address: costEstimate.student?.address || costEstimate.recipient_address || "",
      postcode: costEstimate.student?.postcode || costEstimate.recipient_postcode || "",
      city: costEstimate.student?.city || costEstimate.recipient_city || "",
      phone: costEstimate.student?.telephone || costEstimate.recipient_phone || "",
      email: costEstimate.student?.email || costEstimate.recipient_email || "",
    },
    // Branch/Company info
    branch: {
      name: companySettings?.company_name || "",
      address: companySettings?.address || "",
      postcode: companySettings?.postcode || "",
      city: companySettings?.city || "",
      phone: companySettings?.company_phone_1 || "",
      email: companySettings?.company_email || "",
      logo_url: logoResult.dataUri,
      logo_is_svg: logoResult.isSvg,
      logo_svg_content: logoResult.svgContent,
    },
    // Document info
    document: {
      id: costEstimate.estimate_number_formatted || `KV-${costEstimate.estimate_number}`,
      generated_date: formatGermanDate(costEstimate.created_at),
      valid_until: formatGermanDate(costEstimate.valid_until),
    },
    // Price list info
    priceList: {
      name: costEstimate.price_list?.name || "",
    },
    // Categorized sections
    ...categorizedSections,
    // Totals
    totals: {
      subtotal_net: formatGermanCurrency(subtotalNet),
      vat_rate: vatRate,
      vat_amount: formatGermanCurrency(costEstimate.tax_amount.toNumber()),
      total_gross: formatGermanCurrency(costEstimate.total_amount.toNumber()),
      discount_amount: discountAmount > 0 ? formatGermanCurrency(discountAmount) : null,
      discount_type: costEstimate.discount_type,
      discount_value: costEstimate.discount_value?.toNumber(),
      discount_percentage:
        costEstimate.discount_type === "PERCENTAGE"
          ? costEstimate.discount_value?.toNumber()
          : null,
    },
    // Notes
    notes: costEstimate.notes,
  };

  // Load and compile template
  const templateHtml = fs.readFileSync(templatePath, "utf-8");
  const template = Handlebars.compile(templateHtml);
  const html = template(templateData);

  // Generate PDF using Puppeteer
  const browser = await getPuppeteerBrowser();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: "networkidle0" });
  const pdfUint8Array = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "0", right: "0", bottom: "0", left: "0" },
  });
  await page.close();
  const pdfBuffer = Buffer.from(pdfUint8Array);

  // Upload PDF to S3
  // Use student document naming convention for STUDENT type estimates
  let fileName: string;
  if (costEstimate.type === CostEstimateType.STUDENT && costEstimate.student) {
    const className = costEstimate.class?.name || "Unbekannt";
    const studentName = `${costEstimate.student.first_name}_${costEstimate.student.last_name}`;
    // Sanitize names for file system (remove special chars, lowercase)
    const sanitizedClassName = className.toLowerCase().replace(/[^a-z0-9]/gi, "_");
    const sanitizedStudentName = studentName.toLowerCase().replace(/[^a-z0-9_]/gi, "_");
    fileName = `kostenvoranschlag_klasse_${sanitizedClassName}_${sanitizedStudentName}_${Date.now()}.pdf`;
  } else {
    // CUSTOM type: use estimate number
    fileName = `kostenvoranschlag-${costEstimate.estimate_number_formatted}-${Date.now()}.pdf`;
  }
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

  // Update cost estimate with PDF file reference
  await prisma.costEstimate.update({
    where: { id },
    data: { pdf_file_id: fileRecord.id },
  });

  // Get signed URL for immediate access
  const signedUrl = await getFileSignedUrl(fileRecord.id, 3600);

  logger.info("Cost estimate PDF generated", {
    id,
    file_id: fileRecord.id,
  });

  return {
    url: signedUrl,
    file_id: fileRecord.id,
  };
}

/**
 * Get PDF URL for a cost estimate
 */
export async function getCostEstimatePdfUrl(id: string, language = "de"): Promise<string> {
  const msg = createServiceMessages(language);

  const costEstimate = await prisma.costEstimate.findFirst({
    where: { id, deleted_at: null },
    select: { pdf_file_id: true },
  });

  if (!costEstimate) {
    throw new NotFoundError(msg.validation.notFound("Kostenvoranschlag"));
  }

  if (!costEstimate.pdf_file_id) {
    // Generate PDF if not exists
    const result = await generateCostEstimatePdf(id, language);
    return result.url;
  }

  return await getFileSignedUrl(costEstimate.pdf_file_id, 3600);
}

/**
 * Update estimate status to SENT
 */
export async function markCostEstimateAsSent(
  id: string,
  sentToEmail: string,
  language = "de"
): Promise<CostEstimate> {
  const msg = createServiceMessages(language);

  const existing = await prisma.costEstimate.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError(msg.validation.notFound("Kostenvoranschlag"));
  }

  const updated = await prisma.costEstimate.update({
    where: { id },
    data: {
      status: "SENT",
      sent_at: new Date(),
      sent_to_email: sentToEmail,
    },
    include: costEstimateInclude,
  });

  logger.info("Cost estimate marked as sent", { id, sent_to: sentToEmail });

  return updated;
}

/**
 * Delete expired cost estimates (called by cleanup job)
 * Only deletes CUSTOM type estimates with non-null expired expires_at
 * STUDENT type estimates are never auto-deleted (expires_at is null)
 */
export async function deleteExpiredCostEstimates(): Promise<{ count: number }> {
  const result = await prisma.costEstimate.updateMany({
    where: {
      type: CostEstimateType.CUSTOM, // Only delete CUSTOM type
      expires_at: {
        not: null, // Has an expiry date
        lt: new Date(), // And it has passed
      },
      deleted_at: null,
    },
    data: { deleted_at: new Date() },
  });

  // Also update status to EXPIRED for estimates past valid_until
  await prisma.costEstimate.updateMany({
    where: {
      valid_until: { lt: new Date() },
      status: { not: "EXPIRED" },
      deleted_at: null,
    },
    data: { status: "EXPIRED" },
  });

  logger.info("Expired cost estimates cleaned up", { count: result.count });

  return { count: result.count };
}

/**
 * Convert cost estimate to student registration data
 */
export async function getConversionData(
  id: string,
  language = "de"
): Promise<{
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  postcode: string | null;
  class_id: string;
  price_list_id: string;
}> {
  const msg = createServiceMessages(language);

  const costEstimate = await prisma.costEstimate.findFirst({
    where: { id, deleted_at: null },
  });

  if (!costEstimate) {
    throw new NotFoundError(msg.validation.notFound("Kostenvoranschlag"));
  }

  if (costEstimate.type !== "CUSTOM") {
    throw new BadRequestError(
      "Nur individuelle Kostenvoranschläge können in Fahrschüler konvertiert werden"
    );
  }

  return {
    name: costEstimate.recipient_name,
    email: costEstimate.recipient_email,
    phone: costEstimate.recipient_phone,
    address: costEstimate.recipient_address,
    city: costEstimate.recipient_city,
    postcode: costEstimate.recipient_postcode,
    class_id: costEstimate.class_id,
    price_list_id: costEstimate.price_list_id,
  };
}
