import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Handlebars from "handlebars";
import prisma from "../../../prismaClient.js";
import { getPuppeteerBrowser } from "@/utils/puppeteer-browser.js";
import { NotFoundError, BadRequestError } from "@/middleware/appError.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { env } from "@/config/env.js";
import { Resend } from "resend";
import { getFahrschuleRecipientEmail } from "@/utils/email-utils.js";
import { logger } from "@/utils/logger.js";
import { TrainingHoursType, AttendanceStatus, ExamResult } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getCompanySettings } from "./companySettings.js";

// Initialize Resend client for email
const resend = new Resend(env.RESEND_API_KEY);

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

// =============================================================================
// Types
// =============================================================================

export interface GenerateAusbildungsnachweisParams {
  studentId: string;
  classId: string;
  branchId: string;
}

export interface SendAusbildungsnachweisEmailParams extends GenerateAusbildungsnachweisParams {
  recipientEmail: string;
  recipientName?: string; // New school name
}

interface ProgressItem {
  completed: number;
  required: number;
  remaining: number;
  status: "completed" | "in-progress" | "not-started";
  status_text: string;
}

interface TheoryLessonItem {
  date: string;
  lesson_number: string;
  topic: string;
  duration: string;
  instructor: string;
  notes: string;
}

interface PracticalLessonItem {
  date: string;
  type: string;
  route: string;
  duration: string;
  instructor: string;
  objectives: string;
  signature: string;
}

interface ExamItem {
  type: string;
  date: string;
  examiner: string;
  result: string;
  result_status: string;
  notes: string;
}

export interface AusbildungsnachweisData {
  student: {
    first_name: string;
    last_name: string;
    birthday: string;
    registration_date: string;
    license_class: string;
  };
  branch: {
    name: string;
    address: string;
    postcode: string;
    city: string;
    phone: string;
    email: string;
    logo_url?: string;
    logo_is_svg?: boolean;
    logo_svg_content?: string;
  };
  progress: {
    theory_basic_required: number;
    theory_basic_completed: number;
    theory_basic_remaining: number;
    theory_basic_status: string;
    theory_basic_status_text: string;

    theory_additional_required: number;
    theory_additional_completed: number;
    theory_additional_remaining: number;
    theory_additional_status: string;
    theory_additional_status_text: string;

    basic_driving_completed: number;
    basic_driving_status: string;
    basic_driving_status_text: string;

    overland_required: number;
    overland_completed: number;
    overland_remaining: number;
    overland_status: string;
    overland_status_text: string;

    highway_required: number;
    highway_completed: number;
    highway_remaining: number;
    highway_status: string;
    highway_status_text: string;

    night_required: number;
    night_completed: number;
    night_remaining: number;
    night_status: string;
    night_status_text: string;
  };
  theory_lessons: TheoryLessonItem[];
  practical_lessons: PracticalLessonItem[];
  exams: ExamItem[];
  notes: {
    general: string;
  };
  document: {
    generated_date: string;
    generated_time: string;
    id: string;
  };
}

// =============================================================================
// Constants
// =============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATE_PATH = path.join(__dirname, "../../../templates/documents/ausbildungsnachweis.html");

const sm = createServiceMessages();

// Default required hours for Class B (can be overridden by TrainingHours settings)
const DEFAULT_REQUIREMENTS = {
  THEORY_BASIC: 12,
  THEORY_ADDITIONAL: 2,
  SPECIAL_HIGHWAY: 4,
  SPECIAL_RURAL: 5,
  SPECIAL_NIGHT: 3,
};

// Training type labels in German
const TRAINING_TYPE_LABELS: Record<string, string> = {
  NORMAL: "Normalfahrt",
  SPECIAL_HIGHWAY: "Autobahnfahrt",
  SPECIAL_RURAL: "Überlandfahrt",
  SPECIAL_NIGHT: "Nachtfahrt",
  SIMULATOR: "Simulatorfahrt",
  EXAM: "Prüfungsfahrt",
  PRACTICAL: "Fahrstunde",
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
 * Format time in German format
 */
function formatGermanTime(date: Date): string {
  return format(date, "HH:mm", { locale: de });
}

type ProgressStatus = "completed" | "in-progress" | "not-started";

/**
 * Calculate progress status
 */
function getProgressStatus(
  completed: number,
  required: number
): { status: ProgressStatus; status_text: string } {
  if (required === 0) {
    return { status: "completed", status_text: "Abgeschlossen" };
  }
  if (completed >= required) {
    return { status: "completed", status_text: "Abgeschlossen" };
  }
  if (completed > 0) {
    return { status: "in-progress", status_text: "In Bearbeitung" };
  }
  return { status: "not-started", status_text: "Nicht begonnen" };
}

/**
 * Check if Resend email service is configured
 */
function isEmailConfigured(): boolean {
  return !!(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL);
}

/**
 * Map training appointment type to German label
 */
function getTrainingTypeLabel(type: string): string {
  return TRAINING_TYPE_LABELS[type] || type;
}

/**
 * Map exam result to German
 */
function getExamResultText(result: ExamResult): { text: string; status: string } {
  switch (result) {
    case "PASSED":
      return { text: "Bestanden", status: "completed" };
    case "FAILED":
      return { text: "Nicht bestanden", status: "not-started" };
    case "CANCELLED":
      return { text: "Abgesagt", status: "in-progress" };
    case "NO_SHOW":
      return { text: "Nicht erschienen", status: "not-started" };
    default:
      return { text: result, status: "in-progress" };
  }
}

// =============================================================================
// Main Service Functions
// =============================================================================

/**
 * Get student's training data for the Ausbildungsnachweis
 */
export async function getStudentTrainingData(
  studentId: string,
  classId: string,
  branchId: string
): Promise<AusbildungsnachweisData> {
  // Fetch student
  const student = await prisma.student.findFirst({
    where: {
      id: studentId,
      branch_id: branchId,
      deleted_at: null,
    },
    include: {
      classes: {
        where: { id: classId },
      },
    },
  });

  if (!student) {
    throw new NotFoundError(sm.student.notFound());
  }

  // Fetch branch
  const branch = await prisma.branch.findFirst({
    where: {
      id: branchId,
      deleted_at: null,
    },
  });

  if (!branch) {
    throw new NotFoundError(sm.branch.notFound());
  }

  // Fetch company settings to get logo (singleton - no branchId parameter)
  const companySettings = await getCompanySettings();

  // Fetch logo from S3 and convert to base64
  const logoResult = await fetchS3ImageAsBase64(companySettings?.logo_file);

  // Fetch the class info
  const licenseClass = await prisma.class.findFirst({
    where: { id: classId },
  });

  if (!licenseClass) {
    throw new BadRequestError("License class not found");
  }

  // Validate student is enrolled in this class
  if (!student.classes || student.classes.length === 0) {
    throw new BadRequestError("Student is not enrolled in this license class");
  }

  // Fetch training progress for this student and class
  const trainingProgress = await prisma.trainingProgress.findMany({
    where: {
      student_id: studentId,
      class_id: classId,
    },
    include: {
      training_hour: true,
    },
  });

  // Fetch training hours requirements for the class
  const trainingHours = await prisma.trainingHours.findMany({
    where: {
      class_id: classId,
    },
  });

  // Build requirements map
  const requirementsMap = new Map<TrainingHoursType, number>();
  trainingHours.forEach(th => {
    requirementsMap.set(th.type, th.mandatory_hours);
  });

  // Build progress map from TrainingProgress
  const progressMap = new Map<TrainingHoursType, number>();
  trainingProgress.forEach(tp => {
    progressMap.set(tp.type, tp.completed_hours);
  });

  // Helper function to get progress for a type
  const getProgress = (type: TrainingHoursType, defaultRequired: number): ProgressItem => {
    const required = requirementsMap.get(type) ?? defaultRequired;
    const completed = progressMap.get(type) ?? 0;
    const remaining = Math.max(0, required - completed);
    const { status, status_text } = getProgressStatus(completed, required);
    return { completed, required, remaining, status, status_text };
  };

  // Build progress data
  const theoryBasic = getProgress(TrainingHoursType.THEORY, DEFAULT_REQUIREMENTS.THEORY_BASIC);
  const theoryAdditional = getProgress(
    TrainingHoursType.THEORY,
    DEFAULT_REQUIREMENTS.THEORY_ADDITIONAL
  );
  const basicDriving = getProgress(TrainingHoursType.PRACTICAL, 0);
  const overland = getProgress(TrainingHoursType.SPECIAL_RURAL, DEFAULT_REQUIREMENTS.SPECIAL_RURAL);
  const highway = getProgress(
    TrainingHoursType.SPECIAL_HIGHWAY,
    DEFAULT_REQUIREMENTS.SPECIAL_HIGHWAY
  );
  const night = getProgress(TrainingHoursType.SPECIAL_NIGHT, DEFAULT_REQUIREMENTS.SPECIAL_NIGHT);

  // Fetch theory lesson attendance — filtered by class through TrainingCourse
  const theoryAttendance = await prisma.lessonAttendance.findMany({
    where: {
      student_id: studentId,
      status: AttendanceStatus.PRESENT,
      deleted_at: null,
      lesson: {
        training_course: {
          classes: {
            some: { id: classId },
          },
        },
      },
    },
    include: {
      lesson: {
        include: {
          instructor: true,
          training_course: true,
        },
      },
    },
    orderBy: {
      lesson: {
        start: "asc",
      },
    },
  });

  // Build theory lessons list
  const theory_lessons: TheoryLessonItem[] = theoryAttendance.map((attendance, index) => {
    const lesson = attendance.lesson;
    const durationMinutes = lesson
      ? Math.round((lesson.end.getTime() - lesson.start.getTime()) / (1000 * 60))
      : 90;

    return {
      date: lesson ? formatGermanDate(lesson.start) : "",
      lesson_number: `${index + 1}`,
      topic: lesson?.training_course?.name || "Theorieunterricht",
      duration: String(durationMinutes),
      instructor: lesson?.instructor
        ? `${lesson.instructor.first_name} ${lesson.instructor.last_name}`
        : "",
      notes: attendance.signed_at ? "Unterschrieben" : "",
    };
  });

  // Fetch practical training appointments — filtered by class
  const practicalAppointments = await prisma.trainingAppointment.findMany({
    where: {
      student_id: studentId,
      class_id: classId,
      deleted_at: null,
      status: {
        in: ["COMPLETED", "PASSED"],
      },
    },
    include: {
      instructor: true,
      product: true,
    },
    orderBy: {
      start: "asc",
    },
  });

  // Build practical lessons list
  const practical_lessons: PracticalLessonItem[] = practicalAppointments.map(apt => {
    const durationMinutes = Math.round((apt.end.getTime() - apt.start.getTime()) / (1000 * 60));

    return {
      date: formatGermanDate(apt.start),
      type: getTrainingTypeLabel(apt.type),
      route: apt.notes || "-",
      duration: String(durationMinutes),
      instructor: apt.instructor ? `${apt.instructor.first_name} ${apt.instructor.last_name}` : "",
      objectives: apt.product?.name || getTrainingTypeLabel(apt.type),
      signature: "✓",
    };
  });

  // Fetch exam history
  const studentExams = await prisma.studentExam.findMany({
    where: {
      student_id: studentId,
      class_id: classId,
      deleted_at: null,
    },
    include: {
      test_planner: {
        include: {
          test_center: true,
        },
      },
    },
    orderBy: {
      scheduled_date: "asc",
    },
  });

  // Build exams list
  const exams: ExamItem[] = studentExams.map(exam => {
    const { text, status } = exam.result
      ? getExamResultText(exam.result)
      : { text: "Ausstehend", status: "in-progress" };

    return {
      type: exam.exam_type === "THEORY" ? "Theorieprüfung" : "Praktische Prüfung",
      date: exam.actual_date
        ? formatGermanDate(exam.actual_date)
        : exam.scheduled_date
          ? formatGermanDate(exam.scheduled_date)
          : "-",
      examiner: exam.test_planner?.test_center?.name || "-",
      result: text,
      result_status: status,
      notes: exam.notes || "",
    };
  });

  // Generate document metadata
  const now = new Date();
  const documentData: AusbildungsnachweisData = {
    student: {
      first_name: student.first_name,
      last_name: student.last_name,
      birthday: student.birthday ? formatGermanDate(new Date(student.birthday)) : "",
      registration_date: student.registration_date
        ? formatGermanDate(student.registration_date)
        : student.registered_at
          ? formatGermanDate(student.registered_at)
          : "",
      license_class: licenseClass.name,
    },
    branch: {
      name: branch.name,
      address: branch.address || "",
      postcode: branch.postcode || "",
      city: branch.city || "",
      phone: branch.phone || "",
      email: branch.email || "",
      logo_url: logoResult.dataUri || undefined,
      logo_is_svg: logoResult.isSvg,
      logo_svg_content: logoResult.svgContent || undefined,
    },
    progress: {
      theory_basic_required: theoryBasic.required,
      theory_basic_completed: theoryBasic.completed,
      theory_basic_remaining: theoryBasic.remaining,
      theory_basic_status: theoryBasic.status,
      theory_basic_status_text: theoryBasic.status_text,

      theory_additional_required: theoryAdditional.required,
      theory_additional_completed: theoryAdditional.completed,
      theory_additional_remaining: theoryAdditional.remaining,
      theory_additional_status: theoryAdditional.status,
      theory_additional_status_text: theoryAdditional.status_text,

      basic_driving_completed: basicDriving.completed,
      basic_driving_status: basicDriving.status,
      basic_driving_status_text: basicDriving.status_text,

      overland_required: overland.required,
      overland_completed: overland.completed,
      overland_remaining: overland.remaining,
      overland_status: overland.status,
      overland_status_text: overland.status_text,

      highway_required: highway.required,
      highway_completed: highway.completed,
      highway_remaining: highway.remaining,
      highway_status: highway.status,
      highway_status_text: highway.status_text,

      night_required: night.required,
      night_completed: night.completed,
      night_remaining: night.remaining,
      night_status: night.status,
      night_status_text: night.status_text,
    },
    theory_lessons,
    practical_lessons,
    exams,
    notes: {
      general: "",
    },
    document: {
      generated_date: formatGermanDate(now),
      generated_time: formatGermanTime(now),
      id: uuidv4().slice(0, 8).toUpperCase(),
    },
  };

  return documentData;
}

/**
 * Generate Ausbildungsnachweis PDF
 */
export async function generateAusbildungsnachweisPDF(
  params: GenerateAusbildungsnachweisParams
): Promise<{ buffer: Buffer; filename: string }> {
  const { studentId, classId, branchId } = params;

  // Get training data
  const data = await getStudentTrainingData(studentId, classId, branchId);

  // Load and compile template
  const templateHtml = fs.readFileSync(TEMPLATE_PATH, "utf-8");
  const template = Handlebars.compile(templateHtml);
  const renderedHtml = template(data);

  // Generate PDF with Puppeteer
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

    // Generate filename
    const dateStr = format(new Date(), "yyyy-MM-dd");
    const filename = `Ausbildungsnachweis_${data.student.last_name}_${data.student.first_name}_${data.student.license_class}_${dateStr}.pdf`;

    return {
      buffer: Buffer.from(pdfUint8Array),
      filename,
    };
  } finally {
    await page.close();
  }
}

/**
 * Generate Ausbildungsnachweis PDF preview (base64)
 */
export async function generateAusbildungsnachweisPreview(
  params: GenerateAusbildungsnachweisParams
): Promise<{ base64: string; filename: string }> {
  const { buffer, filename } = await generateAusbildungsnachweisPDF(params);

  return {
    base64: buffer.toString("base64"),
    filename,
  };
}

/**
 * Send Ausbildungsnachweis via email
 */
export async function sendAusbildungsnachweisEmail(
  params: SendAusbildungsnachweisEmailParams
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const { recipientEmail, recipientName, ...pdfParams } = params;

  if (!isEmailConfigured()) {
    logger.warn("Resend not configured. Ausbildungsnachweis email not sent.");
    return { success: false, error: "Email service not configured" };
  }

  try {
    // Generate the PDF
    const { buffer, filename } = await generateAusbildungsnachweisPDF(pdfParams);

    // Get training data for email content
    const data = await getStudentTrainingData(
      pdfParams.studentId,
      pdfParams.classId,
      pdfParams.branchId
    );

    let subject = `Ausbildungsnachweis - ${data.student.first_name} ${data.student.last_name}`;

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #007bff;">Ausbildungsnachweis</h2>
        <p>Sehr geehrte Damen und Herren${recipientName ? ` der ${recipientName}` : ""},</p>
        <p>
          anbei erhalten Sie den Ausbildungsnachweis für
          <strong>${data.student.first_name} ${data.student.last_name}</strong>
          (Führerscheinklasse ${data.student.license_class}).
        </p>
        <p>
          Der Nachweis dokumentiert den bisherigen Ausbildungsverlauf gemäß § 6 FahrschAusbO.
        </p>
        <p>
          Bei Rückfragen stehen wir Ihnen gerne zur Verfügung.
        </p>
        <p>Mit freundlichen Grüßen</p>
        <p>
          <strong>${data.branch.name}</strong><br/>
          ${data.branch.address ? `${data.branch.address}<br/>` : ""}
          ${data.branch.postcode || ""} ${data.branch.city || ""}<br/>
          ${data.branch.phone ? `Tel: ${data.branch.phone}<br/>` : ""}
          ${data.branch.email ? `E-Mail: ${data.branch.email}` : ""}
        </p>
      </div>
    `;

    const textContent = `
Ausbildungsnachweis

Sehr geehrte Damen und Herren${recipientName ? ` der ${recipientName}` : ""},

anbei erhalten Sie den Ausbildungsnachweis für ${data.student.first_name} ${data.student.last_name} (Führerscheinklasse ${data.student.license_class}).

Der Nachweis dokumentiert den bisherigen Ausbildungsverlauf gemäß § 6 FahrschAusbO.

Bei Rückfragen stehen wir Ihnen gerne zur Verfügung.

Mit freundlichen Grüßen

${data.branch.name}
${data.branch.address || ""}
${data.branch.postcode || ""} ${data.branch.city || ""}
${data.branch.phone ? `Tel: ${data.branch.phone}` : ""}
${data.branch.email ? `E-Mail: ${data.branch.email}` : ""}
    `.trim();

    const {
      email: finalRecipient,
      overridden,
      originalEmail: origEmail,
    } = await getFahrschuleRecipientEmail(recipientEmail);
    if (overridden) {
      subject = `[→ ${origEmail}] ${subject}`;
    }

    logger.info(`Sending Ausbildungsnachweis email to: ${finalRecipient}`);

    const { data: emailData, error } = await resend.emails.send({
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

    logger.info(`Ausbildungsnachweis email sent successfully. Message ID: ${emailData?.id}`);

    return { success: true, messageId: emailData?.id };
  } catch (error: any) {
    logger.error("Failed to send Ausbildungsnachweis email:", error.message);
    return {
      success: false,
      error: error.message || "Failed to send email",
    };
  }
}

/**
 * Get available license classes for a student
 */
export async function getStudentLicenseClasses(
  studentId: string,
  branchId: string
): Promise<Array<{ id: string; name: string }>> {
  const student = await prisma.student.findFirst({
    where: {
      id: studentId,
      branch_id: branchId,
      deleted_at: null,
    },
    include: {
      classes: {
        where: {
          is_active: true,
        },
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!student) {
    throw new NotFoundError(sm.student.notFound());
  }

  return student.classes;
}
