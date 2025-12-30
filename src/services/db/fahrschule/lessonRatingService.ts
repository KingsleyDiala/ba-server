/**
 * Lesson Rating Service
 * Handles all database operations for lesson ratings
 */

import { subDays } from "date-fns";
import prisma from "../../../prismaClient.js";
import type { LessonRating } from "@prisma/client";

// =============================================================================
// Types
// =============================================================================

export interface CreateRatingInput {
  appointment_id: string;
  student_id: string;
  instructor_id: string;
  rating: number;
  feedback?: string;
}

export interface RatingSummary {
  average_rating: number;
  total_ratings: number;
  rating_distribution: Record<number, number>;
}

export interface UnratedLessonInfo {
  id: string;
  type: string;
  start: Date;
  end: Date;
  completed_at: Date;
  instructor: {
    id: string;
    first_name: string;
    last_name: string;
    image: { url: string } | null;
  };
  class: {
    id: string;
    name: string;
  };
}

export interface WeeklyDigestEntry {
  instructor_id: string;
  instructor_name: string;
  low_ratings: Array<{
    id: string;
    rating: number;
    feedback: string | null;
    created_at: Date;
    student_name: string;
    lesson_date: Date;
  }>;
}

// =============================================================================
// Service Functions
// =============================================================================

/**
 * Get the most recent unrated completed lesson for a student
 * Only returns lessons completed in the last 7 days
 */
export async function getMostRecentUnratedLessonService(
  studentId: string
): Promise<UnratedLessonInfo | null> {
  const sevenDaysAgo = subDays(new Date(), 7);

  const appointment = await prisma.trainingAppointment.findFirst({
    where: {
      student_id: studentId,
      status: "COMPLETED",
      completed_at: {
        not: null,
        gte: sevenDaysAgo,
      },
      deleted_at: null,
      lesson_rating: null, // No rating yet
    },
    orderBy: {
      completed_at: "desc",
    },
    include: {
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          image: {
            select: {
              url: true,
            },
          },
        },
      },
      class: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!appointment || !appointment.instructor || !appointment.completed_at) {
    return null;
  }

  return {
    id: appointment.id,
    type: appointment.type,
    start: appointment.start,
    end: appointment.end,
    completed_at: appointment.completed_at,
    instructor: {
      id: appointment.instructor.id,
      first_name: appointment.instructor.first_name,
      last_name: appointment.instructor.last_name,
      image: appointment.instructor.image,
    },
    class: {
      id: appointment.class.id,
      name: appointment.class.name,
    },
  };
}

/**
 * Create a new lesson rating
 * Validates rating (1-5), validates appointment belongs to student
 */
export async function createLessonRatingService(data: CreateRatingInput): Promise<LessonRating> {
  // Validate rating range
  if (data.rating < 1 || data.rating > 5) {
    throw new Error("Rating must be between 1 and 5");
  }

  // Verify the appointment exists and belongs to the student
  const appointment = await prisma.trainingAppointment.findFirst({
    where: {
      id: data.appointment_id,
      student_id: data.student_id,
      status: "COMPLETED",
      deleted_at: null,
    },
  });

  if (!appointment) {
    throw new Error("Appointment not found or does not belong to student");
  }

  // Check if rating already exists
  const existingRating = await prisma.lessonRating.findUnique({
    where: {
      appointment_id: data.appointment_id,
    },
  });

  if (existingRating) {
    throw new Error("Rating already exists for this lesson");
  }

  // Create the rating
  const rating = await prisma.lessonRating.create({
    data: {
      appointment_id: data.appointment_id,
      student_id: data.student_id,
      instructor_id: data.instructor_id,
      rating: data.rating,
      feedback: data.feedback || null,
    },
  });

  return rating;
}

/**
 * Skip a rating (increment skipped_count or create placeholder)
 * Used when student taps "Later" button
 */
export async function skipLessonRatingService(
  appointmentId: string,
  studentId: string
): Promise<void> {
  // Verify appointment belongs to student
  const appointment = await prisma.trainingAppointment.findFirst({
    where: {
      id: appointmentId,
      student_id: studentId,
      status: "COMPLETED",
      deleted_at: null,
    },
  });

  if (!appointment) {
    throw new Error("Appointment not found or does not belong to student");
  }

  // We don't create a placeholder - we just track skips in memory/logs
  // The student will see the prompt again on next app open
  console.info(`Student ${studentId} skipped rating for appointment ${appointmentId}`);
}

/**
 * Get aggregated rating statistics for an instructor
 * Returns: average_rating, total_ratings, rating_distribution
 */
export async function getInstructorRatingSummaryService(
  instructorId: string
): Promise<RatingSummary> {
  const ratings = await prisma.lessonRating.findMany({
    where: {
      instructor_id: instructorId,
    },
    select: {
      rating: true,
    },
  });

  if (ratings.length === 0) {
    return {
      average_rating: 0,
      total_ratings: 0,
      rating_distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    };
  }

  // Calculate average
  const sum = ratings.reduce((acc, r) => acc + r.rating, 0);
  const average = sum / ratings.length;

  // Calculate distribution
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  ratings.forEach(r => {
    distribution[r.rating]++;
  });

  return {
    average_rating: Math.round(average * 10) / 10, // Round to 1 decimal
    total_ratings: ratings.length,
    rating_distribution: distribution,
  };
}

/**
 * Get low ratings for weekly digest (1-2 stars from past week)
 * Groups by instructor for admin review
 */
export async function getWeeklyLowRatingsDigestService(): Promise<WeeklyDigestEntry[]> {
  const oneWeekAgo = subDays(new Date(), 7);

  const lowRatings = await prisma.lessonRating.findMany({
    where: {
      rating: {
        lte: 2,
      },
      created_at: {
        gte: oneWeekAgo,
      },
    },
    include: {
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
      student: {
        select: {
          first_name: true,
          last_name: true,
        },
      },
      appointment: {
        select: {
          start: true,
        },
      },
    },
    orderBy: {
      created_at: "desc",
    },
  });

  // Group by instructor
  const grouped = new Map<string, WeeklyDigestEntry>();

  for (const rating of lowRatings) {
    const instructorId = rating.instructor_id;

    if (!grouped.has(instructorId)) {
      grouped.set(instructorId, {
        instructor_id: instructorId,
        instructor_name: `${rating.instructor.first_name} ${rating.instructor.last_name}`,
        low_ratings: [],
      });
    }

    grouped.get(instructorId)!.low_ratings.push({
      id: rating.id,
      rating: rating.rating,
      feedback: rating.feedback,
      created_at: rating.created_at,
      student_name: `${rating.student.first_name} ${rating.student.last_name}`,
      lesson_date: rating.appointment.start,
    });
  }

  return Array.from(grouped.values());
}

/**
 * Check if a lesson has been rated
 */
export async function hasLessonRatingService(appointmentId: string): Promise<boolean> {
  const rating = await prisma.lessonRating.findUnique({
    where: {
      appointment_id: appointmentId,
    },
  });

  return rating !== null;
}

/**
 * Get rating for a specific appointment
 */
export async function getLessonRatingService(appointmentId: string): Promise<LessonRating | null> {
  return prisma.lessonRating.findUnique({
    where: {
      appointment_id: appointmentId,
    },
  });
}
