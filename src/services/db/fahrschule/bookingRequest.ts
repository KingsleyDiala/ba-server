import prisma from "../../../prismaClient.js";
import { Prisma, BookingRequest, BookingRequestStatus } from "@prisma/client";
import { getOrCreateSettings } from "./instructorBookingSettings.js";
import { sendPushNotification, notificationTemplates } from "../../push-notification-service.js";
import { format } from "date-fns";
import { de } from "date-fns/locale";

// Type for creating a booking request
export interface CreateBookingRequestData {
  student_id: string;
  instructor_id: string;
  class_id: string;
  product_id?: string;
  lesson_type: string;
  requested_start: Date;
  requested_end: Date;
  pickup_location?: string;
  notes?: string;
  price: number;
}

// Type for approving a booking request
export interface ApproveBookingRequestData {
  approved_start?: Date;
  approved_end?: Date;
  approved_lesson_type?: string;
  vehicle_id?: string;
  instructor_notes?: string;
}

// Type for booking request with relations
export type BookingRequestWithRelations = BookingRequest & {
  student: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    telephone: string;
    image?: { url: string } | null;
  };
  instructor: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
  };
  class: {
    id: string;
    name: string;
  };
  product?: {
    id: string;
    name: string;
  } | null;
  vehicle?: {
    id: string;
    name: string;
  } | null;
};

/**
 * Get account ID for an entity (student or instructor)
 */
async function getAccountId(
  entityType: "STUDENT" | "INSTRUCTOR",
  entityId: string,
  tx?: Prisma.TransactionClient
): Promise<string | null> {
  const client = tx || prisma;
  const account = await client.account.findFirst({
    where: {
      entity_type: entityType,
      entity_id: entityId,
      deleted_at: null,
      is_active: true,
    },
    select: { id: true },
  });
  return account?.id || null;
}

/**
 * Format date for German locale
 */
function formatDateDE(date: Date): string {
  return format(date, "EEEE, dd. MMMM", { locale: de });
}

/**
 * Format time for German locale
 */
function formatTimeDE(date: Date): string {
  return format(date, "HH:mm", { locale: de }) + " Uhr";
}

/**
 * Create a new booking request
 */
async function createBookingRequest(
  data: CreateBookingRequestData,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;

  // Get instructor booking settings to calculate expiry
  const settings = await getOrCreateSettings(data.instructor_id, client);

  // Calculate expiry time
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + settings.request_expiry_hours);

  // Validate booking window
  const bookingWindowEnd = new Date();
  bookingWindowEnd.setDate(bookingWindowEnd.getDate() + settings.booking_window_days);

  if (data.requested_start > bookingWindowEnd) {
    throw new Error(
      `Booking request is outside the allowed booking window of ${settings.booking_window_days} days`
    );
  }

  // Validate minimum notice
  const minNoticeTime = new Date();
  minNoticeTime.setHours(minNoticeTime.getHours() + settings.min_notice_hours);

  if (data.requested_start < minNoticeTime) {
    throw new Error(
      `Booking request does not meet minimum notice requirement of ${settings.min_notice_hours} hours`
    );
  }

  // Check for existing pending request for same time slot
  const existingRequest = await client.bookingRequest.findFirst({
    where: {
      instructor_id: data.instructor_id,
      status: "PENDING",
      deleted_at: null,
      OR: [
        // Overlapping time slots
        {
          requested_start: { lte: data.requested_start },
          requested_end: { gt: data.requested_start },
        },
        {
          requested_start: { lt: data.requested_end },
          requested_end: { gte: data.requested_end },
        },
        {
          requested_start: { gte: data.requested_start },
          requested_end: { lte: data.requested_end },
        },
      ],
    },
  });

  if (existingRequest) {
    throw new Error("A pending booking request already exists for this time slot");
  }

  // Check for existing appointment at this time
  const existingAppointment = await client.trainingAppointment.findFirst({
    where: {
      instructor_id: data.instructor_id,
      deleted_at: null,
      OR: [
        {
          start: { lte: data.requested_start },
          end: { gt: data.requested_start },
        },
        {
          start: { lt: data.requested_end },
          end: { gte: data.requested_end },
        },
        {
          start: { gte: data.requested_start },
          end: { lte: data.requested_end },
        },
      ],
    },
  });

  if (existingAppointment) {
    throw new Error("An appointment already exists for this time slot");
  }

  const bookingRequest = await client.bookingRequest.create({
    data: {
      student_id: data.student_id,
      instructor_id: data.instructor_id,
      class_id: data.class_id,
      product_id: data.product_id,
      lesson_type: data.lesson_type,
      requested_start: data.requested_start,
      requested_end: data.requested_end,
      pickup_location: data.pickup_location,
      notes: data.notes,
      price: data.price,
      expires_at: expiresAt,
      status: "PENDING",
    },
  });

  // If auto-approve is enabled, automatically approve the request
  if (settings.auto_approve) {
    return approveBookingRequest(bookingRequest.id, data.instructor_id, {}, client);
  }

  // Send push notification to instructor for new booking request
  try {
    const instructorAccountId = await getAccountId("INSTRUCTOR", data.instructor_id, client);
    if (instructorAccountId) {
      // Get student name for notification
      const student = await client.student.findUnique({
        where: { id: data.student_id },
        select: { first_name: true, last_name: true },
      });

      if (student) {
        const studentName = `${student.first_name} ${student.last_name}`;
        const lessonDate = formatDateDE(data.requested_start);
        const lessonTime = formatTimeDE(data.requested_start);

        const notification = notificationTemplates.newBookingRequest(
          studentName,
          lessonDate,
          lessonTime
        );

        sendPushNotification(instructorAccountId, {
          ...notification,
          data: {
            ...notification.data,
            entityId: bookingRequest.id,
            screen: "/(instructor)/requests",
          },
        }).catch(err =>
          console.error("Failed to send push notification for new booking request:", err)
        );
      }
    }
  } catch (notificationError) {
    // Don't fail the booking request if notification fails
    console.error("Error sending new booking request notification:", notificationError);
  }

  return bookingRequest;
}

/**
 * Get booking requests with filters
 */
async function getBookingRequests(
  filters: {
    student_id?: string;
    instructor_id?: string;
    status?: BookingRequestStatus | BookingRequestStatus[];
    start_date?: Date;
    end_date?: Date;
  },
  pagination: {
    page?: number;
    limit?: number;
  } = {},
  tx?: Prisma.TransactionClient
): Promise<{ data: BookingRequestWithRelations[]; total: number }> {
  const client = tx || prisma;
  const page = pagination.page || 1;
  const limit = pagination.limit || 20;
  const skip = (page - 1) * limit;

  const where: Prisma.BookingRequestWhereInput = {
    deleted_at: null,
    ...(filters.student_id && { student_id: filters.student_id }),
    ...(filters.instructor_id && { instructor_id: filters.instructor_id }),
    ...(filters.status && {
      status: Array.isArray(filters.status) ? { in: filters.status } : filters.status,
    }),
    ...(filters.start_date && {
      requested_start: { gte: filters.start_date },
    }),
    ...(filters.end_date && {
      requested_end: { lte: filters.end_date },
    }),
  };

  const [data, total] = await Promise.all([
    client.bookingRequest.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            email: true,
            telephone: true,
            image: { select: { url: true } },
          },
        },
        instructor: {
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
        product: {
          select: {
            id: true,
            name: true,
          },
        },
        vehicle: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
      skip,
      take: limit,
    }),
    client.bookingRequest.count({ where }),
  ]);

  return { data: data as BookingRequestWithRelations[], total };
}

/**
 * Get a single booking request by ID
 */
async function getBookingRequestById(
  id: string,
  tx?: Prisma.TransactionClient
): Promise<BookingRequestWithRelations | null> {
  const client = tx || prisma;

  const request = await client.bookingRequest.findFirst({
    where: { id, deleted_at: null },
    include: {
      student: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
          telephone: true,
          image: { select: { url: true } },
        },
      },
      instructor: {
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
      product: {
        select: {
          id: true,
          name: true,
        },
      },
      vehicle: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  return request as BookingRequestWithRelations | null;
}

/**
 * Cancel a pending booking request (by student)
 */
async function cancelBookingRequest(
  id: string,
  studentId: string,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest | null> {
  const client = tx || prisma;

  const request = await client.bookingRequest.findFirst({
    where: {
      id,
      student_id: studentId,
      status: "PENDING",
      deleted_at: null,
    },
  });

  if (!request) {
    return null;
  }

  return client.bookingRequest.update({
    where: { id },
    data: {
      status: "CANCELLED",
      updated_at: new Date(),
    },
  });
}

/**
 * Approve a booking request (by instructor)
 */
async function approveBookingRequest(
  id: string,
  instructorId: string,
  modifications: ApproveBookingRequestData = {},
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;

  const request = await client.bookingRequest.findFirst({
    where: {
      id,
      instructor_id: instructorId,
      status: "PENDING",
      deleted_at: null,
    },
    include: {
      student: true,
      class: true,
    },
  });

  if (!request) {
    throw new Error("Booking request not found or not in pending status");
  }

  // Determine final values (use modifications if provided, otherwise use original)
  const finalStart = modifications.approved_start || request.requested_start;
  const finalEnd = modifications.approved_end || request.requested_end;
  const finalLessonType = modifications.approved_lesson_type || request.lesson_type;

  // Create the training appointment
  const appointment = await client.trainingAppointment.create({
    data: {
      type: finalLessonType,
      start: finalStart,
      end: finalEnd,
      student_id: request.student_id,
      instructor_id: request.instructor_id,
      class_id: request.class_id,
      vehicle_id: modifications.vehicle_id,
      product_id: request.product_id,
      price: request.price,
      notes: request.notes,
      instructor_notes: modifications.instructor_notes,
      status: "PLANNED",
    },
  });

  // Update the booking request
  const updatedRequest = await client.bookingRequest.update({
    where: { id },
    data: {
      status: "APPROVED",
      approved_start: modifications.approved_start,
      approved_end: modifications.approved_end,
      approved_lesson_type: modifications.approved_lesson_type,
      vehicle_id: modifications.vehicle_id,
      instructor_notes: modifications.instructor_notes,
      responded_at: new Date(),
      appointment_id: appointment.id,
      updated_at: new Date(),
    },
  });

  // Send push notification to student for approved booking
  try {
    const studentAccountId = await getAccountId("STUDENT", request.student_id, client);
    if (studentAccountId) {
      const lessonDate = formatDateDE(finalStart);
      const lessonTime = formatTimeDE(finalStart);

      const notification = notificationTemplates.bookingApproved(
        `${request.student.first_name} ${request.student.last_name}`,
        lessonDate,
        lessonTime
      );

      sendPushNotification(studentAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          appointmentId: appointment.id,
          screen: "/(student)/lessons",
        },
      }).catch(err => console.error("Failed to send push notification for approved booking:", err));
    }
  } catch (notificationError) {
    // Don't fail the approval if notification fails
    console.error("Error sending booking approved notification:", notificationError);
  }

  return updatedRequest;
}

/**
 * Reject a booking request (by instructor)
 */
async function rejectBookingRequest(
  id: string,
  instructorId: string,
  reason?: string,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest | null> {
  const client = tx || prisma;

  const request = await client.bookingRequest.findFirst({
    where: {
      id,
      instructor_id: instructorId,
      status: "PENDING",
      deleted_at: null,
    },
    include: {
      instructor: {
        select: { first_name: true, last_name: true },
      },
    },
  });

  if (!request) {
    return null;
  }

  const updatedRequest = await client.bookingRequest.update({
    where: { id },
    data: {
      status: "REJECTED",
      rejection_reason: reason,
      responded_at: new Date(),
      updated_at: new Date(),
    },
  });

  // Send push notification to student for rejected booking
  try {
    const studentAccountId = await getAccountId("STUDENT", request.student_id, client);
    if (studentAccountId) {
      const instructorName = `${request.instructor.first_name} ${request.instructor.last_name}`;
      const lessonDate = formatDateDE(request.requested_start);

      const notification = notificationTemplates.bookingRejected(instructorName, lessonDate);

      sendPushNotification(studentAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          screen: "/(student)/requests",
        },
      }).catch(err => console.error("Failed to send push notification for rejected booking:", err));
    }
  } catch (notificationError) {
    // Don't fail the rejection if notification fails
    console.error("Error sending booking rejected notification:", notificationError);
  }

  return updatedRequest;
}

/**
 * Expire old pending booking requests
 */
async function expirePendingRequests(tx?: Prisma.TransactionClient): Promise<number> {
  const client = tx || prisma;

  const result = await client.bookingRequest.updateMany({
    where: {
      status: "PENDING",
      expires_at: { lt: new Date() },
      deleted_at: null,
    },
    data: {
      status: "EXPIRED",
      updated_at: new Date(),
    },
  });

  return result.count;
}

/**
 * Get pending requests count for an instructor
 */
async function getPendingRequestsCount(
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<number> {
  const client = tx || prisma;

  return client.bookingRequest.count({
    where: {
      instructor_id: instructorId,
      status: "PENDING",
      deleted_at: null,
    },
  });
}

export {
  createBookingRequest,
  getBookingRequests,
  getBookingRequestById,
  cancelBookingRequest,
  approveBookingRequest,
  rejectBookingRequest,
  expirePendingRequests,
  getPendingRequestsCount,
};
