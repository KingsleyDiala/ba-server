import cron from "node-cron";
import prisma from "@/prismaClient.js";
import { LessonStatus, AttendanceStatus, EntityType } from "@prisma/client";
import {
  sendPushNotification,
  notificationTemplates,
} from "../services/push-notification-service.js";
import { logger } from "../utils/logger.js";

// Theory Lesson Attendance Reminder Job
// Runs every 5 minutes to send push notifications to instructors:
//
// 1. Pre-lesson reminder — Lesson starts in 30-35 minutes
//    "Theorieunterricht startet bald — Anwesenheitsliste öffnen!"
//
// 2. Post-lesson unsigned reminder — Lesson ended 25-35 minutes ago with unsigned attendances
//    "${count} Schüler haben noch nicht unterschrieben"
//
// Schedule: every 5 minutes
// Timezone: Europe/Berlin

// Configuration
const SCHEDULE = "*/5 * * * *"; // Every 5 minutes
const TIMEZONE = "Europe/Berlin";

// Duplicate prevention: in-memory set with 2-hour TTL
// Keyed by `${lessonId}:pre` or `${lessonId}:post`
const sentNotifications = new Map<string, number>();
const DEDUP_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const DEDUP_MAX_SIZE = 10_000; // Prevent unbounded growth

let scheduledTask: cron.ScheduledTask | null = null;

/**
 * Check if a notification was already sent (and clean up expired entries)
 */
function wasAlreadySent(key: string): boolean {
  const now = Date.now();

  // Clean expired entries
  for (const [k, timestamp] of sentNotifications.entries()) {
    if (now - timestamp > DEDUP_TTL_MS) {
      sentNotifications.delete(k);
    }
  }

  return sentNotifications.has(key);
}

/**
 * Mark a notification as sent (with size cap)
 */
function markAsSent(key: string): void {
  // Evict oldest entries if map exceeds size limit
  if (sentNotifications.size >= DEDUP_MAX_SIZE) {
    const entriesToDelete = sentNotifications.size - DEDUP_MAX_SIZE + 100;
    const iterator = sentNotifications.keys();
    for (let i = 0; i < entriesToDelete; i++) {
      const next = iterator.next();
      if (next.done) {
        break;
      }
      sentNotifications.delete(next.value);
    }
  }
  sentNotifications.set(key, Date.now());
}

/**
 * Batch-fetch instructor account IDs to avoid N+1 queries
 */
async function batchGetInstructorAccountIds(
  instructorEntityIds: string[]
): Promise<Map<string, string>> {
  if (instructorEntityIds.length === 0) {
    return new Map();
  }

  const accounts = await prisma.account.findMany({
    where: {
      entity_id: { in: instructorEntityIds },
      entity_type: EntityType.INSTRUCTOR,
      deleted_at: null,
      is_active: true,
    },
    select: { id: true, entity_id: true },
  });

  return new Map(accounts.map(a => [a.entity_id!, a.id]));
}

/**
 * Send pre-lesson reminders for theory lessons starting within 30-35 minutes
 */
async function sendPreLessonReminders(): Promise<number> {
  const now = new Date();
  const windowStart = new Date(now.getTime() + 30 * 60 * 1000); // 30 min from now
  const windowEnd = new Date(now.getTime() + 35 * 60 * 1000); // 35 min from now

  // Find SCHEDULED theory lessons starting within the window
  const lessons = await prisma.lesson.findMany({
    where: {
      status: LessonStatus.SCHEDULED,
      deleted_at: null,
      start: {
        gte: windowStart,
        lt: windowEnd,
      },
      // All lessons have a required training_course_id — no additional filter needed
    },
    select: {
      id: true,
      start: true,
      instructor_id: true,
    },
  });

  // Filter out already-sent notifications
  const pendingLessons = lessons.filter(l => !wasAlreadySent(`${l.id}:pre`));
  if (pendingLessons.length === 0) {
    return 0;
  }

  // Batch query: get all instructor accounts at once (avoids N+1)
  const instructorIds = [...new Set(pendingLessons.map(l => l.instructor_id))];
  const accountMap = await batchGetInstructorAccountIds(instructorIds);

  let sentCount = 0;

  for (const lesson of pendingLessons) {
    const accountId = accountMap.get(lesson.instructor_id);
    if (!accountId) {
      logger.warn("[TheoryLessonReminder] No account found for instructor", {
        instructorEntityId: lesson.instructor_id,
        lessonId: lesson.id,
      });
      continue;
    }

    const notification = notificationTemplates.theoryLessonPreReminder(lesson.id);
    const result = await sendPushNotification(accountId, notification);

    if (result.success) {
      markAsSent(`${lesson.id}:pre`);
      sentCount++;
      logger.debug("[TheoryLessonReminder] Pre-lesson reminder sent", {
        lessonId: lesson.id,
        accountId,
      });
    }
  }

  return sentCount;
}

/**
 * Send post-lesson reminders for lessons with unsigned attendances
 * Targets lessons that ended 25-35 minutes ago
 */
async function sendPostLessonUnsignedReminders(): Promise<number> {
  const now = new Date();
  const windowStart = new Date(now.getTime() - 35 * 60 * 1000); // ended 35 min ago
  const windowEnd = new Date(now.getTime() - 25 * 60 * 1000); // ended 25 min ago

  // Find lessons that ended within the window and have unsigned PENDING/PRESENT attendances
  const lessons = await prisma.lesson.findMany({
    where: {
      deleted_at: null,
      end: {
        gte: windowStart,
        lt: windowEnd,
      },
      training_course_id: { not: undefined },
      // Must have at least one unsigned attendance
      attendances: {
        some: {
          deleted_at: null,
          signature_id: null,
          status: {
            in: [AttendanceStatus.PENDING, AttendanceStatus.PRESENT],
          },
        },
      },
    },
    select: {
      id: true,
      instructor_id: true,
      attendances: {
        where: {
          deleted_at: null,
          signature_id: null,
          status: {
            in: [AttendanceStatus.PENDING, AttendanceStatus.PRESENT],
          },
        },
        select: { id: true },
      },
    },
  });

  // Filter out already-sent and empty attendance lessons
  const pendingLessons = lessons.filter(
    l => l.attendances.length > 0 && !wasAlreadySent(`${l.id}:post`)
  );
  if (pendingLessons.length === 0) {
    return 0;
  }

  // Batch query: get all instructor accounts at once (avoids N+1)
  const instructorIds = [...new Set(pendingLessons.map(l => l.instructor_id))];
  const accountMap = await batchGetInstructorAccountIds(instructorIds);

  let sentCount = 0;

  for (const lesson of pendingLessons) {
    const accountId = accountMap.get(lesson.instructor_id);
    if (!accountId) {
      logger.warn("[TheoryLessonReminder] No account found for instructor", {
        instructorEntityId: lesson.instructor_id,
        lessonId: lesson.id,
      });
      continue;
    }

    const unsignedCount = lesson.attendances.length;
    const notification = notificationTemplates.theoryLessonPostReminder(lesson.id, unsignedCount);
    const result = await sendPushNotification(accountId, notification);

    if (result.success) {
      markAsSent(`${lesson.id}:post`);
      sentCount++;
      logger.debug("[TheoryLessonReminder] Post-lesson unsigned reminder sent", {
        lessonId: lesson.id,
        accountId,
        unsignedCount,
      });
    }
  }

  return sentCount;
}

/**
 * Execute the theory lesson reminder job
 */
async function executeTheoryLessonReminderJob(): Promise<void> {
  const startTime = Date.now();

  try {
    logger.info("[TheoryLessonReminder] Starting theory lesson reminder job");

    const [preSent, postSent] = await Promise.all([
      sendPreLessonReminders(),
      sendPostLessonUnsignedReminders(),
    ]);

    const duration = Date.now() - startTime;

    logger.debug("[TheoryLessonReminder] Job completed", {
      pre_reminders_sent: preSent,
      post_reminders_sent: postSent,
      duration_ms: duration,
    });
  } catch (error) {
    logger.error("[TheoryLessonReminder] Job failed", error as Error);
    throw error;
  }
}

/**
 * Start the theory lesson reminder scheduled job
 */
export function startTheoryLessonReminderJob(): void {
  if (scheduledTask) {
    logger.info("[TheoryLessonReminder] Job is already running");
    return;
  }

  scheduledTask = cron.schedule(
    SCHEDULE,
    async () => {
      try {
        await executeTheoryLessonReminderJob();
      } catch {
        // Error is already logged in executeTheoryLessonReminderJob
      }
    },
    { timezone: TIMEZONE }
  );

  logger.info("[TheoryLessonReminder] Job scheduler started successfully");
}

/**
 * Stop the theory lesson reminder scheduled job
 */
export function stopTheoryLessonReminderJob(): void {
  if (!scheduledTask) {
    logger.info("[TheoryLessonReminder] Job is not running");
    return;
  }

  logger.info("[TheoryLessonReminder] Stopping job scheduler");
  scheduledTask.stop();
  scheduledTask = null;
  logger.info("[TheoryLessonReminder] Job scheduler stopped");
}

/**
 * Check if the job is currently scheduled
 */
export function isTheoryLessonReminderJobRunning(): boolean {
  return scheduledTask !== null;
}

/**
 * Manually trigger the theory lesson reminder job (useful for testing)
 */
export async function triggerTheoryLessonReminderJob(): Promise<void> {
  logger.info("[TheoryLessonReminder] Manually triggering job");
  await executeTheoryLessonReminderJob();
}

// Export the execution function for testing
export { executeTheoryLessonReminderJob };
