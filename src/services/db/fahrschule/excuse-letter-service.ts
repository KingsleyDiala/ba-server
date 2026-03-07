import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Handlebars from "handlebars";
import prisma from "../../../prismaClient.js";
import { getPuppeteerBrowser } from "@/utils/puppeteer-browser.js";
import { NotFoundError, BadRequestError } from "@/middleware/appError.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { format, isFuture } from "date-fns";
import { de } from "date-fns/locale";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { env } from "@/config/env.js";
import { Resend } from "resend";
import { getFahrschuleRecipientEmail } from "@/utils/email-utils.js";
import { logger } from "@/utils/logger.js";
import { LESSON_TYPE_CONFIG, LessonType } from "@/config/lesson-types.js";
import { DocumentType, DocumentTemplateStatus, Prisma } from "@prisma/client";
import {
  isHTMLTemplate,
  validateTipTapJSON,
  processTipTapTemplate,
  jsonToTipTapDocument,
} from "@/utils/tiptap-utils.js";
import { generateDocumentPDF, imageUrlToBase64 } from "@/utils/pdf-generator.js";
import { getDocumentLayoutConfigService } from "@/services/db/fahrschule/document-layout-service.js";

// S3 client for fetching files directly
const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  },
});

// Initialize Resend client for email
const resend = new Resend(env.RESEND_API_KEY);

// =============================================================================
// Types
// =============================================================================

export interface GenerateExcuseLetterParams {
  studentId: string;
  appointmentType: "training_appointment" | "lesson";
  appointmentId: string;
  recipient?: string; // Optional recipient (school name, employer, etc.)
  branchId: string;
}

export interface SendExcuseLetterEmailParams extends GenerateExcuseLetterParams {
  recipientEmail: string; // Email address to send the letter to
}

interface S3ImageResult {
  dataUri: string;
  isSvg: boolean;
  svgContent: string;
}

export interface ExcuseLetterData {
  branch: {
    name: string;
    logo_url: string;
    logo_is_svg: boolean;
    logo_svg_content: string;
    address: string;
    postcode: string;
    city: string;
    phone: string;
    email: string;
    owner_name: string;
    signature_url?: string; // Optional digital signature image URL
  };
  student: {
    first_name: string;
    last_name: string;
    birth_date: string;
    address: string;
    postcode: string;
    city: string;
  };
  appointment: {
    type: string;
    date: string;
    start_time: string;
    end_time: string;
    duration: string;
    instructor_name?: string;
    is_future: boolean;
  };
  recipient?: string;
  document: {
    generated_date: string;
  };
}

// =============================================================================
// Constants
// =============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATE_PATH = path.join(
  __dirname,
  "../../../templates/documents/entschuldigungsschreiben.html"
);

const sm = createServiceMessages();

// Lesson type labels for group lessons
const LESSON_TYPE_LABELS: Record<string, string> = {
  THEORY_CLASS: "Theorieunterricht",
  PRACTICE_CLASS: "Praktische Übung",
  GROUP_LESSON: "Gruppenunterricht",
};

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Format a date in German locale
 */
function formatGermanDate(date: Date): string {
  return format(date, "dd.MM.yyyy", { locale: de });
}

/**
 * Format time in German format (HH:mm)
 */
function formatTime(date: Date): string {
  return format(date, "HH:mm", { locale: de });
}

/**
 * Calculate duration between two dates in a human-readable format
 */
function calculateDuration(start: Date, end: Date): string {
  const diffMinutes = Math.round((end.getTime() - start.getTime()) / (1000 * 60));
  const hours = Math.floor(diffMinutes / 60);
  const minutes = diffMinutes % 60;

  if (hours > 0 && minutes > 0) {
    return `${hours} Stunde${hours > 1 ? "n" : ""} ${minutes} Minuten`;
  } else if (hours > 0) {
    return `${hours} Stunde${hours > 1 ? "n" : ""}`;
  } else {
    return `${minutes} Minuten`;
  }
}

/**
 * Get appointment type label in German
 * Priority: product name > LESSON_TYPE_CONFIG > LESSON_TYPE_LABELS > fallback
 */
function getAppointmentTypeLabel(type: string, productName?: string): string {
  // 1. Use product name if available (most specific, user-configured)
  if (productName) {
    return productName;
  }

  // 2. Check LESSON_TYPE_CONFIG (for training appointments: NORMAL, HIGHWAY, etc.)
  const lessonTypeConfig = LESSON_TYPE_CONFIG[type as LessonType];
  if (lessonTypeConfig) {
    return lessonTypeConfig.displayNameDe;
  }

  // 3. Check LESSON_TYPE_LABELS (for group lessons: THEORY_CLASS, etc.)
  if (LESSON_TYPE_LABELS[type]) {
    return LESSON_TYPE_LABELS[type];
  }

  // 4. Fallback
  return "Termin";
}

/**
 * Fetch an image from S3 using AWS SDK and convert to base64 data URI for embedding in PDFs.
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
  } catch (error: any) {
    logger.error(`Failed to fetch S3 image as base64: ${error.message}`);
    return emptyResult;
  }
}

/**
 * Check if Resend email service is configured
 */
function isEmailConfigured(): boolean {
  return !!(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL);
}

/**
 * Get the excuse letter template from the database
 * Falls back to the hardcoded HTML file if no template exists or template is not active
 */
async function getExcuseLetterTemplate(): Promise<{
  content: string | Prisma.JsonValue;
  format: "html" | "tiptap";
  isFromDatabase: boolean;
  requiresSignature: boolean;
}> {
  try {
    const template = await prisma.documentTemplate.findFirst({
      where: {
        document_type: DocumentType.EXCUSE_LETTER,
        status: DocumentTemplateStatus.ACTIVE,
        deleted_at: null,
      },
      include: {
        template_versions: {
          where: { is_active: true },
          take: 1,
        },
      },
    });

    if (template && template.template_versions.length > 0) {
      const activeVersion = template.template_versions[0];
      const templateContent = activeVersion.template_content;

      if (isHTMLTemplate(templateContent)) {
        logger.info("Using EXCUSE_LETTER template from database (HTML format)");
        return {
          content: templateContent as string,
          format: "html",
          isFromDatabase: true,
          requiresSignature: template.requires_signature,
        };
      }

      if (validateTipTapJSON(templateContent)) {
        logger.info("Using EXCUSE_LETTER template from database (TipTap JSON format)");
        return {
          content: templateContent,
          format: "tiptap",
          isFromDatabase: true,
          requiresSignature: template.requires_signature,
        };
      }
    }

    // Fall back to hardcoded HTML template file
    logger.info("Using default EXCUSE_LETTER template from file");
    const templateHtml = fs.readFileSync(TEMPLATE_PATH, "utf-8");
    return {
      content: templateHtml,
      format: "html",
      isFromDatabase: false,
      requiresSignature: false,
    };
  } catch (error) {
    logger.warn("Error fetching excuse letter template from database, using default:", error);
    const templateHtml = fs.readFileSync(TEMPLATE_PATH, "utf-8");
    return {
      content: templateHtml,
      format: "html",
      isFromDatabase: false,
      requiresSignature: false,
    };
  }
}

// =============================================================================
// Main Service Functions
// =============================================================================

/**
 * Generate an excuse letter PDF for a student's appointment
 * Returns the PDF as a Buffer (not stored in database)
 */
export async function generateExcuseLetterPDF(
  params: GenerateExcuseLetterParams
): Promise<{ buffer: Buffer; filename: string }> {
  const { studentId, appointmentType, appointmentId, recipient, branchId } = params;

  // Fetch student with branch
  const student = await prisma.student.findFirst({
    where: {
      id: studentId,
      branch_id: branchId,
      deleted_at: null,
    },
  });

  if (!student) {
    throw new NotFoundError(sm.student.notFound());
  }

  // Fetch branch details
  const branch = await prisma.branch.findFirst({
    where: {
      id: branchId,
      deleted_at: null,
    },
  });

  if (!branch) {
    throw new NotFoundError(sm.branch.notFound());
  }

  // Fetch company settings with logo for branding
  const companySettings = await prisma.companySettings.findFirst({
    include: {
      logo_file: true,
    },
  });

  // Fetch logo from S3 and convert to base64
  const logoResult = await fetchS3ImageAsBase64(companySettings?.logo_file);

  // Fetch document layout configuration for signature (if configured)
  const documentLayoutConfig = await prisma.documentLayoutConfiguration.findFirst({
    where: { deleted_at: null },
    include: { signature_file: true },
  });

  // Fetch signature from S3 and convert to base64 (if configured)
  const signatureResult = await fetchS3ImageAsBase64(documentLayoutConfig?.signature_file);

  // Fetch appointment based on type
  let appointmentData: {
    type: string;
    productName?: string;
    start: Date;
    end: Date;
    instructorName?: string;
  };

  if (appointmentType === "training_appointment") {
    const appointment = await prisma.trainingAppointment.findFirst({
      where: {
        id: appointmentId,
        student_id: studentId,
        deleted_at: null,
      },
      include: {
        instructor: true,
        product: true, // Include product for proper type label
      },
    });

    if (!appointment) {
      throw new NotFoundError(sm.appointment.notFound());
    }

    appointmentData = {
      type: appointment.type,
      productName: appointment.product?.name || undefined,
      start: appointment.start,
      end: appointment.end,
      instructorName: appointment.instructor
        ? `${appointment.instructor.first_name} ${appointment.instructor.last_name}`
        : undefined,
    };
  } else if (appointmentType === "lesson") {
    // For group lessons (theory classes, etc.)
    const lesson = await prisma.lesson.findFirst({
      where: {
        id: appointmentId,
        deleted_at: null,
      },
      include: {
        instructor: true,
        students: {
          where: {
            id: studentId,
          },
        },
        training_course: true,
      },
    });

    if (!lesson) {
      throw new NotFoundError(sm.lesson.notFound());
    }

    // Verify student is enrolled in this lesson
    if (lesson.students.length === 0) {
      throw new BadRequestError(sm.excuseLetter.studentNotInLesson());
    }

    appointmentData = {
      type: "THEORY_CLASS",
      productName: lesson.training_course?.name || undefined, // Use course name as product name
      start: lesson.start,
      end: lesson.end,
      instructorName: lesson.instructor
        ? `${lesson.instructor.first_name} ${lesson.instructor.last_name}`
        : undefined,
    };
  } else {
    throw new BadRequestError(sm.excuseLetter.invalidAppointmentType());
  }

  // Prepare template data
  const templateData: ExcuseLetterData = {
    branch: {
      name: branch.name,
      logo_url: logoResult.dataUri,
      logo_is_svg: logoResult.isSvg,
      logo_svg_content: logoResult.svgContent,
      address: branch.address || "",
      postcode: branch.postcode || "",
      city: branch.city || "",
      phone: branch.phone || "",
      email: branch.email || "",
      owner_name: branch.owner_name || branch.name,
      signature_url: signatureResult.dataUri || undefined,
    },
    student: {
      first_name: student.first_name,
      last_name: student.last_name,
      birth_date: student.birthday ? formatGermanDate(new Date(student.birthday)) : "",
      address: student.address || "",
      postcode: student.postcode || "",
      city: student.city || "",
    },
    appointment: {
      type: getAppointmentTypeLabel(appointmentData.type, appointmentData.productName),
      date: formatGermanDate(appointmentData.start),
      start_time: formatTime(appointmentData.start),
      end_time: formatTime(appointmentData.end),
      duration: calculateDuration(appointmentData.start, appointmentData.end),
      instructor_name: appointmentData.instructorName,
      is_future: isFuture(appointmentData.start),
    },
    recipient: recipient,
    document: {
      generated_date: formatGermanDate(new Date()),
    },
  };

  // Load template from database (if available) or fallback to hardcoded file
  const {
    content: templateContent,
    format: templateFormat,
    isFromDatabase,
    requiresSignature,
  } = await getExcuseLetterTemplate();

  let pdfBuffer: Buffer;

  if (templateFormat === "tiptap") {
    // TipTap JSON template: use the standard document generation pipeline
    const tipTapDoc = jsonToTipTapDocument(templateContent);
    let renderedContent = processTipTapTemplate(tipTapDoc, templateData);

    // Fetch layout config for logo, margins, and signature
    const layoutConfig = await getDocumentLayoutConfigService();

    // Inject driving school signature if template has a drivingSchool placeholder
    if (requiresSignature && renderedContent.includes('data-type="drivingSchool"')) {
      if (layoutConfig?.signature_file?.url) {
        try {
          const signatureBase64 = await imageUrlToBase64(layoutConfig.signature_file.url);
          if (signatureBase64) {
            const placeholderRegex =
              /<div[^>]*class="signature-placeholder"[^>]*data-type="drivingSchool"[^>]*>.*?<div class="signature-label"[^>]*>.*?<\/div>\s*<\/div>/gis;

            renderedContent = renderedContent.replace(placeholderRegex, match => {
              const widthMatch = match.match(/data-width="(\d+)"/);
              const heightMatch = match.match(/data-height="(\d+)"/);
              const width = widthMatch ? widthMatch[1] : "150";
              const height = heightMatch ? heightMatch[1] : "75";
              const labelMatch = match.match(/<div class="signature-label"[^>]*>(.*?)<\/div>/);
              const label = labelMatch ? labelMatch[1] : "";

              return `
                <div style="width: ${width}px; margin: 20px 0; text-align: center; page-break-inside: avoid;">
                  ${label ? `<div style="font-weight: bold; color: #1e40af; margin-bottom: 10px;">${label}</div>` : ""}
                  <img src="${signatureBase64}" alt="School Signature" style="width: ${width}px; height: auto; max-height: ${height}px; display: block; margin: 0 auto; line-height: 0;" />
                  <div style="color: #94a3b8; font-family: monospace; font-size: 18px; letter-spacing: 2px; margin: -5px 0 0 0; padding: 0; line-height: 1;">________________________</div>
                </div>
              `.trim();
            });
          }
        } catch (error) {
          logger.error("Failed to inject school signature in excuse letter:", error);
        }
      }
    }

    // Use the standard PDF generator for consistent styling
    pdfBuffer = await generateDocumentPDF(renderedContent, "de", layoutConfig);
  } else {
    // HTML template: use Handlebars + custom Puppeteer rendering (legacy path)
    const compiledTemplate = Handlebars.compile(templateContent);
    const renderedHtml = compiledTemplate(templateData);

    const browser = await getPuppeteerBrowser();
    const page = await browser.newPage();

    try {
      await page.setContent(renderedHtml, { waitUntil: "networkidle0" });

      const pdfUint8Array = await page.pdf({
        format: "A4",
        printBackground: true,
        margin: {
          top: "0",
          right: "0",
          bottom: "0",
          left: "0",
        },
      });

      pdfBuffer = Buffer.from(pdfUint8Array);
    } finally {
      await page.close();
    }
  }

  if (isFromDatabase) {
    logger.debug("Generated excuse letter using database template");
  }

  // Generate filename
  const dateStr = format(new Date(), "yyyy-MM-dd");
  const filename = `Entschuldigungsschreiben_${student.last_name}_${student.first_name}_${dateStr}.pdf`;

  return {
    buffer: pdfBuffer,
    filename,
  };
}

/**
 * Get available appointments for a student that can have excuse letters generated
 * Returns both TrainingAppointments and Lessons
 */
export async function getStudentAppointmentsForExcuseLetter(
  studentId: string,
  branchId: string
): Promise<{
  trainingAppointments: Array<{
    id: string;
    type: string;
    typeLabel: string;
    start: Date;
    end: Date;
    instructorName?: string;
  }>;
  lessons: Array<{
    id: string;
    type: string;
    typeLabel: string;
    start: Date;
    end: Date;
    instructorName?: string;
    courseName?: string;
  }>;
}> {
  // Verify student exists in branch
  const student = await prisma.student.findFirst({
    where: {
      id: studentId,
      branch_id: branchId,
      deleted_at: null,
    },
  });

  if (!student) {
    throw new NotFoundError(sm.student.notFound());
  }

  // Fetch training appointments (1:1 lessons, exams, etc.)
  const trainingAppointments = await prisma.trainingAppointment.findMany({
    where: {
      student_id: studentId,
      deleted_at: null,
      status: {
        in: ["PLANNED", "COMPLETED", "PENDING", "IN_PROGRESS"],
      },
    },
    include: {
      instructor: true,
      product: true, // Include product for proper type label
    },
    orderBy: {
      start: "desc",
    },
    take: 50, // Limit to recent appointments
  });

  // Fetch lessons (group theory classes, etc.)
  const lessons = await prisma.lesson.findMany({
    where: {
      students: {
        some: {
          id: studentId,
        },
      },
      deleted_at: null,
      status: {
        in: ["SCHEDULED", "COMPLETED", "RESCHEDULED"],
      },
    },
    include: {
      instructor: true,
      training_course: true,
    },
    orderBy: {
      start: "desc",
    },
    take: 50,
  });

  return {
    trainingAppointments: trainingAppointments.map(apt => ({
      id: apt.id,
      type: apt.type,
      typeLabel: getAppointmentTypeLabel(apt.type, apt.product?.name),
      start: apt.start,
      end: apt.end,
      instructorName: apt.instructor
        ? `${apt.instructor.first_name} ${apt.instructor.last_name}`
        : undefined,
    })),
    lessons: lessons.map(lesson => ({
      id: lesson.id,
      type: "THEORY_CLASS",
      typeLabel: getAppointmentTypeLabel("THEORY_CLASS", lesson.training_course?.name),
      start: lesson.start,
      end: lesson.end,
      instructorName: lesson.instructor
        ? `${lesson.instructor.first_name} ${lesson.instructor.last_name}`
        : undefined,
      courseName: lesson.training_course?.name,
    })),
  };
}

/**
 * Generate an excuse letter PDF preview (returns base64 string for frontend display)
 */
export async function generateExcuseLetterPreview(
  params: GenerateExcuseLetterParams
): Promise<{ base64: string; filename: string }> {
  const { buffer, filename } = await generateExcuseLetterPDF(params);

  return {
    base64: buffer.toString("base64"),
    filename,
  };
}

/**
 * Send an excuse letter via email with PDF attachment
 */
export async function sendExcuseLetterEmail(
  params: SendExcuseLetterEmailParams
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const { recipientEmail, ...pdfParams } = params;

  // Check if email service is configured
  if (!isEmailConfigured()) {
    logger.warn("Resend not configured. Excuse letter email not sent.");
    return { success: false, error: "Email service not configured" };
  }

  try {
    // Generate the PDF
    const { buffer, filename } = await generateExcuseLetterPDF(pdfParams);

    // Fetch student and branch for email content
    const student = await prisma.student.findFirst({
      where: {
        id: pdfParams.studentId,
        branch_id: pdfParams.branchId,
        deleted_at: null,
      },
    });

    const branch = await prisma.branch.findFirst({
      where: {
        id: pdfParams.branchId,
        deleted_at: null,
      },
    });

    if (!student || !branch) {
      return { success: false, error: "Student or branch not found" };
    }

    // Build email content (simple German email)
    let subject = `Entschuldigungsschreiben - ${student.first_name} ${student.last_name}`;
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #0066cc;">Entschuldigungsschreiben</h2>
        <p>Sehr geehrte Damen und Herren,</p>
        <p>
          anbei erhalten Sie das Entschuldigungsschreiben für
          <strong>${student.first_name} ${student.last_name}</strong>.
        </p>
        <p>
          Bei Rückfragen stehen wir Ihnen gerne zur Verfügung.
        </p>
        <p>Mit freundlichen Grüßen</p>
        <p>
          <strong>${branch.name}</strong><br/>
          ${branch.address ? `${branch.address}<br/>` : ""}
          ${branch.postcode || ""} ${branch.city || ""}<br/>
          ${branch.phone ? `Tel: ${branch.phone}<br/>` : ""}
          ${branch.email ? `E-Mail: ${branch.email}` : ""}
        </p>
      </div>
    `;

    const textContent = `
Entschuldigungsschreiben

Sehr geehrte Damen und Herren,

anbei erhalten Sie das Entschuldigungsschreiben für ${student.first_name} ${student.last_name}.

Bei Rückfragen stehen wir Ihnen gerne zur Verfügung.

Mit freundlichen Grüßen

${branch.name}
${branch.address || ""}
${branch.postcode || ""} ${branch.city || ""}
${branch.phone ? `Tel: ${branch.phone}` : ""}
${branch.email ? `E-Mail: ${branch.email}` : ""}
    `.trim();

    // Apply development/admin email override if configured
    const {
      email: finalRecipient,
      overridden,
      originalEmail: origEmail,
    } = await getFahrschuleRecipientEmail(recipientEmail);
    if (overridden) {
      subject = `[→ ${origEmail}] ${subject}`;
    }

    logger.info(`Sending excuse letter email to: ${finalRecipient}`);

    // Send email via Resend with PDF attachment
    const { data, error } = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: finalRecipient,
      subject,
      html: htmlContent,
      text: textContent,
      attachments: [
        {
          content: buffer,
          filename,
        },
      ],
    });

    if (error) {
      logger.error("Resend error:", {
        name: error.name,
        message: error.message,
      });
      return {
        success: false,
        error: error.message || "Failed to send email",
      };
    }

    logger.info(`Excuse letter email sent successfully. Message ID: ${data?.id}`);

    return { success: true, messageId: data?.id };
  } catch (error: any) {
    logger.error("Failed to send excuse letter email:", error.message);
    return {
      success: false,
      error: error.message || "Failed to send email",
    };
  }
}
