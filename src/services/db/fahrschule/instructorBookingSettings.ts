import prisma from "../../../prismaClient.js";
import { Prisma, InstructorBookingSettings } from "@prisma/client";
import { getSchedulingDefaults } from "./companySettings.js";

/**
 * Get or create booking settings for an instructor.
 * If settings don't exist, creates them with defaults from company settings.
 */
async function getOrCreateSettings(
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<InstructorBookingSettings> {
  const client = tx || prisma;

  // Try to find existing settings
  let settings = await client.instructorBookingSettings.findUnique({
    where: { instructor_id: instructorId, deleted_at: null },
  });

  // If no settings exist, create with defaults from company scheduling settings
  if (!settings) {
    const schedulingDefaults = await getSchedulingDefaults(tx);
    settings = await client.instructorBookingSettings.create({
      data: {
        instructor_id: instructorId,
        auto_approve: false,
        request_expiry_hours: schedulingDefaults.bookingRequestExpiryHours,
        booking_window_days: schedulingDefaults.bookingWindowDays,
        min_notice_hours: schedulingDefaults.minimumNoticeHours,
      },
    });
  }

  return settings;
}

/**
 * Get booking settings for an instructor.
 * Returns null if settings don't exist.
 */
async function getSettings(
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<InstructorBookingSettings | null> {
  const client = tx || prisma;

  return client.instructorBookingSettings.findUnique({
    where: { instructor_id: instructorId, deleted_at: null },
  });
}

/**
 * Update booking settings for an instructor.
 * Creates settings if they don't exist.
 */
async function updateSettings(
  instructorId: string,
  data: Partial<
    Pick<
      InstructorBookingSettings,
      "auto_approve" | "request_expiry_hours" | "booking_window_days" | "min_notice_hours"
    >
  >,
  tx?: Prisma.TransactionClient
): Promise<InstructorBookingSettings> {
  const client = tx || prisma;

  // Upsert - create if doesn't exist, update if does
  return client.instructorBookingSettings.upsert({
    where: { instructor_id: instructorId },
    update: {
      ...data,
      updated_at: new Date(),
    },
    create: {
      instructor_id: instructorId,
      auto_approve: data.auto_approve ?? false,
      request_expiry_hours: data.request_expiry_hours ?? 24,
      booking_window_days: data.booking_window_days ?? 14,
      min_notice_hours: data.min_notice_hours ?? 0,
    },
  });
}

/**
 * Soft delete booking settings for an instructor.
 */
async function deleteSettings(
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<InstructorBookingSettings | null> {
  const client = tx || prisma;

  const existing = await client.instructorBookingSettings.findUnique({
    where: { instructor_id: instructorId },
  });

  if (!existing) {
    return null;
  }

  return client.instructorBookingSettings.update({
    where: { instructor_id: instructorId },
    data: { deleted_at: new Date() },
  });
}

/**
 * Get all active booking settings (for admin purposes).
 */
async function getAllSettings(tx?: Prisma.TransactionClient): Promise<InstructorBookingSettings[]> {
  const client = tx || prisma;

  return client.instructorBookingSettings.findMany({
    where: { deleted_at: null },
    include: {
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
        },
      },
    },
  });
}

export { getOrCreateSettings, getSettings, updateSettings, deleteSettings, getAllSettings };
