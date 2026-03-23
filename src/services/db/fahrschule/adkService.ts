/**
 * ADK Service (Ausbildungsdiagrammkarte)
 *
 * Manages the digital training diagram card per §5 FahrschAusbO.
 * Handles curriculum topics, per-lesson ratings, student progress aggregation,
 * and PDF generation data.
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Handlebars from "handlebars";
import prisma from "@/prismaClient.js";
import { AdkStage } from "@prisma/client";
import { BadRequestError, NotFoundError, ForbiddenError } from "@/middleware/appError.js";
import { getPuppeteerBrowser } from "@/utils/puppeteer-browser.js";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { v4 as uuidv4 } from "uuid";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { env } from "@/config/env.js";
import { getCompanySettings } from "./companySettings.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";

// =============================================================================
// Types
// =============================================================================

export interface AdkTopicWithRatings {
  id: string;
  stage: AdkStage;
  topicNumber: number;
  nameDe: string;
  nameEn: string | null;
  descriptionDe: string | null;
  descriptionEn: string | null;
  isOfficial: boolean;
  isGrundfahraufgabe: boolean;
  applicableClasses: string[];
}

export interface AdkTopicProgress extends AdkTopicWithRatings {
  latestRating: number | null;
  averageRating: number | null;
  bestRating: number | null;
  timesPracticed: number;
  latestNote: string | null;
  notes: { note: string; date: string; instructorName: string }[];
}

export interface AdkStageProgress {
  stage: AdkStage;
  topics: AdkTopicProgress[];
  averageRating: number | null;
  completedTopics: number;
  totalTopics: number;
}

export interface StudentAdkProgress {
  stages: AdkStageProgress[];
  overallAverageRating: number | null;
  totalTopicsPracticed: number;
  totalTopics: number;
}

export interface AdkRatingInput {
  topicId: string;
  rating: number;
  note?: string;
}

export interface CreateCustomTopicInput {
  stage: AdkStage;
  topicNumber?: number;
  nameDe: string;
  nameEn?: string;
  descriptionDe?: string;
  descriptionEn?: string;
  isGrundfahraufgabe?: boolean;
  applicableClasses?: string[];
}

// =============================================================================
// Curriculum Functions
// =============================================================================

/**
 * Get all ADK curriculum topics, optionally filtered by class
 */
async function getAdkCurriculum(classId?: string) {
  const topics = await prisma.adkCurriculumTopic.findMany({
    where: {
      deleted_at: null,
    },
    orderBy: [{ stage: "asc" }, { topic_number: "asc" }],
  });

  // Filter by applicable classes if classId is provided
  let filteredTopics = topics;
  if (classId) {
    const classRecord = await prisma.class.findUnique({
      where: { id: classId },
      select: { name: true },
    });

    if (classRecord) {
      filteredTopics = topics.filter(
        t => t.applicable_classes.length === 0 || t.applicable_classes.includes(classRecord.name)
      );
    }
  }

  // Group by stage
  const grouped: Record<string, AdkTopicWithRatings[]> = {};
  for (const topic of filteredTopics) {
    if (!grouped[topic.stage]) {
      grouped[topic.stage] = [];
    }
    grouped[topic.stage].push(mapTopicToDto(topic));
  }

  return grouped;
}

/** Maps a raw Prisma AdkCurriculumTopic to the camelCase DTO used by the API. */
function mapTopicToDto(topic: {
  id: string;
  stage: AdkStage;
  topic_number: number;
  name_de: string;
  name_en: string | null;
  description_de: string | null;
  description_en: string | null;
  is_official: boolean;
  is_grundfahraufgabe: boolean;
  applicable_classes: string[];
}): AdkTopicWithRatings {
  return {
    id: topic.id,
    stage: topic.stage,
    topicNumber: topic.topic_number,
    nameDe: topic.name_de,
    nameEn: topic.name_en,
    descriptionDe: topic.description_de,
    descriptionEn: topic.description_en,
    isOfficial: topic.is_official,
    isGrundfahraufgabe: topic.is_grundfahraufgabe,
    applicableClasses: topic.applicable_classes,
  };
}

/**
 * Get a single curriculum topic by ID
 */
async function getAdkTopic(topicId: string, language?: string) {
  const messages = createServiceMessages(language);
  const topic = await prisma.adkCurriculumTopic.findFirst({
    where: { id: topicId, deleted_at: null },
  });

  if (!topic) {
    throw new NotFoundError(messages.database.recordNotFound());
  }

  return topic;
}

/**
 * Create a custom (non-official) curriculum topic
 */
async function createCustomTopic(data: CreateCustomTopicInput) {
  // Determine the next topic_number in the stage if not provided
  let topicNumber = data.topicNumber;
  if (topicNumber === undefined) {
    const maxTopic = await prisma.adkCurriculumTopic.findFirst({
      where: { stage: data.stage, deleted_at: null },
      orderBy: { topic_number: "desc" },
      select: { topic_number: true },
    });
    topicNumber = (maxTopic?.topic_number ?? 0) + 1;
  }

  const topic = await prisma.adkCurriculumTopic.create({
    data: {
      stage: data.stage,
      topic_number: topicNumber,
      name_de: data.nameDe,
      name_en: data.nameEn,
      description_de: data.descriptionDe,
      description_en: data.descriptionEn,
      is_official: false,
      is_grundfahraufgabe: data.isGrundfahraufgabe ?? false,
      applicable_classes: data.applicableClasses ?? [],
    },
  });

  return mapTopicToDto(topic);
}

/**
 * Update a custom (non-official) topic
 */
async function updateCustomTopic(
  topicId: string,
  data: Partial<CreateCustomTopicInput>,
  language?: string
) {
  const messages = createServiceMessages(language);
  const existing = await prisma.adkCurriculumTopic.findFirst({
    where: { id: topicId, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError(messages.database.recordNotFound());
  }

  if (existing.is_official) {
    throw new ForbiddenError(messages.server.forbidden());
  }

  const topic = await prisma.adkCurriculumTopic.update({
    where: { id: topicId },
    data: {
      ...(data.stage !== undefined && { stage: data.stage }),
      ...(data.topicNumber !== undefined && { topic_number: data.topicNumber }),
      ...(data.nameDe !== undefined && { name_de: data.nameDe }),
      ...(data.nameEn !== undefined && { name_en: data.nameEn }),
      ...(data.descriptionDe !== undefined && { description_de: data.descriptionDe }),
      ...(data.descriptionEn !== undefined && { description_en: data.descriptionEn }),
      ...(data.isGrundfahraufgabe !== undefined && {
        is_grundfahraufgabe: data.isGrundfahraufgabe,
      }),
      ...(data.applicableClasses !== undefined && { applicable_classes: data.applicableClasses }),
    },
  });

  return mapTopicToDto(topic);
}

/**
 * Soft-delete a custom (non-official) topic
 */
async function deleteCustomTopic(topicId: string, language?: string) {
  const messages = createServiceMessages(language);
  const existing = await prisma.adkCurriculumTopic.findFirst({
    where: { id: topicId, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError(messages.database.recordNotFound());
  }

  if (existing.is_official) {
    throw new ForbiddenError(messages.server.forbidden());
  }

  await prisma.adkCurriculumTopic.update({
    where: { id: topicId },
    data: { deleted_at: new Date() },
  });
}

// =============================================================================
// Rating Functions
// =============================================================================

/**
 * Create ADK topic ratings for a completed lesson (batch)
 */
async function createAdkTopicRatings(
  appointmentId: string,
  studentId: string,
  classId: string,
  instructorId: string,
  ratings: AdkRatingInput[],
  language?: string
) {
  const messages = createServiceMessages(language);

  // Validate appointment exists and is completed
  const appointment = await prisma.trainingAppointment.findUnique({
    where: { id: appointmentId },
    select: { id: true, status: true, student_id: true, class_id: true, instructor_id: true },
  });

  if (!appointment) {
    throw new NotFoundError(messages.database.recordNotFound());
  }

  // Verify the instructor owns this appointment
  if (appointment.instructor_id !== instructorId) {
    throw new ForbiddenError(messages.server.forbidden());
  }

  if (appointment.status !== "COMPLETED") {
    throw new BadRequestError(messages.server.badRequest());
  }

  // Validate all topics exist
  const topicIds = ratings.map(r => r.topicId);
  const topics = await prisma.adkCurriculumTopic.findMany({
    where: { id: { in: topicIds }, deleted_at: null },
    select: { id: true },
  });

  if (topics.length !== topicIds.length) {
    throw new BadRequestError(messages.server.badRequest());
  }

  // Validate ratings are 1-5
  for (const r of ratings) {
    if (r.rating < 1 || r.rating > 5 || !Number.isInteger(r.rating)) {
      throw new BadRequestError(messages.server.badRequest());
    }
  }

  // Check for duplicate topics in the same appointment
  const existingRatings = await prisma.adkTopicRating.findMany({
    where: {
      appointment_id: appointmentId,
      topic_id: { in: topicIds },
    },
    select: { topic_id: true },
  });

  if (existingRatings.length > 0) {
    throw new BadRequestError(messages.server.conflict());
  }

  // Batch create
  const created = await prisma.adkTopicRating.createMany({
    data: ratings.map(r => ({
      topic_id: r.topicId,
      appointment_id: appointmentId,
      student_id: studentId,
      instructor_id: instructorId,
      class_id: classId,
      rating: r.rating,
      note: r.note || null,
    })),
  });

  return created;
}

/**
 * Get all ADK ratings for a specific appointment
 */
async function getAdkRatingsForAppointment(appointmentId: string) {
  const ratings = await prisma.adkTopicRating.findMany({
    where: { appointment_id: appointmentId },
    include: {
      topic: {
        select: {
          id: true,
          stage: true,
          topic_number: true,
          name_de: true,
          name_en: true,
          is_grundfahraufgabe: true,
        },
      },
    },
    orderBy: [{ topic: { stage: "asc" } }, { topic: { topic_number: "asc" } }],
  });

  return ratings.map(r => ({
    id: r.id,
    topicId: r.topic_id,
    topicNameDe: r.topic.name_de,
    topicNameEn: r.topic.name_en,
    stage: r.topic.stage,
    topicNumber: r.topic.topic_number,
    rating: r.rating,
    note: r.note,
    isGrundfahraufgabe: r.topic.is_grundfahraufgabe,
    createdAt: r.created_at,
  }));
}

/**
 * Update a single ADK rating
 */
async function updateAdkTopicRating(
  ratingId: string,
  instructorId: string,
  data: { rating?: number; note?: string },
  language?: string
) {
  const messages = createServiceMessages(language);
  const existing = await prisma.adkTopicRating.findUnique({
    where: { id: ratingId },
  });

  if (!existing) {
    throw new NotFoundError(messages.database.recordNotFound());
  }

  if (existing.instructor_id !== instructorId) {
    throw new ForbiddenError(messages.server.forbidden());
  }

  if (data.rating !== undefined) {
    if (data.rating < 1 || data.rating > 5 || !Number.isInteger(data.rating)) {
      throw new BadRequestError(messages.server.badRequest());
    }
  }

  const updated = await prisma.adkTopicRating.update({
    where: { id: ratingId },
    data: {
      ...(data.rating !== undefined && { rating: data.rating }),
      ...(data.note !== undefined && { note: data.note || null }),
    },
  });

  return updated;
}

/**
 * Delete an ADK rating
 */
async function deleteAdkTopicRating(ratingId: string, instructorId: string, language?: string) {
  const messages = createServiceMessages(language);
  const existing = await prisma.adkTopicRating.findUnique({
    where: { id: ratingId },
  });

  if (!existing) {
    throw new NotFoundError(messages.database.recordNotFound());
  }

  if (existing.instructor_id !== instructorId) {
    throw new ForbiddenError(messages.server.forbidden());
  }

  await prisma.adkTopicRating.delete({
    where: { id: ratingId },
  });
}

// =============================================================================
// Progress Aggregation
// =============================================================================

/**
 * Get aggregated ADK progress for a student in a specific class
 */
async function getStudentAdkProgress(
  studentId: string,
  classId: string,
  includeNotes: boolean = true
): Promise<StudentAdkProgress> {
  // Get all curriculum topics applicable to this class
  const classRecord = await prisma.class.findUnique({
    where: { id: classId },
    select: { name: true },
  });

  const allTopics = await prisma.adkCurriculumTopic.findMany({
    where: { deleted_at: null },
    orderBy: [{ stage: "asc" }, { topic_number: "asc" }],
  });

  const applicableTopics = classRecord
    ? allTopics.filter(
        t => t.applicable_classes.length === 0 || t.applicable_classes.includes(classRecord.name)
      )
    : allTopics;

  // Get all ratings for this student+class
  const ratings = await prisma.adkTopicRating.findMany({
    where: {
      student_id: studentId,
      class_id: classId,
    },
    include: {
      instructor: {
        select: { first_name: true, last_name: true },
      },
    },
    orderBy: { created_at: "desc" },
  });

  // Group ratings by topic_id
  const ratingsByTopic: Record<string, typeof ratings> = {};
  for (const r of ratings) {
    if (!ratingsByTopic[r.topic_id]) {
      ratingsByTopic[r.topic_id] = [];
    }
    ratingsByTopic[r.topic_id].push(r);
  }

  // Build progress per topic
  const topicProgresses: AdkTopicProgress[] = applicableTopics.map(topic => {
    const topicRatings = ratingsByTopic[topic.id] || [];
    const ratingValues = topicRatings.map(r => r.rating);

    return {
      id: topic.id,
      stage: topic.stage,
      topicNumber: topic.topic_number,
      nameDe: topic.name_de,
      nameEn: topic.name_en,
      descriptionDe: topic.description_de,
      descriptionEn: topic.description_en,
      isOfficial: topic.is_official,
      isGrundfahraufgabe: topic.is_grundfahraufgabe,
      applicableClasses: topic.applicable_classes,
      latestRating: topicRatings.length > 0 ? topicRatings[0].rating : null,
      averageRating:
        ratingValues.length > 0
          ? Math.round((ratingValues.reduce((a, b) => a + b, 0) / ratingValues.length) * 10) / 10
          : null,
      bestRating: ratingValues.length > 0 ? Math.max(...ratingValues) : null,
      timesPracticed: topicRatings.length,
      latestNote: includeNotes && topicRatings.length > 0 ? topicRatings[0].note : null,
      notes: includeNotes
        ? topicRatings
            .filter(r => r.note)
            .map(r => ({
              note: r.note!,
              date: r.created_at.toISOString(),
              instructorName: `${r.instructor.first_name} ${r.instructor.last_name}`,
            }))
        : [],
    };
  });

  // Group into stages
  const stageOrder: AdkStage[] = [
    AdkStage.BASIC,
    AdkStage.INTERMEDIATE,
    AdkStage.ADVANCED,
    AdkStage.SPECIAL_DRIVES,
    AdkStage.EXAM_PREPARATION,
    AdkStage.BASIC_DRIVING_TASKS,
  ];

  const stages: AdkStageProgress[] = stageOrder
    .map(stage => {
      const stageTopics = topicProgresses.filter(t => t.stage === stage);
      const practicedTopics = stageTopics.filter(t => t.timesPracticed > 0);
      const avgRatings = practicedTopics
        .map(t => t.averageRating)
        .filter((r): r is number => r !== null);

      return {
        stage,
        topics: stageTopics,
        averageRating:
          avgRatings.length > 0
            ? Math.round((avgRatings.reduce((a, b) => a + b, 0) / avgRatings.length) * 10) / 10
            : null,
        completedTopics: practicedTopics.length,
        totalTopics: stageTopics.length,
      };
    })
    .filter(s => s.totalTopics > 0);

  // Overall stats
  const allPracticed = topicProgresses.filter(t => t.timesPracticed > 0);
  const allAvgRatings = allPracticed
    .map(t => t.averageRating)
    .filter((r): r is number => r !== null);

  return {
    stages,
    overallAverageRating:
      allAvgRatings.length > 0
        ? Math.round((allAvgRatings.reduce((a, b) => a + b, 0) / allAvgRatings.length) * 10) / 10
        : null,
    totalTopicsPracticed: allPracticed.length,
    totalTopics: topicProgresses.length,
  };
}

/**
 * Get Grundfahraufgaben checklist for a student
 */
async function getGrundfahraufgabenChecklist(
  studentId: string,
  classId: string,
  includeNotes: boolean = true
) {
  const progress = await getStudentAdkProgress(studentId, classId, includeNotes);

  // Collect all topics marked as Grundfahraufgabe from all stages
  const gfaTopics: AdkTopicProgress[] = [];
  for (const stage of progress.stages) {
    for (const topic of stage.topics) {
      if (topic.isGrundfahraufgabe) {
        gfaTopics.push(topic);
      }
    }
  }

  return {
    topics: gfaTopics,
    completedCount: gfaTopics.filter(t => t.timesPracticed > 0).length,
    totalCount: gfaTopics.length,
    allPassed: gfaTopics.every(t => t.bestRating !== null && t.bestRating >= 3),
  };
}

/**
 * Get ADK settings from CompanySettings
 */
async function getAdkSettings() {
  const settings = await prisma.companySettings.findFirst({
    select: {
      adk_enabled: true,
      adk_student_notes_visible: true,
      adk_prompt_after_completion: true,
    },
  });

  return {
    adkEnabled: settings?.adk_enabled ?? true,
    studentNotesVisible: settings?.adk_student_notes_visible ?? false,
    promptAfterCompletion: settings?.adk_prompt_after_completion ?? true,
  };
}

// =============================================================================
// PDF Generation
// =============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ADK_TEMPLATE_PATH = path.join(
  __dirname,
  "../../../templates/documents/ausbildungsdiagrammkarte.html"
);

/** Lazy-initialized S3Client instance */
let _s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!_s3Client) {
    _s3Client = new S3Client({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
      },
    });
  }
  return _s3Client;
}

async function fetchS3ImageAsBase64(
  fileRecord: { bucket: string; file_name: string; type: string } | null | undefined
): Promise<{ dataUri: string; isSvg: boolean; svgContent: string }> {
  if (!fileRecord) {
    return { dataUri: "", isSvg: false, svgContent: "" };
  }
  try {
    const s3 = getS3Client();
    const command = new GetObjectCommand({ Bucket: fileRecord.bucket, Key: fileRecord.file_name });
    const response = await s3.send(command);
    if (!response.Body) {
      return { dataUri: "", isSvg: false, svgContent: "" };
    }

    const chunks: Uint8Array[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);

    const contentType = fileRecord.type || response.ContentType || "image/png";
    const isSvg = contentType.includes("svg");
    const base64 = buffer.toString("base64");

    return {
      dataUri: `data:${contentType};base64,${base64}`,
      isSvg,
      svgContent: isSvg ? buffer.toString("utf-8") : "",
    };
  } catch {
    return { dataUri: "", isSvg: false, svgContent: "" };
  }
}

function formatStars(rating: number | null): { filled: string; empty: string } {
  if (rating === null) {
    return { filled: "", empty: "" };
  }
  const r = Math.round(rating);
  return { filled: "★".repeat(r), empty: "★".repeat(5 - r) };
}

function formatGermanDate(date: Date): string {
  return format(date, "dd.MM.yyyy", { locale: de });
}

function formatGermanTime(date: Date): string {
  return format(date, "HH:mm", { locale: de });
}

const STAGE_NAME_DE: Record<AdkStage, string> = {
  BASIC: "Grundstufe",
  INTERMEDIATE: "Aufbaustufe",
  ADVANCED: "Leistungsstufe",
  SPECIAL_DRIVES: "Sonderfahrten",
  EXAM_PREPARATION: "Reife-/Teststufe",
  BASIC_DRIVING_TASKS: "Grundfahraufgaben",
};

/**
 * Generate the ADK PDF for a student
 */
async function generateAdkPdf(
  studentId: string,
  classId: string,
  branchId: string,
  includeNotes = true,
  language?: string
): Promise<{ buffer: Buffer; filename: string }> {
  const messages = createServiceMessages(language);

  // Fetch student
  const student = await prisma.student.findFirst({
    where: { id: studentId, branch_id: branchId, deleted_at: null },
    include: {
      classes: { where: { id: classId }, select: { id: true, name: true } },
      driving_instructors: { select: { first_name: true, last_name: true }, take: 1 },
    },
  });

  if (!student) {
    throw new NotFoundError(messages.database.recordNotFound());
  }

  const licenseClass = student.classes[0];
  if (!licenseClass) {
    throw new BadRequestError(messages.server.badRequest());
  }

  // Fetch branch
  const branch = await prisma.branch.findFirst({ where: { id: branchId, deleted_at: null } });
  if (!branch) {
    throw new NotFoundError(messages.database.recordNotFound());
  }

  // Fetch logo from S3
  const companySettings = await getCompanySettings();
  const logoResult = await fetchS3ImageAsBase64(companySettings?.logo_file as any);

  // Get ADK progress (notes flag controls privacy)
  const progress = await getStudentAdkProgress(studentId, classId, includeNotes);
  const gfaChecklist = await getGrundfahraufgabenChecklist(studentId, classId, includeNotes);

  // Build template data
  const now = new Date();

  const stagesData = progress.stages.map(stage => {
    const avgStars = formatStars(stage.averageRating);
    return {
      stage_name: STAGE_NAME_DE[stage.stage] || stage.stage,
      total_topics: stage.totalTopics,
      completed_topics: stage.completedTopics,
      average_rating_display: stage.averageRating !== null ? stage.averageRating.toFixed(1) : null,
      avg_stars: avgStars.filled,
      avg_empty_stars: avgStars.empty,
      topics: stage.topics.map(t => {
        const avgS = formatStars(t.averageRating);
        const bestS = formatStars(t.bestRating);
        return {
          topic_number: t.topicNumber,
          name_de: t.nameDe,
          is_grundfahraufgabe: t.isGrundfahraufgabe,
          times_practiced: t.timesPracticed || null,
          average_rating_display: t.averageRating !== null ? t.averageRating.toFixed(1) : null,
          avg_stars: avgS.filled,
          avg_empty_stars: avgS.empty,
          best_rating: t.bestRating,
          best_stars: bestS.filled,
          best_empty_stars: bestS.empty,
          latest_note: includeNotes ? t.latestNote : null,
          is_passed: t.bestRating !== null && t.bestRating >= 3,
        };
      }),
    };
  });

  const gfaTopicsData = gfaChecklist.topics.map(t => {
    const bestS = formatStars(t.bestRating);
    return {
      topic_number: t.topicNumber,
      name_de: t.nameDe,
      times_practiced: t.timesPracticed || null,
      best_rating: t.bestRating,
      best_stars: bestS.filled,
      best_empty_stars: bestS.empty,
      latest_note: includeNotes ? t.latestNote : null,
      is_passed: t.bestRating !== null && t.bestRating >= 3,
    };
  });

  const templateData = {
    student: {
      first_name: student.first_name,
      last_name: student.last_name,
      birthday: student.birthday ? formatGermanDate(new Date(student.birthday)) : null,
      registration_date: student.registration_date
        ? formatGermanDate(student.registration_date)
        : student.registered_at
          ? formatGermanDate(student.registered_at)
          : null,
      license_class: licenseClass.name,
      instructor_name: student.driving_instructors[0]
        ? `${student.driving_instructors[0].first_name} ${student.driving_instructors[0].last_name}`
        : branch.name,
    },
    branch: {
      name: branch.name,
      address: branch.address || null,
      postcode: branch.postcode || null,
      city: branch.city || null,
      phone: branch.phone || null,
      logo_url: logoResult.dataUri || null,
      logo_is_svg: logoResult.isSvg,
      logo_svg_content: logoResult.svgContent || null,
    },
    overall: {
      topics_practiced: progress.totalTopicsPracticed,
      total_topics: progress.totalTopics,
      average_rating: progress.overallAverageRating,
      average_rating_display:
        progress.overallAverageRating !== null ? progress.overallAverageRating.toFixed(1) : null,
      gfa_completed: gfaChecklist.completedCount,
      gfa_total: gfaChecklist.totalCount,
      gfa_all_passed: gfaChecklist.allPassed,
    },
    stages: stagesData,
    gfa_topics: gfaTopicsData,
    show_notes: includeNotes,
    document: {
      generated_date: formatGermanDate(now),
      generated_time: formatGermanTime(now),
      id: uuidv4().slice(0, 8).toUpperCase(),
    },
  };

  // Compile and render template
  const templateHtml = fs.readFileSync(ADK_TEMPLATE_PATH, "utf-8");
  const template = Handlebars.compile(templateHtml);
  const renderedHtml = template(templateData);

  // Generate PDF with Puppeteer
  const browser = await getPuppeteerBrowser();
  const page = await browser.newPage();

  try {
    await page.setContent(renderedHtml, { waitUntil: "networkidle0" });

    const pdfUint8Array = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });

    const dateStr = format(now, "yyyy-MM-dd");
    const filename = `ADK_${student.last_name}_${student.first_name}_${licenseClass.name}_${dateStr}.pdf`;

    return { buffer: Buffer.from(pdfUint8Array), filename };
  } finally {
    await page.close();
  }
}

// =============================================================================
// Exports
// =============================================================================

export {
  getAdkCurriculum,
  getAdkTopic,
  createCustomTopic,
  updateCustomTopic,
  deleteCustomTopic,
  createAdkTopicRatings,
  getAdkRatingsForAppointment,
  updateAdkTopicRating,
  deleteAdkTopicRating,
  getStudentAdkProgress,
  getGrundfahraufgabenChecklist,
  getAdkSettings,
  generateAdkPdf,
};
