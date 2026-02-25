import prisma from "../../../prismaClient.js";
import { Prisma, TrainingAppointmentStatus, CancellationRequestStatus } from "@prisma/client";
import { differenceInHours } from "date-fns";

// Constants
const CANCELLATION_WINDOW_HOURS = 24;

// Types for student lessons
export interface StudentLesson {
  id: string;
  type: string;
  status: TrainingAppointmentStatus;
  start: Date;
  end: Date;
  duration_minutes: number;
  instructor: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    telephone: string | null;
    image?: {
      id: string;
      url: string;
    } | null;
  } | null;
  class: {
    id: string;
    name: string;
  } | null;
  vehicle: {
    id: string;
    name: string;
    license_plate: string | null;
    transmission: string | null;
    color: string | null;
    brand: string | null;
    model: string | null;
  } | null;
  pickup_location: string | null;
  notes: string | null;
  price: number;
  can_cancel_free: boolean;
  is_past: boolean;
  booking_request?: {
    id: string;
    status: string;
  } | null;
  cancellation_request?: {
    id: string;
    status: CancellationRequestStatus;
    requested_at: Date;
  } | null;
  invoice?: {
    id: string;
    invoice_number: string;
    status: string;
    total_amount: string;
    issue_date: Date;
  } | null;
  /** Rating for this lesson (if rated) */
  rating?: {
    id: string;
    rating: number;
    feedback: string | null;
    created_at: Date;
  } | null;
}

export interface StudentLessonsResult {
  data: StudentLesson[];
  total: number;
  upcoming_count: number;
  past_count: number;
}

export interface CreateCancellationRequestData {
  appointment_id: string;
  student_id: string;
  reason: string;
}

// Map lesson types to their possible stored values (handles legacy German names)
const LESSON_TYPE_ALIASES: Record<string, string[]> = {
  THEORY: ["THEORY", "Theorie", "theorie", "THEORIE"],
  NORMAL: ["NORMAL", "Übungsfahrt", "übungsfahrt", "ÜBUNGSFAHRT", "Normal"],
  HIGHWAY: ["HIGHWAY", "Autobahnfahrt", "autobahnfahrt", "AUTOBAHNFAHRT", "Highway"],
  OVERLAND: [
    "OVERLAND",
    "Überlandfahrt",
    "überlandfahrt",
    "ÜBERLANDFAHRT",
    "Overland",
    "CountryDrive",
  ],
  NIGHT: ["NIGHT", "Nachtfahrt", "nachtfahrt", "NACHTFAHRT", "Night"],
  SPECIAL: ["SPECIAL", "Sonderfahrt", "sonderfahrt", "SONDERFAHRT", "Special"],
  EXAM: ["EXAM", "Prüfung", "prüfung", "PRÜFUNG", "Exam"],
};

/**
 * Get lesson type filter condition
 * Handles case-insensitive matching and German/English variants
 */
function getLessonTypeFilter(lessonType: string): Prisma.TrainingAppointmentWhereInput {
  const upperType = lessonType.toUpperCase();
  const aliases = LESSON_TYPE_ALIASES[upperType];

  if (aliases && aliases.length > 0) {
    // Use OR condition to match any of the aliases
    return {
      type: { in: aliases },
    };
  }

  // Fallback to case-insensitive matching
  return {
    type: { equals: lessonType, mode: "insensitive" },
  };
}

/**
 * Get student lessons (training appointments) with filters
 */
async function getStudentLessons(
  studentId: string,
  filters: {
    status?: "upcoming" | "past" | "all";
    lesson_type?: string;
    class_id?: string;
  } = {},
  pagination: {
    page?: number;
    limit?: number;
  } = {},
  tx?: Prisma.TransactionClient
): Promise<StudentLessonsResult> {
  const client = tx || prisma;
  const page = pagination.page || 1;
  const limit = pagination.limit || 20;
  const skip = (page - 1) * limit;
  const now = new Date();

  // Build where clause with lesson type filter that handles aliases
  const baseWhere: Prisma.TrainingAppointmentWhereInput = {
    student_id: studentId,
    deleted_at: null,
    ...(filters.lesson_type && getLessonTypeFilter(filters.lesson_type)),
    ...(filters.class_id && { class_id: filters.class_id }),
  };

  // Add time filter based on status
  let where: Prisma.TrainingAppointmentWhereInput = baseWhere;
  if (filters.status === "upcoming") {
    where = { ...baseWhere, start: { gte: now } };
  } else if (filters.status === "past") {
    where = { ...baseWhere, end: { lt: now } };
  }

  // Get counts for both upcoming and past
  const [appointments, total, upcomingCount, pastCount] = await Promise.all([
    client.trainingAppointment.findMany({
      where,
      include: {
        instructor: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            email: true,
            telephone: true,
            image: true,
          },
        },
        class: {
          select: {
            id: true,
            name: true,
          },
        },
        vehicle: {
          select: {
            id: true,
            name: true,
            license_plate: true,
            transmission: true,
            color: true,
            brand: true,
            model: true,
          },
        },
        booking_request: {
          select: {
            id: true,
            status: true,
            pickup_location: true,
          },
        },
        cancellation_requests: {
          where: {
            status: "PENDING",
          },
          take: 1,
          orderBy: { created_at: "desc" },
        },
        // Include rating for lesson cards display
        lesson_rating: {
          select: {
            id: true,
            rating: true,
            feedback: true,
            created_at: true,
          },
        },
      },
      orderBy: filters.status === "past" ? { start: "desc" } : { start: "asc" },
      skip,
      take: limit,
    }),
    client.trainingAppointment.count({ where }),
    client.trainingAppointment.count({
      where: { ...baseWhere, start: { gte: now } },
    }),
    client.trainingAppointment.count({
      where: { ...baseWhere, end: { lt: now } },
    }),
  ]);

  // Transform to StudentLesson format
  const data: StudentLesson[] = appointments.map(apt => {
    const isPast = new Date(apt.end) < now;
    const hoursUntilStart = differenceInHours(new Date(apt.start), now);
    const canCancelFree = !isPast && hoursUntilStart >= CANCELLATION_WINDOW_HOURS;

    return {
      id: apt.id,
      type: apt.type,
      status: apt.status,
      start: apt.start,
      end: apt.end,
      duration_minutes: Math.round(
        (new Date(apt.end).getTime() - new Date(apt.start).getTime()) / 60000
      ),
      instructor: apt.instructor,
      class: apt.class,
      vehicle: apt.vehicle,
      pickup_location: apt.booking_request?.pickup_location || null,
      notes: apt.notes,
      price: Number(apt.price),
      can_cancel_free: canCancelFree,
      is_past: isPast,
      booking_request: apt.booking_request
        ? {
            id: apt.booking_request.id,
            status: apt.booking_request.status,
          }
        : null,
      cancellation_request: apt.cancellation_requests[0]
        ? {
            id: apt.cancellation_requests[0].id,
            status: apt.cancellation_requests[0].status,
            requested_at: apt.cancellation_requests[0].created_at,
          }
        : null,
      rating: apt.lesson_rating || null,
    };
  });

  return {
    data,
    total,
    upcoming_count: upcomingCount,
    past_count: pastCount,
  };
}

/**
 * Get a single student lesson by ID
 */
async function getStudentLessonById(
  lessonId: string,
  studentId: string,
  tx?: Prisma.TransactionClient
): Promise<StudentLesson | null> {
  const client = tx || prisma;
  const now = new Date();

  const appointment = await client.trainingAppointment.findFirst({
    where: {
      id: lessonId,
      student_id: studentId,
      deleted_at: null,
    },
    include: {
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
          telephone: true,
          image: true,
        },
      },
      class: {
        select: {
          id: true,
          name: true,
        },
      },
      vehicle: {
        select: {
          id: true,
          name: true,
          license_plate: true,
          transmission: true,
          color: true,
          brand: true,
          model: true,
        },
      },
      booking_request: {
        select: {
          id: true,
          status: true,
          pickup_location: true,
        },
      },
      cancellation_requests: {
        where: {
          status: "PENDING",
        },
        take: 1,
        orderBy: { created_at: "desc" },
      },
    },
  });

  if (!appointment) {
    return null;
  }

  // Find invoice linked to this appointment via line items
  const [invoiceLineItem, lessonRating] = await Promise.all([
    client.invoice_line_items.findFirst({
      where: {
        appointment_id: lessonId,
      },
      include: {
        TrainingInvoice: {
          select: {
            id: true,
            invoice_number_formatted: true,
            status: true,
            total_amount: true,
            issue_date: true,
            deleted_at: true,
          },
        },
      },
      orderBy: {
        created_at: "desc",
      },
    }),
    // Find rating for this appointment
    client.lessonRating.findUnique({
      where: {
        appointment_id: lessonId,
      },
      select: {
        id: true,
        rating: true,
        feedback: true,
        created_at: true,
      },
    }),
  ]);

  // Get the invoice if it exists and is not deleted/voided
  const invoice =
    invoiceLineItem?.TrainingInvoice &&
    !invoiceLineItem.TrainingInvoice.deleted_at &&
    invoiceLineItem.TrainingInvoice.status !== "VOID"
      ? {
          id: invoiceLineItem.TrainingInvoice.id,
          invoice_number: invoiceLineItem.TrainingInvoice.invoice_number_formatted || "",
          status: invoiceLineItem.TrainingInvoice.status,
          total_amount: invoiceLineItem.TrainingInvoice.total_amount.toString(),
          issue_date: invoiceLineItem.TrainingInvoice.issue_date,
        }
      : null;

  const isPast = new Date(appointment.end) < now;
  const hoursUntilStart = differenceInHours(new Date(appointment.start), now);
  const canCancelFree = !isPast && hoursUntilStart >= CANCELLATION_WINDOW_HOURS;

  return {
    id: appointment.id,
    type: appointment.type,
    status: appointment.status,
    start: appointment.start,
    end: appointment.end,
    duration_minutes: Math.round(
      (new Date(appointment.end).getTime() - new Date(appointment.start).getTime()) / 60000
    ),
    instructor: appointment.instructor,
    class: appointment.class,
    vehicle: appointment.vehicle,
    pickup_location: appointment.booking_request?.pickup_location || null,
    notes: appointment.notes,
    price: Number(appointment.price),
    can_cancel_free: canCancelFree,
    is_past: isPast,
    booking_request: appointment.booking_request
      ? {
          id: appointment.booking_request.id,
          status: appointment.booking_request.status,
        }
      : null,
    cancellation_request: appointment.cancellation_requests[0]
      ? {
          id: appointment.cancellation_requests[0].id,
          status: appointment.cancellation_requests[0].status,
          requested_at: appointment.cancellation_requests[0].created_at,
        }
      : null,
    invoice,
    rating: lessonRating,
  };
}

/**
 * Request cancellation for a lesson
 * - If 24h+ before start: auto-cancel with refund
 * - If <24h before start: create CancellationRequest for instructor approval
 */
async function requestCancellation(
  data: CreateCancellationRequestData,
  tx?: Prisma.TransactionClient
): Promise<{
  success: boolean;
  auto_cancelled: boolean;
  cancellation_request_id?: string;
  message: string;
}> {
  const client = tx || prisma;
  const now = new Date();

  // Find the appointment
  const appointment = await client.trainingAppointment.findFirst({
    where: {
      id: data.appointment_id,
      student_id: data.student_id,
      deleted_at: null,
    },
    include: {
      booking_request: true,
    },
  });

  if (!appointment) {
    throw new Error("Appointment not found or you don't have access");
  }

  // Check if appointment is in the past
  if (new Date(appointment.end) < now) {
    throw new Error("Cannot cancel a past appointment");
  }

  // Check if already cancelled
  if (appointment.status === "CANCELLED") {
    throw new Error("Appointment is already cancelled");
  }

  // Check for existing pending cancellation request
  const existingRequest = await client.cancellationRequest.findFirst({
    where: {
      appointment_id: data.appointment_id,
      status: "PENDING",
    },
  });

  if (existingRequest) {
    throw new Error("A cancellation request is already pending for this appointment");
  }

  // Calculate hours until start
  const hoursUntilStart = differenceInHours(new Date(appointment.start), now);

  // If 24h+ before start, auto-cancel with refund
  if (hoursUntilStart >= CANCELLATION_WINDOW_HOURS) {
    // Cancel the appointment
    await client.trainingAppointment.update({
      where: { id: data.appointment_id },
      data: {
        status: "CANCELLED",
        updated_at: now,
      },
    });

    // Update the booking request if exists
    if (appointment.booking_request) {
      await client.bookingRequest.update({
        where: { id: appointment.booking_request.id },
        data: {
          status: "CANCELLED",
          updated_at: now,
        },
      });
    }

    // TODO: Refund payment to student/benefactor
    // This would need to use the refundToOriginalPayer utility

    return {
      success: true,
      auto_cancelled: true,
      message: "Appointment cancelled successfully. Refund will be processed.",
    };
  }

  // Less than 24h, create cancellation request
  const cancellationRequest = await client.cancellationRequest.create({
    data: {
      appointment_id: data.appointment_id,
      requested_by_id: data.student_id,
      reason: data.reason,
      status: "PENDING",
    },
  });

  // TODO: Send notification to instructor

  return {
    success: true,
    auto_cancelled: false,
    cancellation_request_id: cancellationRequest.id,
    message: "Cancellation request submitted. Waiting for instructor approval.",
  };
}

/**
 * Get pending cancellation requests for an instructor
 */
async function getInstructorCancellationRequests(
  instructorId: string,
  pagination: {
    page?: number;
    limit?: number;
  } = {},
  tx?: Prisma.TransactionClient
): Promise<{ data: any[]; total: number }> {
  const client = tx || prisma;
  const page = pagination.page || 1;
  const limit = pagination.limit || 20;
  const skip = (page - 1) * limit;

  const [requests, total] = await Promise.all([
    client.cancellationRequest.findMany({
      where: {
        status: "PENDING",
        appointment: {
          instructor_id: instructorId,
          deleted_at: null,
        },
      },
      include: {
        appointment: {
          include: {
            student: {
              select: {
                id: true,
                first_name: true,
                last_name: true,
                email: true,
              },
            },
            class: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: { created_at: "desc" },
      skip,
      take: limit,
    }),
    client.cancellationRequest.count({
      where: {
        status: "PENDING",
        appointment: {
          instructor_id: instructorId,
          deleted_at: null,
        },
      },
    }),
  ]);

  return { data: requests, total };
}

/**
 * Approve a cancellation request (instructor action)
 */
async function approveCancellationRequest(
  requestId: string,
  instructorId: string,
  response?: string,
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  const client = tx || prisma;
  const now = new Date();

  const cancellationRequest = await client.cancellationRequest.findFirst({
    where: {
      id: requestId,
      status: "PENDING",
      appointment: {
        instructor_id: instructorId,
        deleted_at: null,
      },
    },
    include: {
      appointment: {
        include: {
          booking_request: true,
        },
      },
    },
  });

  if (!cancellationRequest) {
    return false;
  }

  // Update cancellation request
  await client.cancellationRequest.update({
    where: { id: requestId },
    data: {
      status: "APPROVED",
      instructor_response: response,
      responded_at: now,
    },
  });

  // Cancel the appointment
  await client.trainingAppointment.update({
    where: { id: cancellationRequest.appointment_id },
    data: {
      status: "CANCELLED",
      updated_at: now,
    },
  });

  // Update booking request if exists
  if (cancellationRequest.appointment.booking_request) {
    await client.bookingRequest.update({
      where: { id: cancellationRequest.appointment.booking_request.id },
      data: {
        status: "CANCELLED",
        updated_at: now,
      },
    });
  }

  // TODO: Optionally refund based on instructor decision

  return true;
}

/**
 * Reject a cancellation request (instructor action)
 */
async function rejectCancellationRequest(
  requestId: string,
  instructorId: string,
  response?: string,
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  const client = tx || prisma;
  const now = new Date();

  const cancellationRequest = await client.cancellationRequest.findFirst({
    where: {
      id: requestId,
      status: "PENDING",
      appointment: {
        instructor_id: instructorId,
        deleted_at: null,
      },
    },
  });

  if (!cancellationRequest) {
    return false;
  }

  await client.cancellationRequest.update({
    where: { id: requestId },
    data: {
      status: "REJECTED",
      instructor_response: response,
      responded_at: now,
    },
  });

  return true;
}

export {
  getStudentLessons,
  getStudentLessonById,
  requestCancellation,
  getInstructorCancellationRequests,
  approveCancellationRequest,
  rejectCancellationRequest,
};
