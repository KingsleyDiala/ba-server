/**
 * Appointment Conflict Detection Service
 *
 * Provides utilities for detecting time conflicts between appointments,
 * checking vehicle availability, and validating booking request approvals.
 */

import prisma from "../../../prismaClient.js";
import { Prisma, Vehicle } from "@prisma/client";

/**
 * Conflict type enumeration
 */
export type ConflictType = "instructor" | "student" | "vehicle";

/**
 * Single conflict details
 */
export interface ConflictDetail {
  type: ConflictType;
  appointmentId: string;
  start: Date;
  end: Date;
  description: string;
}

/**
 * Result of conflict check
 */
export interface ConflictCheckResult {
  hasConflict: boolean;
  conflicts: ConflictDetail[];
}

/**
 * Parameters for conflict check
 */
export interface ConflictCheckParams {
  instructorId: string;
  studentId: string;
  vehicleId?: string;
  start: Date;
  end: Date;
  /** Exclude this appointment from conflict check (for updates) */
  excludeAppointmentId?: string;
}

/**
 * Vehicle with class information
 */
export interface VehicleWithClass extends Vehicle {
  classes?: { id: string; name: string }[];
}

/**
 * Check for appointment conflicts
 *
 * Checks for overlapping appointments for:
 * - The instructor
 * - The student
 * - The vehicle (if specified)
 */
export async function checkAppointmentConflicts(
  params: ConflictCheckParams,
  tx?: Prisma.TransactionClient
): Promise<ConflictCheckResult> {
  const client = tx || prisma;
  const conflicts: ConflictDetail[] = [];

  const baseWhere: Prisma.TrainingAppointmentWhereInput = {
    deleted_at: null,
    status: { not: "CANCELLED" },
    ...(params.excludeAppointmentId && { id: { not: params.excludeAppointmentId } }),
  };

  // Helper to check time overlap
  const timeOverlapCondition: Prisma.TrainingAppointmentWhereInput["OR"] = [
    // New appointment starts during existing
    {
      start: { lte: params.start },
      end: { gt: params.start },
    },
    // New appointment ends during existing
    {
      start: { lt: params.end },
      end: { gte: params.end },
    },
    // New appointment contains existing
    {
      start: { gte: params.start },
      end: { lte: params.end },
    },
  ];

  // Check instructor conflicts
  const instructorConflicts = await client.trainingAppointment.findMany({
    where: {
      ...baseWhere,
      instructor_id: params.instructorId,
      OR: timeOverlapCondition,
    },
    include: {
      student: { select: { first_name: true, last_name: true } },
    },
  });

  for (const appt of instructorConflicts) {
    conflicts.push({
      type: "instructor",
      appointmentId: appt.id,
      start: appt.start,
      end: appt.end,
      description: `Fahrlehrer hat bereits einen Termin mit ${appt.student.first_name} ${appt.student.last_name}`,
    });
  }

  // Check student conflicts
  const studentConflicts = await client.trainingAppointment.findMany({
    where: {
      ...baseWhere,
      student_id: params.studentId,
      OR: timeOverlapCondition,
    },
    include: {
      instructor: { select: { first_name: true, last_name: true } },
    },
  });

  for (const appt of studentConflicts) {
    const instructorName = appt.instructor
      ? `${appt.instructor.first_name} ${appt.instructor.last_name}`
      : "anderem Fahrlehrer";
    conflicts.push({
      type: "student",
      appointmentId: appt.id,
      start: appt.start,
      end: appt.end,
      description: `Fahrschüler hat bereits einen Termin mit ${instructorName}`,
    });
  }

  // Check vehicle conflicts if vehicle is specified
  if (params.vehicleId) {
    const vehicleConflicts = await client.trainingAppointment.findMany({
      where: {
        ...baseWhere,
        vehicle_id: params.vehicleId,
        OR: timeOverlapCondition,
      },
      include: {
        vehicle: { select: { name: true, license_plate: true } },
        instructor: { select: { first_name: true, last_name: true } },
      },
    });

    for (const appt of vehicleConflicts) {
      const vehicleName = appt.vehicle?.name || "Fahrzeug";
      const instructorName = appt.instructor
        ? `${appt.instructor.first_name} ${appt.instructor.last_name}`
        : "anderem Fahrlehrer";
      conflicts.push({
        type: "vehicle",
        appointmentId: appt.id,
        start: appt.start,
        end: appt.end,
        description: `${vehicleName} ist bereits für ${instructorName} gebucht`,
      });
    }
  }

  return {
    hasConflict: conflicts.length > 0,
    conflicts,
  };
}

/**
 * Get instructor's available vehicles for a time slot
 *
 * Returns vehicles that:
 * - Belong to the instructor
 * - Are not deleted or in maintenance
 * - Are not booked during the requested time slot
 */
export async function getInstructorAvailableVehicles(
  params: {
    instructorId: string;
    start: Date;
    end: Date;
  },
  tx?: Prisma.TransactionClient
): Promise<VehicleWithClass[]> {
  const client = tx || prisma;

  // First, get all vehicles belonging to the instructor
  const instructorVehicles = await client.vehicle.findMany({
    where: {
      driving_instructors: {
        some: { id: params.instructorId },
      },
      deleted_at: null,
      status: "ACTIVE",
    },
    include: {
      classes: {
        select: { id: true, name: true },
        where: { deleted_at: null, is_active: true },
      },
    },
  });

  if (instructorVehicles.length === 0) {
    return [];
  }

  // Get vehicle IDs that are booked during the time slot
  const bookedAppointments = await client.trainingAppointment.findMany({
    where: {
      vehicle_id: { in: instructorVehicles.map(v => v.id) },
      deleted_at: null,
      status: { not: "CANCELLED" },
      OR: [
        // Appointment starts during requested slot
        {
          start: { lte: params.start },
          end: { gt: params.start },
        },
        // Appointment ends during requested slot
        {
          start: { lt: params.end },
          end: { gte: params.end },
        },
        // Appointment is contained within requested slot
        {
          start: { gte: params.start },
          end: { lte: params.end },
        },
      ],
    },
    select: { vehicle_id: true },
  });

  const bookedVehicleIds = new Set(bookedAppointments.map(a => a.vehicle_id).filter(Boolean));

  // Filter out booked vehicles
  return instructorVehicles.filter(v => !bookedVehicleIds.has(v.id));
}

/**
 * Check if a vehicle belongs to an instructor
 */
export async function checkVehicleBelongsToInstructor(
  vehicleId: string,
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  const client = tx || prisma;

  const instructor = await client.drivingInstructor.findFirst({
    where: {
      id: instructorId,
      vehicles: {
        some: { id: vehicleId, deleted_at: null },
      },
    },
  });

  return instructor !== null;
}

/**
 * Check if a vehicle is available during a time slot
 */
export async function isVehicleAvailable(
  vehicleId: string,
  start: Date,
  end: Date,
  excludeAppointmentId?: string,
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  const client = tx || prisma;

  const conflictingAppointment = await client.trainingAppointment.findFirst({
    where: {
      vehicle_id: vehicleId,
      deleted_at: null,
      status: { not: "CANCELLED" },
      ...(excludeAppointmentId && { id: { not: excludeAppointmentId } }),
      OR: [
        {
          start: { lte: start },
          end: { gt: start },
        },
        {
          start: { lt: end },
          end: { gte: end },
        },
        {
          start: { gte: start },
          end: { lte: end },
        },
      ],
    },
  });

  return conflictingAppointment === null;
}

/**
 * Get all conflicts for a specific date range for an instructor
 *
 * Useful for calendar views to show busy slots
 */
export async function getInstructorBusySlots(
  instructorId: string,
  startDate: Date,
  endDate: Date,
  tx?: Prisma.TransactionClient
): Promise<{ start: Date; end: Date; type: string; studentName?: string }[]> {
  const client = tx || prisma;

  const appointments = await client.trainingAppointment.findMany({
    where: {
      instructor_id: instructorId,
      deleted_at: null,
      status: { not: "CANCELLED" },
      start: { gte: startDate },
      end: { lte: endDate },
    },
    include: {
      student: { select: { first_name: true, last_name: true } },
    },
    orderBy: { start: "asc" },
  });

  return appointments.map(appt => ({
    start: appt.start,
    end: appt.end,
    type: appt.type,
    studentName: `${appt.student.first_name} ${appt.student.last_name}`,
  }));
}

export default {
  checkAppointmentConflicts,
  getInstructorAvailableVehicles,
  checkVehicleBelongsToInstructor,
  isVehicleAvailable,
  getInstructorBusySlots,
};
