/**
 * Lesson Rating Weekly Digest Job
 * Sends weekly email digest to admins about low ratings (1-2 stars)
 *
 * Schedule: Every Monday at 8:00 AM Berlin time
 * Collects ratings from the past 7 days and groups by instructor
 */

import { Resend } from "resend";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import {
  type JobConfig,
  executeJob,
  scheduleJob,
  stopJob,
  getJobStatus,
  createManualTrigger,
  DEFAULT_TIMEZONE,
} from "./job-utils.js";
import { getWeeklyLowRatingsDigestService } from "../services/db/fahrschule/lessonRatingService.js";
import { env } from "../config/env.js";
import prisma from "../prismaClient.js";
import { logger } from "../utils/logger.js";

// Initialize Resend client
const resend = new Resend(env.RESEND_API_KEY);

// =============================================================================
// Configuration
// =============================================================================

const JOB_CONFIG: JobConfig = {
  name: "lesson-rating-digest",
  schedule: "0 8 * * 1", // Every Monday at 8:00 AM
  scheduleDescription: "Every Monday at 8:00 AM",
  timezone: DEFAULT_TIMEZONE,
  entity: "LessonRating",
};

// =============================================================================
// Types
// =============================================================================

interface DigestResult extends Record<string, unknown> {
  total_low_ratings: number;
  instructors_with_issues: number;
  emails_sent: number;
  skipped_reason?: string;
}

// =============================================================================
// Email Functions
// =============================================================================

/**
 * Check if email sending is configured
 */
function isEmailConfigured(): boolean {
  return !!(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL);
}

/**
 * Get admin email addresses to send digest to
 * Queries for USER entity type accounts with ADMIN role
 */
async function getAdminEmails(): Promise<string[]> {
  const admins = await prisma.account.findMany({
    where: {
      entity_type: "USER",
      is_active: true,
      deleted_at: null,
      account_roles: {
        some: {
          role: {
            name: "ADMIN",
          },
          deleted_at: null,
        },
      },
    },
    select: {
      email: true,
    },
  });

  return admins.map(admin => admin.email);
}

/**
 * Generate HTML content for the digest email
 */
function generateDigestHtml(
  digestData: Awaited<ReturnType<typeof getWeeklyLowRatingsDigestService>>,
  weekStart: string,
  weekEnd: string
): string {
  const totalRatings = digestData.reduce((sum, d) => sum + d.low_ratings.length, 0);

  let html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        h1 { color: #1a365d; margin-bottom: 20px; }
        h2 { color: #2d3748; margin-top: 30px; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px; }
        .summary { background: #f7fafc; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
        .instructor { margin: 20px 0; padding: 15px; background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; }
        .instructor-name { font-weight: bold; color: #2d3748; font-size: 16px; }
        .rating { margin: 10px 0; padding: 10px; background: #fff5f5; border-left: 3px solid #fc8181; }
        .rating-stars { color: #ed8936; font-weight: bold; }
        .rating-date { color: #718096; font-size: 12px; }
        .feedback { margin-top: 5px; font-style: italic; color: #4a5568; }
        .no-issues { padding: 30px; text-align: center; color: #38a169; background: #f0fff4; border-radius: 8px; }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>Wochenbericht: Niedrige Bewertungen</h1>
        <div class="summary">
          <strong>Zeitraum:</strong> ${weekStart} - ${weekEnd}<br>
          <strong>Gesamtanzahl niedriger Bewertungen:</strong> ${totalRatings}<br>
          <strong>Betroffene Fahrlehrer:</strong> ${digestData.length}
        </div>
  `;

  if (digestData.length === 0) {
    html += `
      <div class="no-issues">
        <h2>Keine niedrigen Bewertungen diese Woche</h2>
        <p>Es wurden keine Bewertungen mit 1-2 Sternen in der vergangenen Woche abgegeben.</p>
      </div>
    `;
  } else {
    html += `<h2>Details nach Fahrlehrer</h2>`;

    for (const entry of digestData) {
      html += `
        <div class="instructor">
          <div class="instructor-name">${entry.instructor_name}</div>
          <small>${entry.low_ratings.length} niedrige Bewertung(en)</small>
      `;

      for (const rating of entry.low_ratings) {
        const ratingDate = format(rating.lesson_date, "EEEE, d. MMMM yyyy", { locale: de });
        const stars = "★".repeat(rating.rating) + "☆".repeat(5 - rating.rating);

        html += `
          <div class="rating">
            <span class="rating-stars">${stars}</span> (${rating.rating}/5)<br>
            <span class="rating-date">Fahrstunde: ${ratingDate} | Student: ${rating.student_name}</span>
        `;

        if (rating.feedback) {
          html += `<div class="feedback">"${rating.feedback}"</div>`;
        }

        html += `</div>`;
      }

      html += `</div>`;
    }
  }

  html += `
      </div>
    </body>
    </html>
  `;

  return html;
}

/**
 * Send the digest email to admins
 */
async function sendDigestEmail(
  adminEmails: string[],
  digestData: Awaited<ReturnType<typeof getWeeklyLowRatingsDigestService>>,
  weekStart: string,
  weekEnd: string
): Promise<number> {
  if (!isEmailConfigured()) {
    logger.info("[lesson-rating-digest] Resend not configured, skipping email send");
    return 0;
  }

  const totalRatings = digestData.reduce((sum, d) => sum + d.low_ratings.length, 0);
  const subject =
    totalRatings > 0
      ? `Wochenbericht: ${totalRatings} niedrige Bewertung(en) - ${weekStart}`
      : `Wochenbericht: Keine niedrigen Bewertungen - ${weekStart}`;

  const htmlContent = generateDigestHtml(digestData, weekStart, weekEnd);

  let emailsSent = 0;

  for (const email of adminEmails) {
    try {
      const { data, error } = await resend.emails.send({
        from: env.RESEND_FROM_EMAIL,
        to: email,
        subject,
        html: htmlContent,
      });

      if (error) {
        logger.error(`[lesson-rating-digest] Failed to send email`, {
          email: email.substring(0, 3) + "***",
          error,
        });
        continue;
      }

      emailsSent++;
      logger.info("[lesson-rating-digest] Digest email sent", {
        email: email.substring(0, 3) + "***",
        messageId: data?.id,
      });
    } catch (error) {
      logger.error(`[lesson-rating-digest] Failed to send email`, {
        email: email.substring(0, 3) + "***",
        error,
      });
    }
  }

  return emailsSent;
}

// =============================================================================
// Job Executor
// =============================================================================

/**
 * Execute the weekly digest job
 */
async function executeLessonRatingDigest(): Promise<DigestResult> {
  // Get admin emails
  const adminEmails = await getAdminEmails();

  if (adminEmails.length === 0) {
    logger.info("[lesson-rating-digest] No active admin accounts found");
    return {
      total_low_ratings: 0,
      instructors_with_issues: 0,
      emails_sent: 0,
      skipped_reason: "No active admin accounts",
    };
  }

  // Get low ratings digest
  const digestData = await getWeeklyLowRatingsDigestService();

  // Calculate date range for email
  const now = new Date();
  const weekEnd = format(now, "d. MMMM yyyy", { locale: de });
  const weekStart = format(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), "d. MMMM yyyy", {
    locale: de,
  });

  // Send digest email
  const emailsSent = await sendDigestEmail(adminEmails, digestData, weekStart, weekEnd);

  const totalRatings = digestData.reduce((sum, d) => sum + d.low_ratings.length, 0);

  return {
    total_low_ratings: totalRatings,
    instructors_with_issues: digestData.length,
    emails_sent: emailsSent,
  };
}

// =============================================================================
// Job Lifecycle
// =============================================================================

/**
 * Start the weekly digest job
 */
export function startLessonRatingDigestJob(): void {
  scheduleJob(JOB_CONFIG, async () => {
    await executeJob(JOB_CONFIG, executeLessonRatingDigest, {
      auditOnlyIfChanged: true,
    });
  });
}

/**
 * Stop the weekly digest job
 */
export function stopLessonRatingDigestJob(): void {
  stopJob(JOB_CONFIG.name);
}

/**
 * Get status of the weekly digest job
 */
export function getLessonRatingDigestJobStatus() {
  return getJobStatus(JOB_CONFIG);
}

/**
 * Manually trigger the weekly digest job (for testing)
 */
export const triggerLessonRatingDigestJob = createManualTrigger(
  JOB_CONFIG,
  executeLessonRatingDigest
);

// Export the execution function for testing
export { executeLessonRatingDigest };
