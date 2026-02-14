/**
 * Student Progress Service
 *
 * Provides aggregated progress data for students including:
 * - Overall progress percentage
 * - Driving hours completed
 * - Skills breakdown by training type
 * - Milestones derived from lesson history
 * - Focus areas (training types needing attention)
 */

import prisma from "@/prismaClient.js";
import { TrainingHoursType } from "@prisma/client";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { BadRequestError } from "@/middleware/appError.js";

// =============================================================================
// Types
// =============================================================================

export type SkillStatus = "mastered" | "in_progress" | "needs_practice" | "not_started";

export interface SkillProgress {
  id: string;
  type: TrainingHoursType;
  name: string;
  progress: number;
  status: SkillStatus;
  completedHours: number;
  requiredHours: number;
}

export type MilestoneType =
  | "first_lesson"
  | "first_highway"
  | "first_night"
  | "first_rural"
  | "theory_complete"
  | "hours_milestone";

export type MilestoneIconType = "car" | "highway" | "moon" | "tree" | "book" | "trophy";

export interface Milestone {
  id: string;
  type: MilestoneType;
  titleKey: string;
  messageKey: string;
  completedAt: string;
  iconType: MilestoneIconType;
}

export interface FocusArea {
  id: string;
  type: TrainingHoursType;
  name: string;
  progress: number;
  remainingHours: number;
}

export interface StudentProgressData {
  studentId: string;
  studentName: string;
  // Overall stats
  overallProgress: number;
  drivingHours: number;
  lessonsCompleted: number;
  skillsMastered: number;
  examReadiness: number;
  // Detailed data
  skills: SkillProgress[];
  milestones: Milestone[];
  focusAreas: FocusArea[];
}

// =============================================================================
// Constants
// =============================================================================

/** Threshold for "mastered" status (90%+) */
const MASTERED_THRESHOLD = 90;

/** Threshold for "in progress" status (50%+) */
const IN_PROGRESS_THRESHOLD = 50;

/** Threshold for focus areas (needs practice) */
const FOCUS_AREA_THRESHOLD = 50;

/** Training types that count as driving skills */
const SKILL_TRAINING_TYPES: TrainingHoursType[] = [
  "PRACTICAL",
  "SPECIAL_HIGHWAY",
  "SPECIAL_RURAL",
  "SPECIAL_NIGHT",
];

/** Map training types to skill name translation keys */
const SKILL_NAME_KEYS: Record<TrainingHoursType, string> = {
  THEORY: "student.progress.skillNames.theory",
  PRACTICAL: "student.progress.skillNames.basicDriving",
  SPECIAL_HIGHWAY: "student.progress.skillNames.highwayDriving",
  SPECIAL_RURAL: "student.progress.skillNames.overlandDriving",
  SPECIAL_NIGHT: "student.progress.skillNames.nightDriving",
  SIMULATOR: "student.progress.skillNames.simulator",
  BASIC_DRIVING_TASK: "student.progress.skillNames.basicDrivingTask",
  PRACTICE_TYPE1: "student.progress.skillNames.practiceType1",
  PRACTICE_TYPE2: "student.progress.skillNames.practiceType2",
  MANUAL_TRANSMISSION: "student.progress.skillNames.manualTransmission",
  MANUAL_COMPETENCY: "student.progress.skillNames.manualCompetency",
  TEST_DRIVE: "student.progress.skillNames.testDrive",
  OBSERVATION: "student.progress.skillNames.observation",
  PRACTICAL_EXERCISE: "student.progress.skillNames.practicalExercise",
  EXAM_DRIVE: "student.progress.skillNames.examDrive",
  OTHER: "student.progress.skillNames.other",
  MISSED_LESSON: "student.progress.skillNames.missedLesson",
};

/** Milestone hour thresholds */
const HOURS_MILESTONES = [5, 10, 20, 30];

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Determine skill status based on progress percentage
 */
function getSkillStatus(progress: number): SkillStatus {
  if (progress >= MASTERED_THRESHOLD) {
    return "mastered";
  }
  if (progress >= IN_PROGRESS_THRESHOLD) {
    return "in_progress";
  }
  if (progress > 0) {
    return "needs_practice";
  }
  return "not_started";
}

// =============================================================================
// Main Service Function
// =============================================================================

/**
 * Get comprehensive progress data for a student
 *
 * @param studentId - The student's ID
 * @param language - Language for localized error messages
 * @returns Aggregated progress data
 */
export async function getStudentProgressService(
  studentId: string,
  language: string = "en"
): Promise<StudentProgressData> {
  const sm = createServiceMessages(language);

  // Fetch student with all required data
  const student = await prisma.student.findUnique({
    where: { id: studentId, deleted_at: null },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      // Training progress by type
      trainings_progress: {
        where: { archived_at: null, deleted_at: null },
        select: {
          id: true,
          type: true,
          mandatory_hours: true,
          completed_hours: true,
          status: true,
          class_id: true,
        },
      },
      // Completed lessons for milestone detection
      appointments: {
        where: {
          deleted_at: null,
          status: { in: ["COMPLETED", "PASSED"] },
        },
        select: {
          id: true,
          type: true,
          start: true,
          completed_at: true,
          status: true,
        },
        orderBy: { start: "asc" },
      },
    },
  });

  if (!student) {
    throw new BadRequestError(sm.document.studentNotFound());
  }

  // Aggregate training progress by type (in case student has multiple classes)
  const progressByType = new Map<
    TrainingHoursType,
    { mandatory_hours: number; completed_hours: number }
  >();

  student.trainings_progress.forEach(tp => {
    const existing = progressByType.get(tp.type);
    if (existing) {
      progressByType.set(tp.type, {
        mandatory_hours: existing.mandatory_hours + tp.mandatory_hours,
        completed_hours: existing.completed_hours + tp.completed_hours,
      });
    } else {
      progressByType.set(tp.type, {
        mandatory_hours: tp.mandatory_hours,
        completed_hours: tp.completed_hours,
      });
    }
  });

  // Build skills array
  const skills: SkillProgress[] = [];
  let totalMandatoryHours = 0;
  let totalCompletedHours = 0;
  let masteredCount = 0;

  SKILL_TRAINING_TYPES.forEach(type => {
    const data = progressByType.get(type);
    const completedHours = data?.completed_hours ?? 0;
    const requiredHours = data?.mandatory_hours ?? 0;

    // Only include if there are required hours or completed hours
    if (requiredHours > 0 || completedHours > 0) {
      const progress = requiredHours > 0 ? Math.round((completedHours / requiredHours) * 100) : 0;
      const status = getSkillStatus(progress);

      skills.push({
        id: type,
        type,
        name: SKILL_NAME_KEYS[type],
        progress: Math.min(progress, 100),
        status,
        completedHours,
        requiredHours,
      });

      totalMandatoryHours += requiredHours;
      totalCompletedHours += completedHours;

      if (status === "mastered") {
        masteredCount++;
      }
    }
  });

  // Calculate total driving hours (all practical types)
  const drivingHours = Array.from(progressByType.entries())
    .filter(([type]) => type !== "THEORY")
    .reduce((sum, [, data]) => sum + data.completed_hours, 0);

  // Calculate overall progress
  const overallProgress =
    totalMandatoryHours > 0
      ? Math.min(Math.round((totalCompletedHours / totalMandatoryHours) * 100), 100)
      : 0;

  // Count completed lessons
  const lessonsCompleted = student.appointments.length;

  // Calculate exam readiness (includes theory if present)
  const allProgress = Array.from(progressByType.values());
  const examTotalRequired = allProgress.reduce((sum, p) => sum + p.mandatory_hours, 0);
  const examTotalCompleted = allProgress.reduce((sum, p) => sum + p.completed_hours, 0);
  const examReadiness =
    examTotalRequired > 0
      ? Math.min(Math.round((examTotalCompleted / examTotalRequired) * 100), 100)
      : 0;

  // Derive milestones from lesson history
  const milestones: Milestone[] = [];

  // First lesson milestone
  if (student.appointments.length > 0) {
    const firstLesson = student.appointments[0];
    milestones.push({
      id: "first_lesson",
      type: "first_lesson",
      titleKey: "student.progress.milestones.firstLesson",
      messageKey: "student.progress.milestoneMessages.firstLesson",
      completedAt: firstLesson.start.toISOString(),
      iconType: "car",
    });
  }

  // First highway lesson
  const highwayLessons = student.appointments.filter(a => a.type === "SPECIAL_HIGHWAY");
  if (highwayLessons.length > 0) {
    milestones.push({
      id: "first_highway",
      type: "first_highway",
      titleKey: "student.progress.milestones.highwayMastery",
      messageKey: "student.progress.milestoneMessages.highwayMastery",
      completedAt: highwayLessons[0].start.toISOString(),
      iconType: "highway",
    });
  }

  // First night lesson
  const nightLessons = student.appointments.filter(a => a.type === "SPECIAL_NIGHT");
  if (nightLessons.length > 0) {
    milestones.push({
      id: "first_night",
      type: "first_night",
      titleKey: "student.progress.milestones.nightDriving",
      messageKey: "student.progress.milestoneMessages.nightDriving",
      completedAt: nightLessons[0].start.toISOString(),
      iconType: "moon",
    });
  }

  // First rural/overland lesson
  const ruralLessons = student.appointments.filter(a => a.type === "SPECIAL_RURAL");
  if (ruralLessons.length > 0) {
    milestones.push({
      id: "first_rural",
      type: "first_rural",
      titleKey: "student.progress.milestones.ruralDriving",
      messageKey: "student.progress.milestoneMessages.ruralDriving",
      completedAt: ruralLessons[0].start.toISOString(),
      iconType: "tree",
    });
  }

  // Hours milestones
  HOURS_MILESTONES.forEach(hours => {
    if (drivingHours >= hours) {
      milestones.push({
        id: `hours_${hours}`,
        type: "hours_milestone",
        titleKey: `student.progress.milestones.hours${hours}`,
        messageKey: `student.progress.milestoneMessages.hours${hours}`,
        // We don't know exact date, use current date
        completedAt: new Date().toISOString(),
        iconType: "trophy",
      });
    }
  });

  // Identify focus areas (skills with low progress)
  const focusAreas: FocusArea[] = skills
    .filter(skill => skill.progress < FOCUS_AREA_THRESHOLD && skill.requiredHours > 0)
    .map(skill => ({
      id: skill.id,
      type: skill.type,
      name: skill.name,
      progress: skill.progress,
      remainingHours: Math.max(0, skill.requiredHours - skill.completedHours),
    }))
    .sort((a, b) => a.progress - b.progress) // Lowest progress first
    .slice(0, 3); // Top 3 focus areas

  return {
    studentId: student.id,
    studentName: `${student.first_name} ${student.last_name}`,
    overallProgress,
    drivingHours,
    lessonsCompleted,
    skillsMastered: masteredCount,
    examReadiness,
    skills,
    milestones,
    focusAreas,
  };
}
