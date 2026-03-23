/**
 * Regulatory Validation Service
 *
 * Enforces German driving school regulations (FahrschAusbO, FeV) in business logic.
 * All functions are designed to be called from existing services before
 * creating/signing/completing lessons.
 *
 * Regulations enforced:
 * - FahrschAusbO §3.1: Max 2 Doppelstunden (90 min) per day per student
 * - FahrschAusbO §4: Theory lesson duration = 90 minutes (Doppelstunde)
 * - FahrschAusbO §4: Grundstoff completion tracking (12 topics for Ersterwerb, 6 for Erweiterung)
 * - Attendance signing window (configurable, default 14 days)
 * - Exam eligibility: All mandatory hours completed before exam registration
 */

import prisma from "@/prismaClient.js";
import { Prisma } from "@prisma/client";
import { BadRequestError } from "@/middleware/appError.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import {
  MAX_THEORY_LESSONS_PER_DAY,
  LESSON_DURATION,
  THEORY_HOUR_SPLITS,
  SPECIAL_DRIVE_REQUIREMENTS,
  GRUNDSTOFF_TOPICS,
  B197_REQUIREMENTS,
  D_CLASS_THEORY_BY_PREREQUISITE,
  D_CLASS_DRIVES_BY_PREREQUISITE,
} from "@/utils/regulatory-helpers.js";

// =============================================================================
// Constants
// =============================================================================

/** Maximum days after a lesson before signing is no longer allowed */
const SIGN_WINDOW_DAYS = 14;

// =============================================================================
// Theory Lesson Validation
// =============================================================================

/**
 * Validates that a theory lesson is exactly 90 minutes (Doppelstunde).
 * Per FahrschAusbO §4: Theory lessons must be conducted as Doppelstunden.
 *
 * @param start - Lesson start time
 * @param end - Lesson end time
 * @param language - Language for error messages
 * @throws BadRequestError if duration is not 90 minutes
 */
export function validateTheoryLessonDuration(
  start: Date | string,
  end: Date | string,
  language: string = "en"
): void {
  const startDate = new Date(start);
  const endDate = new Date(end);
  const durationMinutes = (endDate.getTime() - startDate.getTime()) / (1000 * 60);

  if (Math.abs(durationMinutes - LESSON_DURATION.THEORY_DOPPELSTUNDE) > 1) {
    const sm = createServiceMessages(language);
    throw new BadRequestError(
      sm.custom("regulatory.theory_lesson_must_be_90_minutes", {
        duration: Math.round(durationMinutes),
      })
    );
  }
}

/**
 * Validates that a student does not exceed max theory lessons per day.
 * Per FahrschAusbO §3.1: Max 2 Doppelstunden per day per student.
 *
 * @param studentIds - Student IDs to check
 * @param lessonDate - Date of the lesson being created/updated
 * @param excludeLessonId - Lesson ID to exclude (for updates)
 * @param language - Language for error messages
 * @param tx - Optional transaction client
 * @throws BadRequestError if any student would exceed the daily limit
 */
export async function validateMaxTheoryLessonsPerDay(
  studentIds: string[],
  lessonDate: Date | string,
  excludeLessonId?: string,
  language: string = "en",
  tx?: Prisma.TransactionClient
): Promise<void> {
  if (!studentIds || studentIds.length === 0) {
    return;
  }

  const db = tx ?? prisma;
  const date = new Date(lessonDate);
  const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  for (const studentId of studentIds) {
    const existingCount = await db.lesson.count({
      where: {
        deleted_at: null,
        start: { gte: dayStart, lt: dayEnd },
        status: { notIn: ["CANCELLED"] },
        ...(excludeLessonId ? { id: { not: excludeLessonId } } : {}),
        students: { some: { id: studentId } },
      },
    });

    if (existingCount >= MAX_THEORY_LESSONS_PER_DAY) {
      // Get student name for error message
      const student = await db.student.findUnique({
        where: { id: studentId },
        select: { first_name: true, last_name: true },
      });
      const studentName = student ? `${student.first_name} ${student.last_name}` : studentId;

      const sm = createServiceMessages(language);
      throw new BadRequestError(
        sm.custom("regulatory.max_theory_lessons_per_day_exceeded", {
          studentName,
          max: MAX_THEORY_LESSONS_PER_DAY,
        })
      );
    }
  }
}

// =============================================================================
// Attendance Signing Validation
// =============================================================================

/**
 * Validates that attendance is being signed within the allowed time window.
 * Standard practice: Lessons must be signed within N days of the lesson date.
 *
 * @param lessonEnd - When the lesson ended
 * @param language - Language for error messages
 * @throws BadRequestError if signing window has expired
 */
export function validateSigningWindow(lessonEnd: Date | string, language: string = "en"): void {
  const end = new Date(lessonEnd);
  const now = new Date();
  const daysSince = (now.getTime() - end.getTime()) / (1000 * 60 * 60 * 24);

  if (daysSince > SIGN_WINDOW_DAYS) {
    const sm = createServiceMessages(language);
    throw new BadRequestError(
      sm.custom("regulatory.signing_window_expired", {
        days: SIGN_WINDOW_DAYS,
      })
    );
  }
}

// =============================================================================
// Grundstoff Completion Tracking
// =============================================================================

/**
 * Gets the Grundstoff completion status for a student and class.
 * Tracks which of the 12 standard Grundstoff topics the student has completed.
 *
 * @param studentId - Student ID
 * @param classId - Class ID
 * @param tx - Optional transaction client
 * @returns Object with completion details
 */
export async function getGrundstoffCompletionStatus(
  studentId: string,
  classId: string,
  tx?: Prisma.TransactionClient
): Promise<{
  completedTopics: number[];
  completedCount: number;
  requiredCount: number;
  isComplete: boolean;
  missingTopics: Array<{ topicNumber: number; name: string }>;
}> {
  const db = tx ?? prisma;

  // Get the class name to determine required Grundstoff hours
  const classRecord = await db.class.findUnique({
    where: { id: classId },
    select: { name: true },
  });

  if (!classRecord) {
    return {
      completedTopics: [],
      completedCount: 0,
      requiredCount: 12,
      isComplete: false,
      missingTopics: GRUNDSTOFF_TOPICS.map(t => ({ topicNumber: t.topicNumber, name: t.name })),
    };
  }

  const theorySplit = THEORY_HOUR_SPLITS[classRecord.name];
  const requiredGrundstoff = theorySplit?.grundstoff ?? 12;

  // If this class has 0 Grundstoff requirement (e.g., BE, CE), it's always complete
  if (requiredGrundstoff === 0) {
    return {
      completedTopics: [],
      completedCount: 0,
      requiredCount: 0,
      isComplete: true,
      missingTopics: [],
    };
  }

  // Get completed Grundstoff chapters for this student and class
  const completions = await db.chapterCompletion.findMany({
    where: {
      student_id: studentId,
      class_id: classId,
      chapter: {
        type: "GRUNDSTOFF",
        deleted_at: null,
      },
    },
    include: {
      chapter: {
        select: { topic_number: true, name: true },
      },
    },
  });

  const completedTopics = completions
    .map(c => c.chapter.topic_number)
    .filter((n): n is number => n !== null);

  const completedTopicSet = new Set(completedTopics);

  // Determine how many unique topics are needed
  // For Erweiterung (6 Grundstoff), any 6 of 12 is sufficient
  // For Ersterwerb (12 Grundstoff), all 12 are needed
  const requiredCount = requiredGrundstoff === 6 ? 6 : 12;

  const missingTopics = GRUNDSTOFF_TOPICS.filter(t => !completedTopicSet.has(t.topicNumber)).map(
    t => ({ topicNumber: t.topicNumber, name: t.name })
  );

  return {
    completedTopics,
    completedCount: completedTopicSet.size,
    requiredCount,
    isComplete: completedTopicSet.size >= requiredCount,
    missingTopics,
  };
}

// =============================================================================
// Exam Eligibility
// =============================================================================

/**
 * Checks if a student is eligible for the theory exam.
 * Per FeV §10: All mandatory theory hours must be completed.
 *
 * @param studentId - Student ID
 * @param classId - Class ID
 * @param language - Language for error messages
 * @param tx - Optional transaction client
 * @returns Object with eligibility details
 */
export async function checkTheoryExamEligibility(
  studentId: string,
  classId: string,
  language: string = "en",
  tx?: Prisma.TransactionClient
): Promise<{
  eligible: boolean;
  reasons: string[];
  grundstoffComplete: boolean;
  zusatzstoffComplete: boolean;
  grundstoffProgress: { completed: number; required: number };
  zusatzstoffProgress: { completed: number; required: number };
}> {
  const db = tx ?? prisma;
  const sm = createServiceMessages(language);

  const reasons: string[] = [];

  // Get class name
  const classRecord = await db.class.findUnique({
    where: { id: classId },
    select: { name: true },
  });

  if (!classRecord) {
    return {
      eligible: false,
      reasons: [sm.license.classNotFound()],
      grundstoffComplete: false,
      zusatzstoffComplete: false,
      grundstoffProgress: { completed: 0, required: 0 },
      zusatzstoffProgress: { completed: 0, required: 0 },
    };
  }

  const theorySplit = THEORY_HOUR_SPLITS[classRecord.name];
  if (!theorySplit) {
    return {
      eligible: false,
      reasons: [sm.license.classNotFound()],
      grundstoffComplete: false,
      zusatzstoffComplete: false,
      grundstoffProgress: { completed: 0, required: 0 },
      zusatzstoffProgress: { completed: 0, required: 0 },
    };
  }

  // Check Grundstoff completion
  const grundstoffStatus = await getGrundstoffCompletionStatus(studentId, classId, db);
  const grundstoffComplete = grundstoffStatus.isComplete;

  if (!grundstoffComplete && theorySplit.grundstoff > 0) {
    reasons.push(
      sm.custom("regulatory.grundstoff_incomplete", {
        completed: grundstoffStatus.completedCount,
        required: grundstoffStatus.requiredCount,
      })
    );
  }

  // Check Zusatzstoff completion via TrainingProgress
  const theoryProgress = await db.trainingProgress.findFirst({
    where: {
      student_id: studentId,
      class_id: classId,
      type: "THEORY",
      deleted_at: null,
      archived_at: null,
    },
    select: { completed_hours: true, mandatory_hours: true },
  });

  const zusatzstoffCompleted =
    (theoryProgress?.completed_hours ?? 0) - grundstoffStatus.completedCount;
  const zusatzstoffRequired = theorySplit.zusatzstoff;
  const zusatzstoffComplete =
    zusatzstoffCompleted >= zusatzstoffRequired || zusatzstoffRequired === 0;

  if (!zusatzstoffComplete) {
    reasons.push(
      sm.custom("regulatory.zusatzstoff_incomplete", {
        completed: Math.max(0, zusatzstoffCompleted),
        required: zusatzstoffRequired,
      })
    );
  }

  return {
    eligible: grundstoffComplete && zusatzstoffComplete,
    reasons,
    grundstoffComplete,
    zusatzstoffComplete,
    grundstoffProgress: {
      completed: grundstoffStatus.completedCount,
      required: grundstoffStatus.requiredCount,
    },
    zusatzstoffProgress: {
      completed: Math.max(0, zusatzstoffCompleted),
      required: zusatzstoffRequired,
    },
  };
}

/**
 * Checks if a student is eligible for the practical exam.
 * Per FeV §10: All mandatory training hours (theory + practical + special drives)
 * must be completed before the practical exam.
 *
 * @param studentId - Student ID
 * @param classId - Class ID
 * @param language - Language for error messages
 * @param tx - Optional transaction client
 * @returns Object with eligibility details
 */
export async function checkPracticalExamEligibility(
  studentId: string,
  classId: string,
  language: string = "en",
  tx?: Prisma.TransactionClient
): Promise<{
  eligible: boolean;
  reasons: string[];
  theoryComplete: boolean;
  practicalComplete: boolean;
  specialDrivesComplete: boolean;
  progress: Record<string, { completed: number; required: number }>;
}> {
  const db = tx ?? prisma;
  const sm = createServiceMessages(language);

  const reasons: string[] = [];

  // Get class name
  const classRecord = await db.class.findUnique({
    where: { id: classId },
    select: { name: true },
  });

  if (!classRecord) {
    return {
      eligible: false,
      reasons: [sm.license.classNotFound()],
      theoryComplete: false,
      practicalComplete: false,
      specialDrivesComplete: false,
      progress: {},
    };
  }

  // Check theory exam eligibility first
  const theoryEligibility = await checkTheoryExamEligibility(studentId, classId, language, db);
  const theoryComplete = theoryEligibility.eligible;
  if (!theoryComplete) {
    reasons.push(...theoryEligibility.reasons);
  }

  // Get all training progress for this student and class
  const progressRecords = await db.trainingProgress.findMany({
    where: {
      student_id: studentId,
      class_id: classId,
      deleted_at: null,
      archived_at: null,
    },
    select: { type: true, completed_hours: true, mandatory_hours: true },
  });

  const progressMap: Record<string, { completed: number; required: number }> = {};
  for (const p of progressRecords) {
    progressMap[p.type] = { completed: p.completed_hours, required: p.mandatory_hours };
  }

  // Check practical hours
  const practicalProgress = progressMap["PRACTICAL"] ?? { completed: 0, required: 0 };
  const practicalComplete = practicalProgress.completed >= practicalProgress.required;
  if (!practicalComplete && practicalProgress.required > 0) {
    reasons.push(
      sm.custom("regulatory.practical_hours_incomplete", {
        completed: practicalProgress.completed,
        required: practicalProgress.required,
      })
    );
  }

  // Check special drives
  const specialDrives = SPECIAL_DRIVE_REQUIREMENTS[classRecord.name];
  let specialDrivesComplete = true;

  if (specialDrives) {
    const driveChecks = [
      { type: "SPECIAL_RURAL", required: specialDrives.rural, label: "rural" },
      { type: "SPECIAL_HIGHWAY", required: specialDrives.highway, label: "highway" },
      { type: "SPECIAL_NIGHT", required: specialDrives.night, label: "night" },
    ];

    for (const check of driveChecks) {
      const progress = progressMap[check.type] ?? { completed: 0, required: check.required };
      progressMap[check.type] = progress;

      if (progress.completed < check.required) {
        specialDrivesComplete = false;
        reasons.push(
          sm.custom("regulatory.special_drive_incomplete", {
            type: check.label,
            completed: progress.completed,
            required: check.required,
          })
        );
      }
    }
  }

  return {
    eligible: theoryComplete && practicalComplete && specialDrivesComplete,
    reasons,
    theoryComplete,
    practicalComplete,
    specialDrivesComplete,
    progress: progressMap,
  };
}

// =============================================================================
// Practical Lesson Gating
// =============================================================================

/**
 * Validates that a student has met the minimum Grundstoff requirement
 * before starting practical lessons.
 * Per FahrschAusbO: Students need minimum theory before practical training.
 *
 * @param studentId - Student ID
 * @param classId - Class ID
 * @param language - Language for error messages
 * @param tx - Optional transaction client
 * @throws BadRequestError if Grundstoff requirement not met
 */
export async function validateGrundstoffForPractical(
  studentId: string,
  classId: string,
  language: string = "en",
  tx?: Prisma.TransactionClient
): Promise<void> {
  const grundstoff = await getGrundstoffCompletionStatus(studentId, classId, tx);

  // Require at least half the Grundstoff topics before practical can begin
  const minimumForPractical = Math.ceil(grundstoff.requiredCount / 2);

  if (grundstoff.completedCount < minimumForPractical && grundstoff.requiredCount > 0) {
    const sm = createServiceMessages(language);
    throw new BadRequestError(
      sm.custom("regulatory.insufficient_grundstoff_for_practical", {
        completed: grundstoff.completedCount,
        required: minimumForPractical,
        total: grundstoff.requiredCount,
      })
    );
  }
}

// =============================================================================
// B197 Schaltkompetenz Validation
// =============================================================================

/**
 * Checks B197 Schaltkompetenz (manual transmission competency) status.
 * Per Anlage 7 Nr. 13 FeV:
 * - 10 × 45-min Schaltstunden must be completed
 * - 1 × Schaltkompetenzprüfung (competency test) with instructor
 * - Competency test can only be taken AFTER all Schaltstunden are completed
 *
 * @param studentId - Student ID
 * @param classId - Class ID (must be a B197 class)
 * @param language - Language for error messages
 * @param tx - Optional transaction client
 * @returns B197 progress status
 */
export async function checkB197SchaltkompetenzStatus(
  studentId: string,
  classId: string,
  language: string = "en",
  tx?: Prisma.TransactionClient
): Promise<{
  manualTransmissionComplete: boolean;
  competencyTestComplete: boolean;
  schaltkompetenzComplete: boolean;
  manualTransmissionProgress: { completed: number; required: number };
  competencyTestProgress: { completed: number; required: number };
  canTakeCompetencyTest: boolean;
  reasons: string[];
}> {
  const db = tx ?? prisma;
  const sm = createServiceMessages(language);
  const reasons: string[] = [];

  // Get training progress for MANUAL_TRANSMISSION and MANUAL_COMPETENCY
  const progressRecords = await db.trainingProgress.findMany({
    where: {
      student_id: studentId,
      class_id: classId,
      type: { in: ["MANUAL_TRANSMISSION", "MANUAL_COMPETENCY"] },
      deleted_at: null,
      archived_at: null,
    },
    select: { type: true, completed_hours: true, mandatory_hours: true },
  });

  const progressMap: Record<string, { completed: number; required: number }> = {};
  for (const p of progressRecords) {
    progressMap[p.type] = { completed: p.completed_hours, required: p.mandatory_hours };
  }

  const mtProgress = progressMap["MANUAL_TRANSMISSION"] ?? {
    completed: 0,
    required: B197_REQUIREMENTS.MANUAL_TRANSMISSION_HOURS,
  };
  const mcProgress = progressMap["MANUAL_COMPETENCY"] ?? {
    completed: 0,
    required: B197_REQUIREMENTS.MANUAL_COMPETENCY_TESTS,
  };

  const manualTransmissionComplete = mtProgress.completed >= mtProgress.required;
  const competencyTestComplete = mcProgress.completed >= mcProgress.required;
  const canTakeCompetencyTest = manualTransmissionComplete;

  if (!manualTransmissionComplete) {
    reasons.push(
      sm.custom("regulatory.b197_manual_transmission_incomplete", {
        completed: mtProgress.completed,
        required: mtProgress.required,
      })
    );
  }

  if (!competencyTestComplete) {
    if (!canTakeCompetencyTest) {
      reasons.push(sm.custom("regulatory.b197_competency_test_blocked"));
    } else {
      reasons.push(sm.custom("regulatory.b197_competency_test_pending"));
    }
  }

  return {
    manualTransmissionComplete,
    competencyTestComplete,
    schaltkompetenzComplete: manualTransmissionComplete && competencyTestComplete,
    manualTransmissionProgress: mtProgress,
    competencyTestProgress: mcProgress,
    canTakeCompetencyTest,
    reasons,
  };
}

/**
 * Validates that the B197 competency test can be scheduled.
 * The test can only be taken after all 10 Schaltstunden are completed.
 *
 * @param studentId - Student ID
 * @param classId - Class ID
 * @param language - Language for error messages
 * @param tx - Optional transaction client
 * @throws BadRequestError if manual transmission hours are not complete
 */
export async function validateB197CompetencyTestPrerequisite(
  studentId: string,
  classId: string,
  language: string = "en",
  tx?: Prisma.TransactionClient
): Promise<void> {
  const status = await checkB197SchaltkompetenzStatus(studentId, classId, language, tx);

  if (!status.canTakeCompetencyTest) {
    const sm = createServiceMessages(language);
    throw new BadRequestError(
      sm.custom("regulatory.b197_competency_test_blocked", {
        completed: status.manualTransmissionProgress.completed,
        required: status.manualTransmissionProgress.required,
      })
    );
  }
}

// =============================================================================
// D-Class Dynamic Hour Calculation
// =============================================================================

/**
 * Calculates the actual training requirements for D/D1 classes based on
 * the student's prerequisite class.
 * Per FahrschAusbO Anlage 2.1: D-class requirements vary by prerequisite.
 *
 * @param className - The D-class name ("D" or "D1")
 * @param studentId - Student ID to check existing licenses
 * @param language - Language for error messages
 * @param tx - Optional transaction client
 * @returns Adjusted requirements or defaults if no prerequisite found
 */
export async function getDClassRequirements(
  className: string,
  studentId: string,
  _language?: string,
  tx?: Prisma.TransactionClient
): Promise<{
  prerequisiteClass: string | null;
  theory: { grundstoff: number; zusatzstoff: number };
  specialDrives: { rural: number; highway: number; night: number };
}> {
  const db = tx ?? prisma;

  const theoryTable = D_CLASS_THEORY_BY_PREREQUISITE[className];
  const drivesTable = D_CLASS_DRIVES_BY_PREREQUISITE[className];

  // Default to "from B" requirements if tables don't exist for this class
  if (!theoryTable || !drivesTable) {
    return {
      prerequisiteClass: null,
      theory: THEORY_HOUR_SPLITS[className] ?? { grundstoff: 6, zusatzstoff: 18 },
      specialDrives: SPECIAL_DRIVE_REQUIREMENTS[className] ?? { rural: 8, highway: 4, night: 4 },
    };
  }

  // Check which prerequisite the student holds (C > C1 > B priority)
  // C holders get the biggest reduction, so check C first
  const existingLicenses = await db.studentExistingLicense.findMany({
    where: {
      student_id: studentId,
      deleted_at: null,
      status: "VERIFIED",
    },
    include: {
      class: { select: { name: true } },
    },
  });

  const heldClasses = new Set(existingLicenses.map(l => l.class.name));

  // Priority: C > C1 > B (C gives the most reduction)
  let prerequisiteClass: string | null = null;
  for (const prereq of ["C", "C1", "B"]) {
    if (heldClasses.has(prereq)) {
      prerequisiteClass = prereq;
      break;
    }
  }

  // If no prerequisite found, default to B requirements (most conservative)
  const effectivePrereq = prerequisiteClass ?? "B";

  return {
    prerequisiteClass,
    theory: theoryTable[effectivePrereq] ?? theoryTable["B"],
    specialDrives: drivesTable[effectivePrereq] ?? drivesTable["B"],
  };
}

// =============================================================================
// Training Completion Check
// =============================================================================

/**
 * Checks if all training requirements for a student/class are complete.
 * Used for triggering Ausbildungsbescheinigung auto-generation.
 *
 * @param studentId - Student ID
 * @param classId - Class ID
 * @param tx - Optional transaction client
 * @returns Whether all requirements are met and completion details
 */
export async function checkTrainingCompletion(
  studentId: string,
  classId: string,
  tx?: Prisma.TransactionClient
): Promise<{
  allComplete: boolean;
  theoryComplete: boolean;
  practicalComplete: boolean;
  specialDrivesComplete: boolean;
  b197Complete: boolean | null;
  className: string | null;
}> {
  const db = tx ?? prisma;

  const classRecord = await db.class.findUnique({
    where: { id: classId },
    select: { name: true },
  });

  if (!classRecord) {
    return {
      allComplete: false,
      theoryComplete: false,
      practicalComplete: false,
      specialDrivesComplete: false,
      b197Complete: null,
      className: null,
    };
  }

  // Check practical exam eligibility (includes theory + practical + special drives)
  const practicalElig = await checkPracticalExamEligibility(studentId, classId, "en", db);

  // B197-specific check
  let b197Complete: boolean | null = null;
  if (classRecord.name === "B197") {
    const b197Status = await checkB197SchaltkompetenzStatus(studentId, classId, "en", db);
    b197Complete = b197Status.schaltkompetenzComplete;
  }

  const allComplete = practicalElig.eligible && (b197Complete === null || b197Complete === true);

  return {
    allComplete,
    theoryComplete: practicalElig.theoryComplete,
    practicalComplete: practicalElig.practicalComplete,
    specialDrivesComplete: practicalElig.specialDrivesComplete,
    b197Complete,
    className: classRecord.name,
  };
}

// =============================================================================
// ADK Grundfahraufgaben Readiness (Soft Recommendation — non-blocking)
// =============================================================================

/**
 * Checks whether a student has achieved a passing rating (≥ 3 stars) on all
 * Grundfahraufgaben topics for the specified class.
 *
 * This is a **soft recommendation** per FahrschAusbO §5 ADK requirements.
 * It is intentionally non-blocking — callers should treat the result as a
 * readiness indicator, NOT a hard gate.
 *
 * @param studentId - The student's UUID
 * @param classId   - The driving class UUID
 * @param tx        - Optional Prisma transaction client
 * @returns Object with readiness flag and topic counts
 */
export async function checkGrundfahraufgabenReadiness(
  studentId: string,
  classId: string,
  tx?: Prisma.TransactionClient
): Promise<{
  ready: boolean;
  passedCount: number;
  totalCount: number;
}> {
  const db = tx ?? prisma;

  // Resolve class name from classId — applicable_classes stores names, not UUIDs
  const classRecord = await db.class.findUnique({
    where: { id: classId },
    select: { name: true },
  });

  const className = classRecord?.name;

  // Fetch all Grundfahraufgabe topics applicable to this class (or all classes)
  const allGfaTopics = await db.adkCurriculumTopic.findMany({
    where: {
      is_grundfahraufgabe: true,
      deleted_at: null,
      OR: [
        { applicable_classes: { isEmpty: true } },
        ...(className ? [{ applicable_classes: { has: className } }] : []),
      ],
    },
    select: { id: true },
  });

  const totalCount = allGfaTopics.length;

  if (totalCount === 0) {
    // No GFA topics defined — treat as ready (nothing to fail)
    return { ready: true, passedCount: 0, totalCount: 0 };
  }

  const topicIds = allGfaTopics.map(t => t.id);

  // For each GFA topic, get the student's best rating across all appointments
  // "passed" means at least one rating >= 3 exists for this student/class/topic
  const passedRatings = await db.adkTopicRating.findMany({
    where: {
      topic_id: { in: topicIds },
      student_id: studentId,
      class_id: classId,
      rating: { gte: 3 },
    },
    select: { topic_id: true },
    distinct: ["topic_id"],
  });

  const passedCount = passedRatings.length;
  const ready = passedCount >= totalCount;

  return { ready, passedCount, totalCount };
}

// =============================================================================
// Export Constants for Testing
// =============================================================================

export { SIGN_WINDOW_DAYS };
