import prisma from "../../../prismaClient.js";
import {
  Prisma,
  BookingRequest,
  BookingRequestStatus,
  RejectionReason,
  PaymentTiming,
} from "@prisma/client";
import { getOrCreateSettings } from "./instructorBookingSettings.js";
import { sendPushNotification, notificationTemplates } from "../../push-notification-service.js";
import {
  createNewBookingRequestNotification,
  createBookingApprovedNotification,
  createBookingRejectedNotification,
  createBookingCancelledNotification,
  createNewLessonOfferNotification,
  createLessonOfferAcceptedNotification,
  createLessonOfferDeclinedNotification,
  createLessonOfferWithdrawnNotification,
  createRescheduleRequestNotification,
  createRescheduleApprovedNotification,
  createRescheduleRejectedNotification,
  createRescheduleWithdrawnNotification,
  createStudentRescheduleRequestNotification,
  createStudentRescheduleApprovedNotification,
  createStudentRescheduleRejectedNotification,
  createStudentRescheduleWithdrawnNotification,
} from "../../booking-notification-helper.js";
import { format, differenceInMinutes, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { lessonTypeRequiresVehicle, RejectionReasonType } from "@/config/lesson-types.js";
import {
  checkAppointmentConflicts,
  checkVehicleBelongsToInstructor,
  isVehicleAvailable,
} from "./appointmentConflict.js";
import { getLessonTypeRestrictions } from "./availabilityOverride.js";
import { chargeStudentOrBenefactorOnCreate } from "@/services/utils/training-appointment/index.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { validateStudentDocumentsForActivity } from "@/utils/document-validation-helper.js";

// Type for creating a booking request
export interface CreateBookingRequestData {
  student_id: string;
  instructor_id: string;
  class_id: string;
  product_id?: string;
  lesson_type?: string; // Optional - will be derived from product category if not provided
  requested_start: Date;
  requested_end: Date;
  pickup_location?: string;
  notes?: string;
  price: number;
  language?: string; // For localized error messages
}

// Type for approving a booking request
export interface ApproveBookingRequestData {
  approved_start?: Date;
  approved_end?: Date;
  approved_lesson_type?: string;
  vehicle_id?: string;
  instructor_notes?: string;
  language?: string; // For localized error messages
}

// Type for rejecting a booking request
export interface RejectBookingRequestData {
  rejection_reason_enum: RejectionReasonType;
  rejection_reason?: string; // Custom text for OTHER or additional notes
}

// Type for creating an instructor-initiated lesson offer
export interface CreateLessonOfferData {
  instructor_id: string;
  student_id: string;
  class_id: string;
  product_id?: string;
  lesson_type?: string; // Optional - will be derived from product category if not provided
  requested_start: Date;
  requested_end: Date;
  pickup_location?: string;
  notes?: string;
  price: number;
  vehicle_id?: string;
  language?: string; // For localized error messages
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
  const messages = createServiceMessages(data.language || "en");

  // Validate that student has all required documents signed
  await validateStudentDocumentsForActivity(data.student_id, "lesson");

  // Derive lesson type from product category if not provided
  let effectiveLessonType = data.lesson_type;
  if (!effectiveLessonType && data.product_id) {
    const product = await client.priceListEntryType.findUnique({
      where: { id: data.product_id },
      select: { category: true },
    });
    if (product?.category) {
      // Map product category to lesson type
      const categoryToLessonType: Record<string, string> = {
        PRACTICE: "NORMAL",
        SPECIAL_TRIP: "SPECIAL",
        THEORY: "THEORY",
        EXAM: "EXAM",
      };
      effectiveLessonType = categoryToLessonType[product.category] || "NORMAL";
    }
  }
  // Default to NORMAL if still not determined
  effectiveLessonType = effectiveLessonType || "NORMAL";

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

  // Check for lesson type restrictions on the requested date
  const lessonRestrictions = await getLessonTypeRestrictions(
    data.instructor_id,
    [data.requested_start],
    client
  );

  if (lessonRestrictions.length > 0) {
    const restriction = lessonRestrictions[0];
    if (restriction.blocked_lesson_types.includes(effectiveLessonType)) {
      // Use specific error message based on restriction type
      if (restriction.block_reason === "VEHICLE_UNAVAILABLE") {
        throw new Error(messages.booking.vehicleUnavailableDay());
      } else {
        // Theory only day
        throw new Error(messages.booking.theoryOnlyDay());
      }
    }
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

  // Check for student's existing appointments at this time
  // This prevents double-booking when student has multiple instructors
  const studentConflicts = await checkAppointmentConflicts(
    {
      instructorId: data.instructor_id,
      studentId: data.student_id,
      start: data.requested_start,
      end: data.requested_end,
    },
    client
  );

  // Check specifically for student conflicts (not instructor - already checked above)
  const studentConflict = studentConflicts.conflicts.find(c => c.type === "student");
  if (studentConflict) {
    throw new Error(
      messages.booking.studentHasConflict({
        date: format(studentConflict.start, "dd.MM.yyyy", { locale: de }),
        time: format(studentConflict.start, "HH:mm", { locale: de }),
      })
    );
  }

  // Check for student's pending booking requests at this time
  // (different instructor, same time slot)
  const studentPendingRequest = await client.bookingRequest.findFirst({
    where: {
      student_id: data.student_id,
      status: "PENDING",
      deleted_at: null,
      id: { not: undefined }, // Just to make the query valid
      OR: [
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

  if (studentPendingRequest) {
    throw new Error(
      messages.booking.studentHasPendingRequest({
        date: format(studentPendingRequest.requested_start, "dd.MM.yyyy", { locale: de }),
        time: format(studentPendingRequest.requested_start, "HH:mm", { locale: de }),
      })
    );
  }

  const bookingRequest = await client.bookingRequest.create({
    data: {
      student_id: data.student_id,
      instructor_id: data.instructor_id,
      class_id: data.class_id,
      product_id: data.product_id,
      lesson_type: effectiveLessonType,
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

  // Send push notification and create in-app notification for instructor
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

        // Create in-app notification
        createNewBookingRequestNotification({
          accountId: instructorAccountId,
          bookingRequestId: bookingRequest.id,
          studentName,
          lessonDate,
          lessonTime,
          lessonType: effectiveLessonType,
        }).catch(err =>
          console.error("Failed to create in-app notification for new booking request:", err)
        );

        // Send push notification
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
            screen: "/(instructor)/requests-offers?tab=requests",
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
 * NOTE: By default, only returns STUDENT-initiated requests.
 * Instructor-initiated offers are handled separately via getStudentLessonOffers.
 */
async function getBookingRequests(
  filters: {
    student_id?: string;
    instructor_id?: string;
    status?: BookingRequestStatus | BookingRequestStatus[];
    start_date?: Date;
    end_date?: Date;
    initiated_by?: "STUDENT" | "INSTRUCTOR"; // Allow filtering by initiator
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
    // Default to STUDENT-initiated only (booking requests, not lesson offers)
    // Lesson offers (INSTRUCTOR-initiated) are fetched via getStudentLessonOffers
    initiated_by: filters.initiated_by || "STUDENT",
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
            image: { select: { url: true } },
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
    include: {
      student: {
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
      status: "CANCELLED",
      updated_at: new Date(),
    },
  });

  // Send push notification and in-app notification to instructor about cancellation
  try {
    const instructorAccountId = await getAccountId("INSTRUCTOR", request.instructor_id, client);
    if (instructorAccountId) {
      const studentName = `${request.student.first_name} ${request.student.last_name}`;
      const lessonDate = formatDateDE(request.requested_start);
      const lessonTime = formatTimeDE(request.requested_start);

      // Create in-app notification
      createBookingCancelledNotification({
        accountId: instructorAccountId,
        bookingRequestId: updatedRequest.id,
        studentName,
        lessonDate,
        lessonTime,
      }).catch(err =>
        console.error("Failed to create in-app notification for cancelled booking:", err)
      );

      // Send push notification
      const notification = notificationTemplates.bookingCancelledByStudent(
        studentName,
        lessonDate,
        lessonTime
      );

      sendPushNotification(instructorAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          screen: "/(instructor)/requests-offers?tab=requests",
        },
      }).catch(err =>
        console.error("Failed to send push notification for cancelled booking:", err)
      );
    }
  } catch (notificationError) {
    // Don't fail the cancellation if notification fails
    console.error("Error sending booking cancelled notification:", notificationError);
  }

  return updatedRequest;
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
  const messages = createServiceMessages(modifications.language || "en");

  const request = await client.bookingRequest.findFirst({
    where: {
      id,
      instructor_id: instructorId,
      status: "PENDING",
      deleted_at: null,
    },
    include: {
      student: {
        include: {
          benefactors: true,
          branch: {
            select: {
              payment_timing: true,
            },
          },
        },
      },
      class: true,
    },
  });

  if (!request) {
    throw new Error("Booking request not found or not in pending status");
  }

  // Get payment timing setting from branch (default to IMMEDIATE if not set)
  const paymentTiming = request.student.branch?.payment_timing || PaymentTiming.IMMEDIATE;

  // Determine final values (use modifications if provided, otherwise use original)
  const finalStart = modifications.approved_start || request.requested_start;
  const finalEnd = modifications.approved_end || request.requested_end;
  const finalLessonType = modifications.approved_lesson_type || request.lesson_type;

  // Check for lesson type restrictions on the approved date
  const lessonRestrictions = await getLessonTypeRestrictions(instructorId, [finalStart], client);

  if (lessonRestrictions.length > 0) {
    const restriction = lessonRestrictions[0];
    if (restriction.blocked_lesson_types.includes(finalLessonType)) {
      // Use specific error message based on restriction type
      if (restriction.block_reason === "VEHICLE_UNAVAILABLE") {
        throw new Error(messages.booking.vehicleUnavailableDay());
      } else {
        // Theory only day
        throw new Error(messages.booking.theoryOnlyDay());
      }
    }
  }

  // Validate vehicle requirement based on lesson type
  if (lessonTypeRequiresVehicle(finalLessonType) && !modifications.vehicle_id) {
    const translatedType = messages.booking.translateLessonType(finalLessonType);
    throw new Error(messages.booking.vehicleRequired(translatedType));
  }

  // Validate vehicle ownership if vehicle is specified
  if (modifications.vehicle_id) {
    const vehicleOwned = await checkVehicleBelongsToInstructor(
      modifications.vehicle_id,
      instructorId,
      client
    );
    if (!vehicleOwned) {
      throw new Error(messages.booking.vehicleNotOwned());
    }

    // Check vehicle availability
    const vehicleAvailable = await isVehicleAvailable(
      modifications.vehicle_id,
      finalStart,
      finalEnd,
      undefined,
      client
    );
    if (!vehicleAvailable) {
      throw new Error(messages.booking.vehicleAlreadyBooked());
    }
  }

  // Check for appointment conflicts
  const conflicts = await checkAppointmentConflicts(
    {
      instructorId: request.instructor_id,
      studentId: request.student_id,
      vehicleId: modifications.vehicle_id,
      start: finalStart,
      end: finalEnd,
    },
    client
  );

  if (conflicts.hasConflict) {
    const conflictDescriptions = conflicts.conflicts.map(c => c.description).join("; ");
    throw new Error(`Terminkonflikt: ${conflictDescriptions}`);
  }

  // Calculate hours for charging based on appointment duration
  const start = typeof finalStart === "string" ? parseISO(finalStart) : finalStart;
  const end = typeof finalEnd === "string" ? parseISO(finalEnd) : finalEnd;
  const durationMinutes = differenceInMinutes(end, start);

  // Get training hours config to calculate units
  const trainingHour = await client.trainingHours.findFirst({
    where: {
      class_id: request.class_id,
      product_id: request.product_id,
    },
  });

  // Default to 45 minutes per unit if not configured
  const minsPerHour = trainingHour?.mins_per_hour || 45;
  const hours = durationMinutes / minsPerHour;
  const priceValue = request.price || new Prisma.Decimal(0);

  // Charge student/benefactor if payment timing is IMMEDIATE
  let payerStudentId: string | null = null;
  let payerBenefactorId: string | null = null;
  let isCharged = false;

  if (paymentTiming === PaymentTiming.IMMEDIATE && priceValue.greaterThan(0)) {
    const payerInfo = await chargeStudentOrBenefactorOnCreate(
      client,
      request.student,
      request.student.benefactors,
      priceValue,
      hours
    );
    payerStudentId = payerInfo.payer_student_id;
    payerBenefactorId = payerInfo.payer_benefactor_id;
    isCharged = true;
  } else if (paymentTiming === PaymentTiming.DEFERRED) {
    // For deferred payments, just record who will be charged later
    if (request.student.benefactors.length > 0) {
      payerBenefactorId = request.student.benefactors[0].id;
    } else {
      payerStudentId = request.student_id;
    }
    isCharged = false;
  }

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
      payment_timing: paymentTiming,
      is_charged: isCharged,
      payer_student_id: payerStudentId,
      payer_benefactor_id: payerBenefactorId,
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

  // Send push notification and create in-app notification for student
  try {
    const studentAccountId = await getAccountId("STUDENT", request.student_id, client);
    if (studentAccountId) {
      const lessonDate = formatDateDE(finalStart);
      const lessonTime = formatTimeDE(finalStart);

      // Create in-app notification
      createBookingApprovedNotification({
        accountId: studentAccountId,
        bookingRequestId: updatedRequest.id,
        lessonDate,
        lessonTime,
        appointmentId: appointment.id,
      }).catch(err =>
        console.error("Failed to create in-app notification for approved booking:", err)
      );

      // Send push notification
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
 *
 * @param id - Booking request ID
 * @param instructorId - Instructor ID (for authorization)
 * @param data - Rejection data with enum reason and optional custom text
 */
async function rejectBookingRequest(
  id: string,
  instructorId: string,
  data: RejectBookingRequestData,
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

  // Validate that custom reason is provided when enum is OTHER
  if (data.rejection_reason_enum === "OTHER" && !data.rejection_reason?.trim()) {
    throw new Error(
      "Ein individueller Grund ist erforderlich, wenn 'Anderer Grund' ausgewählt wird"
    );
  }

  const updatedRequest = await client.bookingRequest.update({
    where: { id },
    data: {
      status: "REJECTED",
      rejection_reason_enum: data.rejection_reason_enum as RejectionReason,
      rejection_reason: data.rejection_reason || null,
      responded_at: new Date(),
      updated_at: new Date(),
    },
  });

  // Build rejection reason display text
  const rejectionReasonText =
    data.rejection_reason_enum === "OTHER"
      ? data.rejection_reason
      : getLocalizedRejectionReason(data.rejection_reason_enum);

  // Send push notification and create in-app notification for student
  try {
    const studentAccountId = await getAccountId("STUDENT", request.student_id, client);
    if (studentAccountId) {
      const instructorName = `${request.instructor.first_name} ${request.instructor.last_name}`;
      const lessonDate = formatDateDE(request.requested_start);

      // Create in-app notification
      createBookingRejectedNotification({
        accountId: studentAccountId,
        bookingRequestId: updatedRequest.id,
        instructorName,
        lessonDate,
        lessonTime: formatTimeDE(request.requested_start),
        rejectionReason: rejectionReasonText,
      }).catch(err =>
        console.error("Failed to create in-app notification for rejected booking:", err)
      );

      // Send push notification
      const notification = notificationTemplates.bookingRejected(instructorName, lessonDate);

      sendPushNotification(studentAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          screen: "/(student)/requests-offers?tab=requests",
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
 * Get localized rejection reason text (German)
 */
function getLocalizedRejectionReason(reasonEnum: RejectionReasonType): string {
  const reasonMap: Record<RejectionReasonType, string> = {
    NOT_AVAILABLE: "Ich bin an diesem Tag nicht verfügbar",
    CHOOSE_DIFFERENT_TIME: "Bitte wählen Sie einen anderen Zeitpunkt",
    VEHICLE_NOT_AVAILABLE: "Kein Fahrzeug verfügbar",
    OTHER_PRIORITY: "Ein anderer Termin hat Vorrang",
    STUDENT_NOT_READY: "Fahrschüler noch nicht bereit für diese Fahrstunde",
    WEATHER_CONDITIONS: "Ungünstige Wetterbedingungen erwartet",
    PERSONAL_REASONS: "Persönliche Gründe",
    OTHER: "Anderer Grund",
  };
  return reasonMap[reasonEnum] || reasonEnum;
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
 * Only counts STUDENT-initiated requests (not instructor's own lesson offers)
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
      initiated_by: "STUDENT", // Only count student requests, not own offers
      deleted_at: null,
    },
  });
}

/**
 * Create an instructor-initiated lesson offer
 * The student will need to accept or decline this offer
 */
async function createLessonOffer(
  data: CreateLessonOfferData,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;
  const messages = createServiceMessages(data.language || "en");

  // Validate that student has all required documents signed
  await validateStudentDocumentsForActivity(data.student_id, "lesson", {
    includeStudentName: true,
  });

  // Derive lesson type from product category if not provided
  let effectiveLessonType = data.lesson_type;
  if (!effectiveLessonType && data.product_id) {
    const product = await client.priceListEntryType.findUnique({
      where: { id: data.product_id },
      select: { category: true },
    });
    if (product?.category) {
      // Map product category to lesson type
      const categoryToLessonType: Record<string, string> = {
        PRACTICE: "NORMAL",
        SPECIAL_TRIP: "SPECIAL",
        THEORY: "THEORY",
        EXAM: "EXAM",
      };
      effectiveLessonType = categoryToLessonType[product.category] || "NORMAL";
    }
  }
  // Default to NORMAL if still not determined
  effectiveLessonType = effectiveLessonType || "NORMAL";

  // Check for lesson type restrictions on the requested date
  const lessonRestrictions = await getLessonTypeRestrictions(
    data.instructor_id,
    [data.requested_start],
    client
  );

  if (lessonRestrictions.length > 0) {
    const restriction = lessonRestrictions[0];
    if (restriction.blocked_lesson_types.includes(effectiveLessonType)) {
      // Use specific error message based on restriction type
      if (restriction.block_reason === "VEHICLE_UNAVAILABLE") {
        throw new Error(messages.booking.vehicleUnavailableDay());
      } else {
        // Theory only day - clear message without raw lesson type
        throw new Error(messages.booking.theoryOnlyDay());
      }
    }
  }

  // Validate vehicle requirement based on lesson type
  if (lessonTypeRequiresVehicle(effectiveLessonType) && !data.vehicle_id) {
    const translatedType = messages.booking.translateLessonType(effectiveLessonType);
    throw new Error(messages.booking.vehicleRequired(translatedType));
  }

  // Validate vehicle ownership if vehicle is specified
  if (data.vehicle_id) {
    const vehicleOwned = await checkVehicleBelongsToInstructor(
      data.vehicle_id,
      data.instructor_id,
      client
    );
    if (!vehicleOwned) {
      throw new Error(messages.booking.vehicleNotOwned());
    }

    // Check vehicle availability
    const vehicleAvailable = await isVehicleAvailable(
      data.vehicle_id,
      data.requested_start,
      data.requested_end,
      undefined,
      client
    );
    if (!vehicleAvailable) {
      throw new Error(messages.booking.vehicleAlreadyBooked());
    }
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
    throw new Error("Es gibt bereits eine ausstehende Anfrage für diesen Zeitraum");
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
    throw new Error("Es gibt bereits einen Termin für diesen Zeitraum");
  }

  // Check for appointment conflicts including student
  const conflicts = await checkAppointmentConflicts(
    {
      instructorId: data.instructor_id,
      studentId: data.student_id,
      vehicleId: data.vehicle_id,
      start: data.requested_start,
      end: data.requested_end,
    },
    client
  );

  if (conflicts.hasConflict) {
    const conflictDescriptions = conflicts.conflicts.map(c => c.description).join("; ");
    throw new Error(`Terminkonflikt: ${conflictDescriptions}`);
  }

  // Calculate expiry time: 1 hour before lesson start time
  const expiresAt = new Date(data.requested_start);
  expiresAt.setHours(expiresAt.getHours() - 1);

  // If the lesson is less than 1 hour away, set expiry to 15 minutes from now
  const now = new Date();
  const fifteenMinutesFromNow = new Date(now.getTime() + 15 * 60 * 1000);
  if (expiresAt <= now) {
    throw new Error("Fahrstundenangebote müssen mindestens 1 Stunde vor Beginn erstellt werden");
  }
  if (expiresAt <= fifteenMinutesFromNow) {
    // If less than 15 minutes until expiry, set minimum 15 minutes
    expiresAt.setTime(fifteenMinutesFromNow.getTime());
  }

  // Create the booking request with initiated_by = INSTRUCTOR
  const bookingRequest = await client.bookingRequest.create({
    data: {
      student_id: data.student_id,
      instructor_id: data.instructor_id,
      class_id: data.class_id,
      product_id: data.product_id,
      lesson_type: effectiveLessonType,
      requested_start: data.requested_start,
      requested_end: data.requested_end,
      pickup_location: data.pickup_location,
      notes: data.notes,
      price: data.price,
      vehicle_id: data.vehicle_id,
      expires_at: expiresAt,
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
    },
  });

  // Send push notification and create in-app notification for student
  try {
    const studentAccountId = await getAccountId("STUDENT", data.student_id, client);
    if (studentAccountId) {
      // Get instructor name for notification
      const instructorRecord = await client.drivingInstructor.findUnique({
        where: { id: data.instructor_id },
        select: { first_name: true, last_name: true },
      });

      if (instructorRecord) {
        const instructorName = `${instructorRecord.first_name} ${instructorRecord.last_name}`;
        const lessonDate = formatDateDE(data.requested_start);
        const lessonTime = formatTimeDE(data.requested_start);

        // Create in-app notification
        createNewLessonOfferNotification({
          accountId: studentAccountId,
          bookingRequestId: bookingRequest.id,
          instructorName,
          lessonDate,
          lessonTime,
          lessonType: data.lesson_type,
        }).catch(err =>
          console.error("Failed to create in-app notification for lesson offer:", err)
        );

        // Send push notification
        const notification = notificationTemplates.newLessonOffer(
          instructorName,
          lessonDate,
          lessonTime
        );

        sendPushNotification(studentAccountId, {
          ...notification,
          data: {
            ...notification.data,
            entityId: bookingRequest.id,
            screen: "/(student)/requests-offers?tab=offers",
          },
        }).catch(err => console.error("Failed to send push notification for lesson offer:", err));
      }
    }
  } catch (notificationError) {
    // Don't fail the request if notification fails
    console.error("Error sending lesson offer notification:", notificationError);
  }

  return bookingRequest;
}

/**
 * Accept a lesson offer (by student)
 * This converts the pending offer into an approved booking with appointment
 */
async function acceptLessonOffer(
  id: string,
  studentId: string,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;

  // Validate that student has all required documents signed
  // (Documents may have changed since the offer was created)
  await validateStudentDocumentsForActivity(studentId, "lesson");

  const request = await client.bookingRequest.findFirst({
    where: {
      id,
      student_id: studentId,
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      deleted_at: null,
    },
    include: {
      student: {
        include: {
          benefactors: true,
          branch: {
            select: {
              payment_timing: true,
            },
          },
        },
      },
      instructor: true,
      class: true,
    },
  });

  if (!request) {
    throw new Error("Angebot nicht gefunden oder nicht mehr verfügbar");
  }

  // Get payment timing setting from branch (default to IMMEDIATE if not set)
  const paymentTiming = request.student.branch?.payment_timing || PaymentTiming.IMMEDIATE;

  // Check if offer has expired
  if (request.expires_at && new Date() > request.expires_at) {
    throw new Error("Dieses Angebot ist bereits abgelaufen");
  }

  // Check for any conflicts that may have arisen since the offer was created
  const conflicts = await checkAppointmentConflicts(
    {
      instructorId: request.instructor_id,
      studentId: request.student_id,
      vehicleId: request.vehicle_id || undefined,
      start: request.requested_start,
      end: request.requested_end,
    },
    client
  );

  if (conflicts.hasConflict) {
    const conflictDescriptions = conflicts.conflicts.map(c => c.description).join("; ");
    throw new Error(`Terminkonflikt: ${conflictDescriptions}`);
  }

  // Create the training appointment
  // Note: pickup_location is not in TrainingAppointment model, so we combine it with notes
  const combinedNotes = request.pickup_location
    ? `Abholort: ${request.pickup_location}${request.notes ? `\n${request.notes}` : ""}`
    : request.notes;

  // Calculate hours for charging based on appointment duration
  const start =
    typeof request.requested_start === "string"
      ? parseISO(request.requested_start)
      : request.requested_start;
  const end =
    typeof request.requested_end === "string"
      ? parseISO(request.requested_end)
      : request.requested_end;
  const durationMinutes = differenceInMinutes(end, start);

  // Get training hours config to calculate units
  const trainingHour = await client.trainingHours.findFirst({
    where: {
      class_id: request.class_id,
      product_id: request.product_id,
    },
  });

  // Default to 45 minutes per unit if not configured
  const minsPerHour = trainingHour?.mins_per_hour || 45;
  const hours = durationMinutes / minsPerHour;
  const priceValue = request.price || new Prisma.Decimal(0);

  // Charge student/benefactor if payment timing is IMMEDIATE
  let payerStudentId: string | null = null;
  let payerBenefactorId: string | null = null;
  let isCharged = false;

  if (paymentTiming === PaymentTiming.IMMEDIATE && priceValue.greaterThan(0)) {
    const payerInfo = await chargeStudentOrBenefactorOnCreate(
      client,
      request.student,
      request.student.benefactors,
      priceValue,
      hours
    );
    payerStudentId = payerInfo.payer_student_id;
    payerBenefactorId = payerInfo.payer_benefactor_id;
    isCharged = true;
  } else if (paymentTiming === PaymentTiming.DEFERRED) {
    // For deferred payments, just record who will be charged later
    if (request.student.benefactors.length > 0) {
      payerBenefactorId = request.student.benefactors[0].id;
    } else {
      payerStudentId = request.student_id;
    }
    isCharged = false;
  }

  const appointment = await client.trainingAppointment.create({
    data: {
      type: request.lesson_type,
      start: request.requested_start,
      end: request.requested_end,
      student_id: request.student_id,
      instructor_id: request.instructor_id,
      class_id: request.class_id,
      vehicle_id: request.vehicle_id,
      product_id: request.product_id,
      price: request.price,
      notes: combinedNotes,
      status: "PLANNED",
      payment_timing: paymentTiming,
      is_charged: isCharged,
      payer_student_id: payerStudentId,
      payer_benefactor_id: payerBenefactorId,
    },
  });

  // Update the booking request to approved
  const updatedRequest = await client.bookingRequest.update({
    where: { id },
    data: {
      status: "APPROVED",
      responded_at: new Date(),
      appointment_id: appointment.id,
      updated_at: new Date(),
    },
  });

  // Send push notification and create in-app notification for instructor
  try {
    const instructorAccountId = await getAccountId("INSTRUCTOR", request.instructor_id, client);
    if (instructorAccountId) {
      const studentName = `${request.student.first_name} ${request.student.last_name}`;
      const lessonDate = formatDateDE(request.requested_start);
      const lessonTime = formatTimeDE(request.requested_start);

      // Create in-app notification
      createLessonOfferAcceptedNotification({
        accountId: instructorAccountId,
        bookingRequestId: updatedRequest.id,
        studentName,
        lessonDate,
        lessonTime,
        appointmentId: appointment.id,
      }).catch(err =>
        console.error("Failed to create in-app notification for accepted offer:", err)
      );

      // Send push notification
      const notification = notificationTemplates.lessonOfferAccepted(
        studentName,
        lessonDate,
        lessonTime
      );

      sendPushNotification(instructorAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          appointmentId: appointment.id,
          screen: "/(instructor)/lessons",
        },
      }).catch(err => console.error("Failed to send push notification for accepted offer:", err));
    }
  } catch (notificationError) {
    console.error("Error sending offer accepted notification:", notificationError);
  }

  return updatedRequest;
}

/**
 * Decline a lesson offer (by student)
 */
async function declineLessonOffer(
  id: string,
  studentId: string,
  reason?: string,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;

  const request = await client.bookingRequest.findFirst({
    where: {
      id,
      student_id: studentId,
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      deleted_at: null,
    },
    include: {
      student: true,
      instructor: true,
    },
  });

  if (!request) {
    throw new Error("Angebot nicht gefunden oder nicht mehr verfügbar");
  }

  // Update the booking request to rejected (student declined)
  const updatedRequest = await client.bookingRequest.update({
    where: { id },
    data: {
      status: "REJECTED",
      rejection_reason: reason || "Vom Fahrschüler abgelehnt",
      responded_at: new Date(),
      updated_at: new Date(),
    },
  });

  // Send push notification and create in-app notification for instructor
  try {
    const instructorAccountId = await getAccountId("INSTRUCTOR", request.instructor_id, client);
    if (instructorAccountId) {
      const studentName = `${request.student.first_name} ${request.student.last_name}`;
      const lessonDate = formatDateDE(request.requested_start);
      const lessonTime = formatTimeDE(request.requested_start);

      // Create in-app notification
      createLessonOfferDeclinedNotification({
        accountId: instructorAccountId,
        bookingRequestId: updatedRequest.id,
        studentName,
        lessonDate,
        lessonTime,
      }).catch(err =>
        console.error("Failed to create in-app notification for declined offer:", err)
      );

      // Send push notification
      const notification = notificationTemplates.lessonOfferDeclined(studentName, lessonDate);

      sendPushNotification(instructorAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          screen: "/(instructor)/lessons/new",
        },
      }).catch(err => console.error("Failed to send push notification for declined offer:", err));
    }
  } catch (notificationError) {
    console.error("Error sending offer declined notification:", notificationError);
  }

  return updatedRequest;
}

/**
 * Withdraw a lesson offer (Instructor cancels their own offer)
 * Only pending offers can be withdrawn
 */
async function withdrawLessonOffer(
  id: string,
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;

  const request = await client.bookingRequest.findFirst({
    where: {
      id,
      instructor_id: instructorId,
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      deleted_at: null,
    },
    include: {
      student: true,
      instructor: true,
    },
  });

  if (!request) {
    throw new Error("Angebot nicht gefunden oder nicht mehr verfügbar");
  }

  // Update the booking request to cancelled (instructor withdrew)
  const updatedRequest = await client.bookingRequest.update({
    where: { id },
    data: {
      status: "CANCELLED",
      rejection_reason: "Vom Fahrlehrer zurückgezogen",
      responded_at: new Date(),
      updated_at: new Date(),
    },
  });

  // Send push notification and create in-app notification for student
  try {
    const studentAccountId = await getAccountId("STUDENT", request.student_id, client);
    if (studentAccountId) {
      const instructorName = `${request.instructor.first_name} ${request.instructor.last_name}`;
      const lessonDate = formatDateDE(request.requested_start);
      const lessonTime = formatTimeDE(request.requested_start);

      // Create in-app notification
      createLessonOfferWithdrawnNotification({
        accountId: studentAccountId,
        bookingRequestId: updatedRequest.id,
        instructorName,
        lessonDate,
        lessonTime,
      }).catch(err =>
        console.error("Failed to create in-app notification for withdrawn offer:", err)
      );

      // Send push notification
      const notification = notificationTemplates.lessonOfferWithdrawn(instructorName, lessonDate);

      sendPushNotification(studentAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          screen: "/(student)/requests-offers?tab=offers",
        },
      }).catch(err => console.error("Failed to send push notification for withdrawn offer:", err));
    }
  } catch (notificationError) {
    console.error("Error sending offer withdrawn notification:", notificationError);
  }

  return updatedRequest;
}

/**
 * Get pending lesson offers for a student
 */
async function getStudentLessonOffers(
  studentId: string,
  tx?: Prisma.TransactionClient
): Promise<{ data: BookingRequestWithRelations[]; count: number }> {
  const client = tx || prisma;

  const where: Prisma.BookingRequestWhereInput = {
    student_id: studentId,
    status: "PENDING",
    initiated_by: "INSTRUCTOR",
    deleted_at: null,
    // Only show non-expired offers
    expires_at: { gt: new Date() },
  };

  const [data, count] = await Promise.all([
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
            image: { select: { url: true } },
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
      orderBy: { requested_start: "asc" },
    }),
    client.bookingRequest.count({ where }),
  ]);

  return { data: data as BookingRequestWithRelations[], count };
}

/**
 * Get pending lesson offers count for a student
 */
async function getStudentLessonOffersCount(
  studentId: string,
  tx?: Prisma.TransactionClient
): Promise<number> {
  const client = tx || prisma;

  return client.bookingRequest.count({
    where: {
      student_id: studentId,
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      deleted_at: null,
      // Only count non-expired offers
      expires_at: { gt: new Date() },
    },
  });
}

/**
 * Get lesson offers sent by an instructor (instructor-initiated)
 * Shows all statuses: pending, approved (accepted), rejected (declined), expired
 */
async function getInstructorLessonOffers(
  instructorId: string,
  filters: {
    status?: BookingRequestStatus | BookingRequestStatus[];
  } = {},
  tx?: Prisma.TransactionClient
): Promise<{ data: BookingRequestWithRelations[]; total: number; counts: Record<string, number> }> {
  const client = tx || prisma;

  // Build where clause
  const baseWhere: Prisma.BookingRequestWhereInput = {
    instructor_id: instructorId,
    initiated_by: "INSTRUCTOR",
    deleted_at: null,
  };

  // Add status filter if provided
  const where: Prisma.BookingRequestWhereInput = {
    ...baseWhere,
    ...(filters.status && {
      status: Array.isArray(filters.status) ? { in: filters.status } : filters.status,
    }),
  };

  // Get data and counts in parallel
  const [data, total, pendingCount, approvedCount, rejectedCount, expiredCount] = await Promise.all(
    [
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
              image: { select: { url: true } },
            },
          },
          class: {
            select: { id: true, name: true },
          },
          vehicle: {
            select: { id: true, name: true, brand: true, model: true, license_plate: true },
          },
          product: {
            select: { id: true, name: true, category: true },
          },
        },
        orderBy: { requested_start: "desc" },
      }),
      client.bookingRequest.count({ where }),
      client.bookingRequest.count({ where: { ...baseWhere, status: "PENDING" } }),
      client.bookingRequest.count({ where: { ...baseWhere, status: "APPROVED" } }),
      client.bookingRequest.count({ where: { ...baseWhere, status: "REJECTED" } }),
      client.bookingRequest.count({ where: { ...baseWhere, status: "EXPIRED" } }),
    ]
  );

  return {
    data: data as BookingRequestWithRelations[],
    total,
    counts: {
      pending: pendingCount,
      approved: approvedCount,
      rejected: rejectedCount,
      expired: expiredCount,
    },
  };
}

// ============================================================================
// Reschedule Request Functions
// ============================================================================

// Type for creating a reschedule request
export interface CreateRescheduleRequestData {
  appointment_id: string;
  proposed_start: Date;
  proposed_end: Date;
  notes?: string;
  language?: string;
}

// Type for reschedule request with relations
export type RescheduleRequestWithRelations = BookingRequest & {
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
    image?: { url: string } | null;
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
  original_appointment?: {
    id: string;
    type: string;
    start: Date;
    end: Date;
    status: string;
  } | null;
};

/**
 * Create a reschedule request (instructor action)
 * Creates a pending request for the student to approve/reject
 */
async function createRescheduleRequest(
  instructorId: string,
  data: CreateRescheduleRequestData,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;
  const messages = createServiceMessages(data.language || "de");

  // Get the original appointment
  const appointment = await client.trainingAppointment.findFirst({
    where: {
      id: data.appointment_id,
      instructor_id: instructorId,
      deleted_at: null,
    },
    include: {
      student: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
      class: true,
      product: true,
    },
  });

  if (!appointment) {
    throw new Error(messages.booking.appointmentNotFound());
  }

  // Validate appointment status - can only reschedule PLANNED appointments
  if (appointment.status !== "PLANNED") {
    throw new Error(messages.booking.cannotRescheduleStatus(appointment.status));
  }

  // Validate not rescheduling to the past
  if (data.proposed_start < new Date()) {
    throw new Error(messages.booking.cannotRescheduleToPast());
  }

  // Validate the original appointment hasn't started yet
  if (appointment.start < new Date()) {
    throw new Error(messages.booking.appointmentAlreadyStarted());
  }

  // Check if there's already a pending reschedule request for this appointment
  const existingRequest = await client.bookingRequest.findFirst({
    where: {
      is_reschedule: true,
      original_appointment_id: data.appointment_id,
      status: "PENDING",
      deleted_at: null,
    },
  });

  if (existingRequest) {
    throw new Error(messages.booking.rescheduleRequestExists());
  }

  // Check for conflicts at the new time
  const conflicts = await checkAppointmentConflicts(
    {
      instructorId: instructorId,
      studentId: appointment.student_id,
      vehicleId: appointment.vehicle_id || undefined,
      start: data.proposed_start,
      end: data.proposed_end,
      excludeAppointmentId: appointment.id, // Exclude the original appointment
    },
    client
  );

  if (conflicts.hasConflict) {
    const conflictDescriptions = conflicts.conflicts.map(c => c.description).join("; ");
    throw new Error(`${messages.booking.conflictError()}: ${conflictDescriptions}`);
  }

  // Calculate expiry time: 24 hours from now
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + 24);

  // Create the reschedule request
  const rescheduleRequest = await client.bookingRequest.create({
    data: {
      student_id: appointment.student_id,
      instructor_id: instructorId,
      class_id: appointment.class_id,
      product_id: appointment.product_id,
      lesson_type: appointment.type,
      requested_start: data.proposed_start,
      requested_end: data.proposed_end,
      notes: data.notes,
      price: appointment.price || 0,
      expires_at: expiresAt,
      status: "PENDING",
      initiated_by: "INSTRUCTOR",
      // Reschedule-specific fields
      is_reschedule: true,
      original_appointment_id: appointment.id,
      original_start: appointment.start,
      original_end: appointment.end,
      // Copy vehicle if present
      vehicle_id: appointment.vehicle_id,
    },
  });

  // Send notification to student
  try {
    const studentAccountId = await getAccountId("STUDENT", appointment.student_id, client);
    if (studentAccountId) {
      const instructorName = `${appointment.instructor?.first_name} ${appointment.instructor?.last_name}`;
      const originalDate = formatDateDE(appointment.start);
      const originalTime = formatTimeDE(appointment.start);
      const proposedDate = formatDateDE(data.proposed_start);
      const proposedTime = formatTimeDE(data.proposed_start);

      // Create in-app notification
      createRescheduleRequestNotification({
        accountId: studentAccountId,
        bookingRequestId: rescheduleRequest.id,
        instructorName,
        originalDate,
        originalTime,
        proposedDate,
        proposedTime,
        lessonDate: proposedDate,
        lessonTime: proposedTime,
        lessonType: appointment.type,
      }).catch(err =>
        console.error("Failed to create in-app notification for reschedule request:", err)
      );

      // Send push notification
      const notification = notificationTemplates.rescheduleRequest(
        instructorName,
        originalDate,
        originalTime,
        proposedDate,
        proposedTime
      );

      sendPushNotification(studentAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: rescheduleRequest.id,
          screen: "/(student)/requests-offers?tab=reschedules",
        },
      }).catch(err =>
        console.error("Failed to send push notification for reschedule request:", err)
      );
    }
  } catch (notificationError) {
    console.error("Error sending reschedule request notification:", notificationError);
  }

  return rescheduleRequest;
}

/**
 * Approve a reschedule request (student action)
 * Updates the original appointment with new times
 */
async function approveRescheduleRequest(
  requestId: string,
  studentId: string,
  language: string = "de",
  tx?: Prisma.TransactionClient
): Promise<{ request: BookingRequest; appointment: unknown }> {
  const client = tx || prisma;
  const messages = createServiceMessages(language);

  const request = await client.bookingRequest.findFirst({
    where: {
      id: requestId,
      student_id: studentId,
      is_reschedule: true,
      status: "PENDING",
      deleted_at: null,
    },
    include: {
      student: {
        select: { first_name: true, last_name: true },
      },
      instructor: {
        select: { first_name: true, last_name: true },
      },
      original_appointment: true,
    },
  });

  if (!request) {
    throw new Error(messages.booking.rescheduleNotFound());
  }

  // Check if request has expired
  if (request.expires_at && new Date() > request.expires_at) {
    throw new Error(messages.booking.rescheduleExpired());
  }

  // Verify original appointment still exists and is valid
  if (!request.original_appointment) {
    throw new Error(messages.booking.originalAppointmentNotFound());
  }

  if (request.original_appointment.status !== "PLANNED") {
    throw new Error(messages.booking.cannotRescheduleStatus(request.original_appointment.status));
  }

  // Check for any conflicts that may have arisen since the request was created
  const conflicts = await checkAppointmentConflicts(
    {
      instructorId: request.instructor_id,
      studentId: request.student_id,
      vehicleId: request.vehicle_id || undefined,
      start: request.requested_start,
      end: request.requested_end,
      excludeAppointmentId: request.original_appointment_id!,
    },
    client
  );

  if (conflicts.hasConflict) {
    const conflictDescriptions = conflicts.conflicts.map(c => c.description).join("; ");
    throw new Error(`${messages.booking.conflictError()}: ${conflictDescriptions}`);
  }

  // Update the original appointment with new times
  const updatedAppointment = await client.trainingAppointment.update({
    where: { id: request.original_appointment_id! },
    data: {
      start: request.requested_start,
      end: request.requested_end,
      notes: request.notes
        ? `${request.original_appointment.notes || ""}\nVerschiebung: ${request.notes}`.trim()
        : request.original_appointment.notes,
      updated_at: new Date(),
    },
  });

  // Update the reschedule request status
  const updatedRequest = await client.bookingRequest.update({
    where: { id: requestId },
    data: {
      status: "APPROVED",
      responded_at: new Date(),
      updated_at: new Date(),
    },
  });

  // Send notification to instructor
  try {
    const instructorAccountId = await getAccountId("INSTRUCTOR", request.instructor_id, client);
    if (instructorAccountId) {
      const studentName = `${request.student.first_name} ${request.student.last_name}`;
      const originalDate = formatDateDE(request.original_start!);
      const originalTime = formatTimeDE(request.original_start!);
      const proposedDate = formatDateDE(request.requested_start);
      const proposedTime = formatTimeDE(request.requested_start);

      // Create in-app notification
      createRescheduleApprovedNotification({
        accountId: instructorAccountId,
        bookingRequestId: updatedRequest.id,
        studentName,
        originalDate,
        originalTime,
        proposedDate,
        proposedTime,
        lessonDate: proposedDate,
        lessonTime: proposedTime,
        appointmentId: updatedAppointment.id,
      }).catch(err =>
        console.error("Failed to create in-app notification for reschedule approved:", err)
      );

      // Send push notification
      const notification = notificationTemplates.rescheduleApproved(
        studentName,
        proposedDate,
        proposedTime
      );

      sendPushNotification(instructorAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          appointmentId: updatedAppointment.id,
          screen: "/(instructor)/lessons",
        },
      }).catch(err =>
        console.error("Failed to send push notification for reschedule approved:", err)
      );
    }
  } catch (notificationError) {
    console.error("Error sending reschedule approved notification:", notificationError);
  }

  return { request: updatedRequest, appointment: updatedAppointment };
}

/**
 * Reject a reschedule request (student action)
 * Keeps the original appointment times
 */
async function rejectRescheduleRequest(
  requestId: string,
  studentId: string,
  data: { rejection_reason?: string } = {},
  language: string = "de",
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;
  const messages = createServiceMessages(language);

  const request = await client.bookingRequest.findFirst({
    where: {
      id: requestId,
      student_id: studentId,
      is_reschedule: true,
      status: "PENDING",
      deleted_at: null,
    },
    include: {
      student: {
        select: { first_name: true, last_name: true },
      },
    },
  });

  if (!request) {
    throw new Error(messages.booking.rescheduleNotFound());
  }

  // Update the reschedule request status
  const updatedRequest = await client.bookingRequest.update({
    where: { id: requestId },
    data: {
      status: "REJECTED",
      rejection_reason: data.rejection_reason || "Vom Fahrschüler abgelehnt",
      responded_at: new Date(),
      updated_at: new Date(),
    },
  });

  // Send notification to instructor
  try {
    const instructorAccountId = await getAccountId("INSTRUCTOR", request.instructor_id, client);
    if (instructorAccountId) {
      const studentName = `${request.student.first_name} ${request.student.last_name}`;
      const originalDate = formatDateDE(request.original_start!);
      const originalTime = formatTimeDE(request.original_start!);
      const proposedDate = formatDateDE(request.requested_start);
      const proposedTime = formatTimeDE(request.requested_start);

      // Create in-app notification
      createRescheduleRejectedNotification({
        accountId: instructorAccountId,
        bookingRequestId: updatedRequest.id,
        studentName,
        originalDate,
        originalTime,
        proposedDate,
        proposedTime,
        lessonDate: originalDate,
        lessonTime: originalTime,
        rejectionReason: data.rejection_reason,
      }).catch(err =>
        console.error("Failed to create in-app notification for reschedule rejected:", err)
      );

      // Send push notification
      const notification = notificationTemplates.rescheduleRejected(
        studentName,
        originalDate,
        originalTime
      );

      sendPushNotification(instructorAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          screen: "/(instructor)/lessons",
        },
      }).catch(err =>
        console.error("Failed to send push notification for reschedule rejected:", err)
      );
    }
  } catch (notificationError) {
    console.error("Error sending reschedule rejected notification:", notificationError);
  }

  return updatedRequest;
}

/**
 * Withdraw a reschedule request (instructor action)
 * Instructor cancels their own reschedule request
 */
async function withdrawRescheduleRequest(
  requestId: string,
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;

  const request = await client.bookingRequest.findFirst({
    where: {
      id: requestId,
      instructor_id: instructorId,
      is_reschedule: true,
      status: "PENDING",
      deleted_at: null,
    },
    include: {
      student: {
        select: { first_name: true, last_name: true },
      },
      instructor: {
        select: { first_name: true, last_name: true },
      },
    },
  });

  if (!request) {
    throw new Error("Verschiebungsanfrage nicht gefunden oder nicht mehr verfügbar");
  }

  // Update the reschedule request status
  const updatedRequest = await client.bookingRequest.update({
    where: { id: requestId },
    data: {
      status: "CANCELLED",
      rejection_reason: "Vom Fahrlehrer zurückgezogen",
      responded_at: new Date(),
      updated_at: new Date(),
    },
  });

  // Send notification to student
  try {
    const studentAccountId = await getAccountId("STUDENT", request.student_id, client);
    if (studentAccountId) {
      const instructorName = `${request.instructor.first_name} ${request.instructor.last_name}`;
      const originalDate = formatDateDE(request.original_start!);
      const originalTime = formatTimeDE(request.original_start!);
      const proposedDate = formatDateDE(request.requested_start);
      const proposedTime = formatTimeDE(request.requested_start);

      // Create in-app notification
      createRescheduleWithdrawnNotification({
        accountId: studentAccountId,
        bookingRequestId: updatedRequest.id,
        instructorName,
        originalDate,
        originalTime,
        proposedDate,
        proposedTime,
        lessonDate: originalDate,
        lessonTime: originalTime,
      }).catch(err =>
        console.error("Failed to create in-app notification for reschedule withdrawn:", err)
      );

      // Send push notification
      const notification = notificationTemplates.rescheduleWithdrawn(
        instructorName,
        originalDate,
        originalTime
      );

      sendPushNotification(studentAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          screen: "/(student)/lessons",
        },
      }).catch(err =>
        console.error("Failed to send push notification for reschedule withdrawn:", err)
      );
    }
  } catch (notificationError) {
    console.error("Error sending reschedule withdrawn notification:", notificationError);
  }

  return updatedRequest;
}

/**
 * Get pending reschedule requests for a student
 */
async function getStudentRescheduleRequests(
  studentId: string,
  tx?: Prisma.TransactionClient
): Promise<{ data: RescheduleRequestWithRelations[]; count: number }> {
  const client = tx || prisma;

  const where: Prisma.BookingRequestWhereInput = {
    student_id: studentId,
    is_reschedule: true,
    status: "PENDING",
    deleted_at: null,
    // Only show non-expired requests
    expires_at: { gt: new Date() },
  };

  const [data, count] = await Promise.all([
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
            image: { select: { url: true } },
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
        original_appointment: {
          select: {
            id: true,
            type: true,
            start: true,
            end: true,
            status: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
    }),
    client.bookingRequest.count({ where }),
  ]);

  return { data: data as RescheduleRequestWithRelations[], count };
}

/**
 * Get pending reschedule requests count for a student
 */
async function getStudentRescheduleRequestsCount(
  studentId: string,
  tx?: Prisma.TransactionClient
): Promise<number> {
  const client = tx || prisma;

  return client.bookingRequest.count({
    where: {
      student_id: studentId,
      is_reschedule: true,
      status: "PENDING",
      deleted_at: null,
      // Only count non-expired requests
      expires_at: { gt: new Date() },
    },
  });
}

/**
 * Get reschedule requests created by an instructor (to track status)
 * Shows all reschedule requests initiated by the instructor
 */
async function getInstructorRescheduleRequests(
  instructorId: string,
  status?: "PENDING" | "APPROVED" | "REJECTED" | "all",
  tx?: Prisma.TransactionClient
): Promise<{ data: RescheduleRequestWithRelations[]; count: number }> {
  const client = tx || prisma;

  const where: Prisma.BookingRequestWhereInput = {
    instructor_id: instructorId,
    initiated_by: "INSTRUCTOR",
    is_reschedule: true,
    deleted_at: null,
  };

  // Filter by status if specified (all includes all statuses)
  if (status && status !== "all") {
    where.status = status;
    // For pending, only show non-expired
    if (status === "PENDING") {
      where.expires_at = { gt: new Date() };
    }
  }

  const [data, count] = await Promise.all([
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
            image: { select: { url: true } },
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
        original_appointment: {
          select: {
            id: true,
            type: true,
            start: true,
            end: true,
            status: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
    }),
    client.bookingRequest.count({ where }),
  ]);

  return { data: data as RescheduleRequestWithRelations[], count };
}

/**
 * Get reschedule requests count for an instructor
 */
async function getInstructorRescheduleRequestsCount(
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<number> {
  const client = tx || prisma;

  return client.bookingRequest.count({
    where: {
      instructor_id: instructorId,
      initiated_by: "INSTRUCTOR",
      is_reschedule: true,
      status: "PENDING",
      deleted_at: null,
      expires_at: { gt: new Date() },
    },
  });
}

// ============================================================================
// Student-Initiated Reschedule Request Functions
// ============================================================================

// Type for creating a student-initiated reschedule request
export interface CreateStudentRescheduleRequestData {
  appointment_id: string;
  proposed_start: Date;
  proposed_end: Date;
  notes?: string;
  language?: string;
}

/**
 * Create a student-initiated reschedule request
 * The instructor will need to approve or reject this request
 */
async function createStudentRescheduleRequest(
  studentId: string,
  data: CreateStudentRescheduleRequestData,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;
  const messages = createServiceMessages(data.language || "de");

  // Get the original appointment
  const appointment = await client.trainingAppointment.findFirst({
    where: {
      id: data.appointment_id,
      student_id: studentId,
      deleted_at: null,
    },
    include: {
      student: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
      class: true,
      product: true,
    },
  });

  if (!appointment) {
    throw new Error(messages.booking.appointmentNotFound());
  }

  // Validate appointment status - can only reschedule PLANNED appointments
  if (appointment.status !== "PLANNED") {
    throw new Error(messages.booking.cannotRescheduleStatus(appointment.status));
  }

  // Validate not rescheduling to the past
  if (data.proposed_start < new Date()) {
    throw new Error(messages.booking.cannotRescheduleToPast());
  }

  // Validate the original appointment hasn't started yet
  if (appointment.start < new Date()) {
    throw new Error(messages.booking.appointmentAlreadyStarted());
  }

  // Check if there's already a pending reschedule request for this appointment
  const existingRequest = await client.bookingRequest.findFirst({
    where: {
      is_reschedule: true,
      original_appointment_id: data.appointment_id,
      status: "PENDING",
      deleted_at: null,
    },
  });

  if (existingRequest) {
    throw new Error(messages.booking.rescheduleRequestExists());
  }

  // Check for conflicts at the new time
  const conflicts = await checkAppointmentConflicts(
    {
      instructorId: appointment.instructor_id,
      studentId: studentId,
      vehicleId: appointment.vehicle_id || undefined,
      start: data.proposed_start,
      end: data.proposed_end,
      excludeAppointmentId: appointment.id, // Exclude the original appointment
    },
    client
  );

  if (conflicts.hasConflict) {
    const conflictDescriptions = conflicts.conflicts.map(c => c.description).join("; ");
    throw new Error(`${messages.booking.conflictError()}: ${conflictDescriptions}`);
  }

  // Calculate expiry time: 24 hours from now
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + 24);

  // Create the reschedule request
  const rescheduleRequest = await client.bookingRequest.create({
    data: {
      student_id: studentId,
      instructor_id: appointment.instructor_id,
      class_id: appointment.class_id,
      product_id: appointment.product_id,
      lesson_type: appointment.type,
      requested_start: data.proposed_start,
      requested_end: data.proposed_end,
      notes: data.notes,
      price: appointment.price || 0,
      expires_at: expiresAt,
      status: "PENDING",
      initiated_by: "STUDENT", // Student initiated!
      // Reschedule-specific fields
      is_reschedule: true,
      original_appointment_id: appointment.id,
      original_start: appointment.start,
      original_end: appointment.end,
      // Copy vehicle if present
      vehicle_id: appointment.vehicle_id,
    },
  });

  // Send notification to instructor
  try {
    const instructorAccountId = await getAccountId("INSTRUCTOR", appointment.instructor_id, client);
    if (instructorAccountId) {
      const studentName = `${appointment.student?.first_name} ${appointment.student?.last_name}`;
      const originalDate = formatDateDE(appointment.start);
      const originalTime = formatTimeDE(appointment.start);
      const proposedDate = formatDateDE(data.proposed_start);
      const proposedTime = formatTimeDE(data.proposed_start);

      // Create in-app notification
      createStudentRescheduleRequestNotification({
        accountId: instructorAccountId,
        bookingRequestId: rescheduleRequest.id,
        studentName,
        originalDate,
        originalTime,
        proposedDate,
        proposedTime,
        lessonDate: proposedDate,
        lessonTime: proposedTime,
        lessonType: appointment.type,
      }).catch(err =>
        console.error("Failed to create in-app notification for student reschedule request:", err)
      );

      // Send push notification
      const notification = notificationTemplates.studentRescheduleRequest(
        studentName,
        originalDate,
        originalTime,
        proposedDate,
        proposedTime
      );

      sendPushNotification(instructorAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: rescheduleRequest.id,
          screen: "/(instructor)/requests-offers?tab=reschedules",
        },
      }).catch(err =>
        console.error("Failed to send push notification for student reschedule request:", err)
      );
    }
  } catch (notificationError) {
    console.error("Error sending student reschedule request notification:", notificationError);
  }

  return rescheduleRequest;
}

/**
 * Approve a student's reschedule request (instructor action)
 * Updates the original appointment with new times
 */
async function approveStudentRescheduleRequest(
  requestId: string,
  instructorId: string,
  language: string = "de",
  tx?: Prisma.TransactionClient
): Promise<{ request: BookingRequest; appointment: unknown }> {
  const client = tx || prisma;
  const messages = createServiceMessages(language);

  const request = await client.bookingRequest.findFirst({
    where: {
      id: requestId,
      instructor_id: instructorId,
      initiated_by: "STUDENT",
      is_reschedule: true,
      status: "PENDING",
      deleted_at: null,
    },
    include: {
      student: {
        select: { first_name: true, last_name: true },
      },
      instructor: {
        select: { first_name: true, last_name: true },
      },
      original_appointment: true,
    },
  });

  if (!request) {
    throw new Error(messages.booking.rescheduleNotFound());
  }

  // Check if request has expired
  if (request.expires_at && new Date() > request.expires_at) {
    throw new Error(messages.booking.rescheduleExpired());
  }

  // Verify original appointment still exists and is valid
  if (!request.original_appointment) {
    throw new Error(messages.booking.originalAppointmentNotFound());
  }

  if (request.original_appointment.status !== "PLANNED") {
    throw new Error(messages.booking.cannotRescheduleStatus(request.original_appointment.status));
  }

  // Check for any conflicts that may have arisen since the request was created
  const conflicts = await checkAppointmentConflicts(
    {
      instructorId: request.instructor_id,
      studentId: request.student_id,
      vehicleId: request.vehicle_id || undefined,
      start: request.requested_start,
      end: request.requested_end,
      excludeAppointmentId: request.original_appointment_id!,
    },
    client
  );

  if (conflicts.hasConflict) {
    const conflictDescriptions = conflicts.conflicts.map(c => c.description).join("; ");
    throw new Error(`${messages.booking.conflictError()}: ${conflictDescriptions}`);
  }

  // Update the original appointment with new times
  const updatedAppointment = await client.trainingAppointment.update({
    where: { id: request.original_appointment_id! },
    data: {
      start: request.requested_start,
      end: request.requested_end,
      notes: request.notes
        ? `${request.original_appointment.notes || ""}\nVerschiebung: ${request.notes}`.trim()
        : request.original_appointment.notes,
      updated_at: new Date(),
    },
  });

  // Update the reschedule request status
  const updatedRequest = await client.bookingRequest.update({
    where: { id: requestId },
    data: {
      status: "APPROVED",
      responded_at: new Date(),
      updated_at: new Date(),
    },
  });

  // Send notification to student
  try {
    const studentAccountId = await getAccountId("STUDENT", request.student_id, client);
    if (studentAccountId) {
      const instructorName = `${request.instructor.first_name} ${request.instructor.last_name}`;
      const originalDate = formatDateDE(request.original_start!);
      const originalTime = formatTimeDE(request.original_start!);
      const proposedDate = formatDateDE(request.requested_start);
      const proposedTime = formatTimeDE(request.requested_start);

      // Create in-app notification
      createStudentRescheduleApprovedNotification({
        accountId: studentAccountId,
        bookingRequestId: updatedRequest.id,
        instructorName,
        originalDate,
        originalTime,
        proposedDate,
        proposedTime,
        lessonDate: proposedDate,
        lessonTime: proposedTime,
        appointmentId: updatedAppointment.id,
      }).catch(err =>
        console.error("Failed to create in-app notification for student reschedule approved:", err)
      );

      // Send push notification
      const notification = notificationTemplates.studentRescheduleApproved(
        instructorName,
        proposedDate,
        proposedTime
      );

      sendPushNotification(studentAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          appointmentId: updatedAppointment.id,
          screen: "/(student)/lessons",
        },
      }).catch(err =>
        console.error("Failed to send push notification for student reschedule approved:", err)
      );
    }
  } catch (notificationError) {
    console.error("Error sending student reschedule approved notification:", notificationError);
  }

  return { request: updatedRequest, appointment: updatedAppointment };
}

/**
 * Reject a student's reschedule request (instructor action)
 * Keeps the original appointment times
 */
async function rejectStudentRescheduleRequest(
  requestId: string,
  instructorId: string,
  data: { rejection_reason?: string } = {},
  language: string = "de",
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;
  const messages = createServiceMessages(language);

  const request = await client.bookingRequest.findFirst({
    where: {
      id: requestId,
      instructor_id: instructorId,
      initiated_by: "STUDENT",
      is_reschedule: true,
      status: "PENDING",
      deleted_at: null,
    },
    include: {
      student: {
        select: { first_name: true, last_name: true },
      },
      instructor: {
        select: { first_name: true, last_name: true },
      },
    },
  });

  if (!request) {
    throw new Error(messages.booking.rescheduleNotFound());
  }

  // Update the reschedule request status
  const updatedRequest = await client.bookingRequest.update({
    where: { id: requestId },
    data: {
      status: "REJECTED",
      rejection_reason: data.rejection_reason || "Vom Fahrlehrer abgelehnt",
      responded_at: new Date(),
      updated_at: new Date(),
    },
  });

  // Send notification to student
  try {
    const studentAccountId = await getAccountId("STUDENT", request.student_id, client);
    if (studentAccountId) {
      const instructorName = `${request.instructor.first_name} ${request.instructor.last_name}`;
      const originalDate = formatDateDE(request.original_start!);
      const originalTime = formatTimeDE(request.original_start!);
      const proposedDate = formatDateDE(request.requested_start);
      const proposedTime = formatTimeDE(request.requested_start);

      // Create in-app notification
      createStudentRescheduleRejectedNotification({
        accountId: studentAccountId,
        bookingRequestId: updatedRequest.id,
        instructorName,
        originalDate,
        originalTime,
        proposedDate,
        proposedTime,
        lessonDate: originalDate,
        lessonTime: originalTime,
        rejectionReason: data.rejection_reason,
      }).catch(err =>
        console.error("Failed to create in-app notification for student reschedule rejected:", err)
      );

      // Send push notification
      const notification = notificationTemplates.studentRescheduleRejected(
        instructorName,
        originalDate,
        originalTime
      );

      sendPushNotification(studentAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          screen: "/(student)/lessons",
        },
      }).catch(err =>
        console.error("Failed to send push notification for student reschedule rejected:", err)
      );
    }
  } catch (notificationError) {
    console.error("Error sending student reschedule rejected notification:", notificationError);
  }

  return updatedRequest;
}

/**
 * Withdraw a student reschedule request (student action)
 * Student cancels their own reschedule request
 */
async function withdrawStudentRescheduleRequest(
  requestId: string,
  studentId: string,
  tx?: Prisma.TransactionClient
): Promise<BookingRequest> {
  const client = tx || prisma;

  const request = await client.bookingRequest.findFirst({
    where: {
      id: requestId,
      student_id: studentId,
      initiated_by: "STUDENT",
      is_reschedule: true,
      status: "PENDING",
      deleted_at: null,
    },
    include: {
      student: {
        select: { first_name: true, last_name: true },
      },
      instructor: {
        select: { first_name: true, last_name: true },
      },
    },
  });

  if (!request) {
    throw new Error("Verschiebungsanfrage nicht gefunden oder nicht mehr verfügbar");
  }

  // Update the reschedule request status
  const updatedRequest = await client.bookingRequest.update({
    where: { id: requestId },
    data: {
      status: "CANCELLED",
      rejection_reason: "Vom Fahrschüler zurückgezogen",
      responded_at: new Date(),
      updated_at: new Date(),
    },
  });

  // Send notification to instructor
  try {
    const instructorAccountId = await getAccountId("INSTRUCTOR", request.instructor_id, client);
    if (instructorAccountId) {
      const studentName = `${request.student.first_name} ${request.student.last_name}`;
      const originalDate = formatDateDE(request.original_start!);
      const originalTime = formatTimeDE(request.original_start!);
      const proposedDate = formatDateDE(request.requested_start);
      const proposedTime = formatTimeDE(request.requested_start);

      // Create in-app notification
      createStudentRescheduleWithdrawnNotification({
        accountId: instructorAccountId,
        bookingRequestId: updatedRequest.id,
        studentName,
        originalDate,
        originalTime,
        proposedDate,
        proposedTime,
        lessonDate: originalDate,
        lessonTime: originalTime,
      }).catch(err =>
        console.error("Failed to create in-app notification for student reschedule withdrawn:", err)
      );

      // Send push notification
      const notification = notificationTemplates.studentRescheduleWithdrawn(
        studentName,
        originalDate,
        originalTime
      );

      sendPushNotification(instructorAccountId, {
        ...notification,
        data: {
          ...notification.data,
          entityId: updatedRequest.id,
          screen: "/(instructor)/lessons",
        },
      }).catch(err =>
        console.error("Failed to send push notification for student reschedule withdrawn:", err)
      );
    }
  } catch (notificationError) {
    console.error("Error sending student reschedule withdrawn notification:", notificationError);
  }

  return updatedRequest;
}

/**
 * Get pending student-initiated reschedule requests for an instructor
 */
async function getInstructorStudentRescheduleRequests(
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<{ data: RescheduleRequestWithRelations[]; count: number }> {
  const client = tx || prisma;

  const where: Prisma.BookingRequestWhereInput = {
    instructor_id: instructorId,
    initiated_by: "STUDENT",
    is_reschedule: true,
    status: "PENDING",
    deleted_at: null,
    // Only show non-expired requests
    expires_at: { gt: new Date() },
  };

  const [data, count] = await Promise.all([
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
            image: { select: { url: true } },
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
        original_appointment: {
          select: {
            id: true,
            type: true,
            start: true,
            end: true,
            status: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
    }),
    client.bookingRequest.count({ where }),
  ]);

  return { data: data as RescheduleRequestWithRelations[], count };
}

/**
 * Get pending student-initiated reschedule requests count for an instructor
 */
async function getInstructorStudentRescheduleRequestsCount(
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<number> {
  const client = tx || prisma;

  return client.bookingRequest.count({
    where: {
      instructor_id: instructorId,
      initiated_by: "STUDENT",
      is_reschedule: true,
      status: "PENDING",
      deleted_at: null,
      // Only count non-expired requests
      expires_at: { gt: new Date() },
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
  getLocalizedRejectionReason,
  createLessonOffer,
  acceptLessonOffer,
  declineLessonOffer,
  withdrawLessonOffer,
  getStudentLessonOffers,
  getStudentLessonOffersCount,
  getInstructorLessonOffers,
  // Instructor-initiated reschedule request functions
  createRescheduleRequest,
  approveRescheduleRequest,
  rejectRescheduleRequest,
  withdrawRescheduleRequest,
  getStudentRescheduleRequests,
  getStudentRescheduleRequestsCount,
  getInstructorRescheduleRequests,
  getInstructorRescheduleRequestsCount,
  // Student-initiated reschedule request functions
  createStudentRescheduleRequest,
  approveStudentRescheduleRequest,
  rejectStudentRescheduleRequest,
  withdrawStudentRescheduleRequest,
  getInstructorStudentRescheduleRequests,
  getInstructorStudentRescheduleRequestsCount,
};
