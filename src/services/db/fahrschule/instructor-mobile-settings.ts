/**
 * Instructor Mobile Settings Service
 * Handles CRUD for instructor mobile access settings
 */

import prisma from "@/prismaClient.js";
import { Prisma } from "@prisma/client";
import { NotFoundError } from "@/middleware/appError.js";

export interface MobileSettingsUpdate {
  mobile_access_enabled?: boolean;
  push_notifications_enabled?: boolean;
  availability_self_edit?: boolean;
  student_contact_visible?: boolean;
  lesson_management_mode?: string;
  document_access_enabled?: boolean;
  offline_caching_enabled?: boolean;
}

/**
 * Get or create mobile settings for an instructor (defaults to all enabled)
 */
export async function getInstructorMobileSettings(instructorId: string) {
  let settings = await prisma.instructorMobileSettings.findUnique({
    where: { instructor_id: instructorId },
  });

  if (!settings) {
    // Fix #32: Handle invalid instructorId gracefully (foreign key constraint)
    try {
      settings = await prisma.instructorMobileSettings.create({
        data: { instructor_id: instructorId },
      });
    } catch (error: unknown) {
      // Foreign key constraint failure (P2003) if instructorId is invalid
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new NotFoundError(`Instructor not found`);
      }
      throw error; // Re-throw unexpected errors
    }
  }

  return settings;
}

/**
 * Update mobile settings for an instructor
 */
export async function updateInstructorMobileSettings(
  instructorId: string,
  data: MobileSettingsUpdate
) {
  // Ensure settings exist first
  await getInstructorMobileSettings(instructorId);

  return prisma.instructorMobileSettings.update({
    where: { instructor_id: instructorId },
    data,
  });
}

/**
 * Check if mobile access is enabled for an instructor.
 * If no settings record exists, one is created via getInstructorMobileSettings
 * (which validates the instructor exists). Defaults to disabled for safety.
 */
export async function isInstructorMobileAccessEnabled(instructorId: string): Promise<boolean> {
  try {
    const settings = await getInstructorMobileSettings(instructorId);
    return settings.mobile_access_enabled;
  } catch {
    // If instructor not found or any error, deny access
    return false;
  }
}

/**
 * Get mobile restrictions for mobile client consumption
 */
export async function getInstructorMobileRestrictions(instructorId: string) {
  const settings = await getInstructorMobileSettings(instructorId);
  return {
    availability_self_edit: settings.availability_self_edit,
    student_contact_visible: settings.student_contact_visible,
    lesson_management_mode: settings.lesson_management_mode,
    document_access_enabled: settings.document_access_enabled,
    offline_caching_enabled: settings.offline_caching_enabled,
  };
}
