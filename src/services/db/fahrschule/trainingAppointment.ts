import {
  Class,
  DrivingInstructor,
  PaymentTiming,
  PriceListEntryType,
  PriceListItem,
  Prisma,
  Student,
  StripePaymentStatus,
  TestPlanner,
  TrainingAppointment,
  TrainingAppointmentStatus,
  TrainingHours,
  TrainingHoursType,
  // TrainingPayment, // Model removed
} from "@prisma/client";
import {
  IRegisterDriveAppointment,
  ITrainingAppointment,
} from "@/controllers/fahrschule/appointmentController.js";
import { messages } from "@/config/messages.js";
import {
  serviceMessages,
  createServiceMessages,
} from "../../../utils/service-translation-helper.js";
import {
  DrivingAppointmentTypes,
  ExamStatus,
  TrainingTestAppointmentStatus,
  TrainingTestType,
} from "../../Types/index.js";
import { cleanObject } from "@/utils/cleanObjects.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { logger } from "@/utils/logger.js";
import {
  addMinutes,
  areIntervalsOverlapping,
  differenceInMinutes,
  format,
  isFuture,
  parseISO,
} from "date-fns";
import { de } from "date-fns/locale";
import prisma from "../../../prismaClient.js";
import { getInstructor } from "./instructors.js";
import { validateStudentDocumentsForActivity } from "@/utils/document-validation-helper.js";
import {
  calculateOverlapMinutes,
  chargeStudentOrBenefactor,
  chargeStudentOrBenefactorOnCreate,
  findOverlappingAppointment,
  isInstructorUnavailable,
  refundToOriginalPayer,
  createAppointmentCreditNote,
  RefundResult,
} from "@/services/utils/training-appointment/index.js";
import { trainingAppointmentInclude } from "./include-objects.js";
import {
  canStudentBookService,
  DEFAULT_CREDIT_LIMIT,
  DEFAULT_BENEFACTOR_CREDIT_LIMIT,
} from "./paymentService.js";
import { translateError } from "@/utils/translate.js";
import { Decimal } from "@prisma/client/runtime/library";
import {
  getBillingTiming,
  getCancellationPolicy,
  getSchedulingDefaults,
} from "./companySettings.js";
import {
  createAppointmentInvoiceWithTx,
  voidAppointmentInvoice,
} from "./appointmentInvoiceService.js";
import { sendInvoiceEmail } from "../../email/invoiceEmailService.js";
import { checkTrainingCompletion } from "./regulatoryValidationService.js";
import { generateAusbildungsnachweisPDF } from "./ausbildungsnachweis-service.js";

/**
 * Map appointment lesson type to TrainingHoursType for progress tracking.
 * Used as a fallback when TrainingHours has no product_id configured.
 */
function mapAppointmentTypeToTrainingHoursType(appointmentType: string): TrainingHoursType | null {
  const mapping: Record<string, TrainingHoursType> = {
    NORMAL: "PRACTICAL",
    PRACTICE: "PRACTICAL",
    THEORY: "THEORY",
    SIMULATOR: "SIMULATOR",
    EXAM: "EXAM_DRIVE",
    SPECIAL_HIGHWAY: "SPECIAL_HIGHWAY",
    SPECIAL_RURAL: "SPECIAL_RURAL",
    SPECIAL_NIGHT: "SPECIAL_NIGHT",
    BASIC_DRIVING_TASK: "BASIC_DRIVING_TASK",
    MANUAL_TRANSMISSION: "MANUAL_TRANSMISSION",
    MANUAL_COMPETENCY: "MANUAL_COMPETENCY",
  };
  return mapping[appointmentType] || null;
}

/**
 * Find the matching TrainingHours record for an appointment.
 * First tries product_id match, then falls back to type-based matching.
 */
async function findTrainingHourForAppointment(
  classId: string,
  productId: string | null | undefined,
  appointmentType: string,
  tx: Prisma.TransactionClient
): Promise<TrainingHours | null> {
  // Strategy 1: Direct product_id match
  if (productId) {
    const byProduct = await tx.trainingHours.findFirst({
      where: { class_id: classId, product_id: productId, deleted_at: null },
    });
    if (byProduct) {
      return byProduct;
    }
  }

  // Strategy 2: Map appointment type to training hours type
  const trainingType = mapAppointmentTypeToTrainingHoursType(appointmentType);
  if (trainingType) {
    const byType = await tx.trainingHours.findFirst({
      where: { class_id: classId, type: trainingType, deleted_at: null },
    });
    if (byType) {
      return byType;
    }
  }

  return null;
}

// Return all training appointments
async function getAllTrainingAppointments() {
  const record = await prisma.trainingAppointment.findMany({
    where: { deleted_at: null },
    include: trainingAppointmentInclude,
  });
  return record;
}

// Return single training appointment
async function getTrainingAppointment(id: string) {
  validateTrainingAppointmentExist(id);

  const record = await prisma.trainingAppointment.findUnique({
    where: { id: id, deleted_at: null },
    include: trainingAppointmentInclude,
  });
  return record;
}

// Update training appointment
async function updateTestAppointment(
  id: string,
  payload: Partial<ITrainingAppointment>
): Promise<
  TrainingAppointment & {
    student: Student;

    instructor?: DrivingInstructor;
    test_info?: TestPlanner;
  }
> {
  const result = await prisma.$transaction(
    async prisma => {
      // Check if the test plan exists
      const appointment = await prisma.trainingAppointment.findUnique({
        where: { id: id },
      });

      if (!appointment) {
        throw new NotFoundError(messages.notFound("id"));
      }

      const data: Partial<Omit<TrainingAppointment, "start" | "end">> & {
        start: string;
        end: string;
      } = {
        start: payload.start,
        end: payload.end,
        class_id: payload.class,
        instructor_id: payload.instructor,
        vehicle_id: payload.vehicle,
        status: payload.status,
        type: payload.type,
        test_info_id: payload.test_info,
      };

      // Update appointment
      const updatedAppointment = await prisma.trainingAppointment.update({
        where: { id: id },
        data: cleanObject(data),
        include: trainingAppointmentInclude,
      });

      return updatedAppointment;
    },
    {
      maxWait: 10000, // 10 seconds
      timeout: 15000, // 15 seconds
    }
  );
  return result;
}

export type TrainingAppointmentBody = {
  type: DrivingAppointmentTypes | TrainingTestType; // Appointment type (e.g., DrivingAppointmentType enum)
  status?: TrainingTestAppointmentStatus; // Status of the appointment, defaulting to "ausstehend" ("pending")
  price?: number; // Optional: Price in decimal format
  test_info?: string; // Optional: Related test info ID (if any)
  instructor?: string; // Optional: Instructor ID
  vehicle?: string; // Optional: Vehicle ID
  student: string; // Required: Student ID
  notes?: string; // Optional: Notes about the appointment
  start: string;
  units?: number;
  end?: string;
  payments?: string[];
  email_invoice: boolean;
  class?: string;
};

/**
 * Helper function to find the exam price from student's price list
 * @param priceListItems - Array of price list items with entry types
 * @param examType - THEORY or PRACTICAL
 * @returns The price list item for the exam type, or null if not found
 */
function findExamPriceItem(
  priceListItems:
    | Array<{
        main_class_price: number;
        entry_type_id: string;
        entry_type: { name: string; category: string } | null;
      }>
    | undefined
    | null,
  examType: string
): { main_class_price: number; entry_type_id: string } | null {
  if (!priceListItems) {
    return null;
  }

  // Map exam types to possible entry type names
  const examNames =
    examType.toUpperCase() === "THEORY"
      ? ["theoretische prüfung", "theorieprüfung", "theory exam"]
      : ["praktische prüfung", "prüfungsfahrt", "practical exam"];

  const item = priceListItems.find(
    item =>
      item.entry_type?.category === "EXAM" &&
      examNames.some(name => item.entry_type?.name.toLowerCase().includes(name))
  );

  return item
    ? { main_class_price: item.main_class_price, entry_type_id: item.entry_type_id }
    : null;
}

// Create new training appointment
async function createTestAppointment(
  payload: TrainingAppointmentBody,
  language: string = "de"
): Promise<
  TrainingAppointment & {
    student: Student;

    instructor?: DrivingInstructor;
    test_info?: TestPlanner;
  }
> {
  // First, check if student has all required documents signed
  await validateStudentDocumentsForActivity(payload.student, "test_appointment", { language });

  const result = await prisma.$transaction(
    async prisma => {
      const test = await prisma.testPlanner.findUnique({
        where: { id: payload.test_info },
        select: {
          students: true,
          seats_available: true,
          seats_booked: true,
          classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
        },
      });
      const instructor =
        payload.instructor &&
        (await prisma.drivingInstructor.findUnique({
          where: { id: payload.instructor },
        }));
      const student = await prisma.student.findUnique({
        where: { id: payload.student },
        include: {
          tests: true,
          // Include price list for exam invoice generation
          price_list: {
            include: {
              items: {
                where: { deleted_at: null },
                include: {
                  entry_type: true,
                },
              },
            },
          },
          // Include benefactors to determine payer (first active benefactor will be used)
          benefactors: {
            where: { deleted_at: null },
          },
        },
      });

      // Check if test plan has valid id
      if (!test) {
        throw new NotFoundError(messages.notFound("Prüfung"));
      }
      // validate instructor
      if (payload.instructor && !instructor) {
        throw new NotFoundError(messages.notFound("Fahrlehrer"));
      }
      // Validate student
      if (!student) {
        throw new NotFoundError(messages.notFound("Schüler"));
      }

      // Validate class if exist
      if (payload.class) {
        const classRecord = await prisma.class.findUnique({
          where: { id: payload.class, deleted_at: null },
        });
        if (!classRecord) {
          throw new NotFoundError(messages.notFound("Class"));
        }
      }

      // Check that there's no unconcluded tests
      student.tests.forEach(test => {
        if (test.type === payload.type) {
          if (
            (isFuture(test.date) && test.status === ExamStatus.SCHEDULED) ||
            (isFuture(test.date) && test.status === ExamStatus.POSTPONED)
          ) {
            throw new ConflictError(
              `Ein neuer Termin kann erst gebucht werden, wenn der anstehende Termin geklärt ist. (${
                test.type
              }prüfung am ${format(test.date, "d. MMMM yyyy 'um' HH:mm 'Uhr'", {
                locale: de,
              })}).`,
              { upcomingAppointment: test }
            );
          }
        }
      });

      // Check that appointment has not been booked and that there is open seat.
      if (
        payload.type.toLocaleLowerCase() === TrainingTestType.Practical.toLocaleLowerCase() ||
        payload.type.toLocaleLowerCase() === TrainingTestType.Theory.toLocaleLowerCase()
      ) {
        // Check for open seat
        if (
          test.seats_booked >= test.seats_available ||
          test.students.length >= test.seats_available
        ) {
          throw new ConflictError(messages.fullyBooked);
        }

        const studentExists = test.students.some(s => s.id === payload.student);

        if (studentExists) {
          throw new ConflictError(messages.alreadyBooked);
        }
      }

      // Set default end time from company scheduling defaults
      const schedulingDefaults = await getSchedulingDefaults(prisma);
      const endTime = addMinutes(
        new Date(payload.start),
        schedulingDefaults.lessonDurationMinutes
      ).toISOString();
      payload = {
        ...payload,
        end: endTime,
      };

      // --- Invoice Generation Logic ---
      // Find exam price from student's price list
      const examPriceItem = findExamPriceItem(student?.price_list?.items, payload.type);
      const examPrice = examPriceItem
        ? new Decimal(examPriceItem.main_class_price)
        : new Decimal(0);
      const examProductId = examPriceItem?.entry_type_id || null;

      // Determine payer (student or primary benefactor)
      const primaryBenefactor = student?.benefactors?.[0];
      const payer_student_id = primaryBenefactor ? null : payload.student;
      const payer_benefactor_id = primaryBenefactor?.id || null;

      // Get billing timing setting
      const billingTiming = await getBillingTiming(prisma);
      const isCharged = billingTiming === "IMMEDIATE" && examPrice.greaterThan(0);

      // Prepare create data object with price and payer info
      const crateData: any = {
        start: payload.start,
        end: payload.end,
        type: payload.type,
        class_id: payload.class, // Assign the first class ID
        test_info_id: payload.test_info,
        instructor_id: payload.instructor,
        notes: payload.notes,
        student_id: payload.student,
        // Add price and payer fields for invoice generation
        price: examPrice,
        product_id: examProductId,
        payer_student_id,
        payer_benefactor_id,
        is_charged: isCharged,
      };

      if (payload.vehicle) {
        crateData.vehicle_id = payload.vehicle;
      }

      // Create plan with data
      const appointment = await prisma.trainingAppointment.create({
        data: crateData,
        include: trainingAppointmentInclude,
      });

      // Update test plan with latest changes
      await prisma.testPlanner.update({
        where: { id: payload.test_info },
        data: {
          students: { connect: { id: appointment.student_id } },
          seats_booked: { increment: 1 },
        },
      });

      // Create invoice INSIDE the transaction for IMMEDIATE billing
      // IMPORTANT: No try/catch - if invoice creation fails, the entire transaction
      // (including appointment creation) will be rolled back. This ensures data integrity.
      if (billingTiming === "IMMEDIATE" && examPrice.greaterThan(0)) {
        const examDescription =
          payload.type.toUpperCase() === "THEORY" ? "Theoretische Prüfung" : "Praktische Prüfung";

        const invoiceResult = await createAppointmentInvoiceWithTx(prisma, {
          appointment_id: appointment.id,
          student_id: payload.student,
          benefactor_id: payer_benefactor_id || undefined,
          product_id: examProductId || undefined,
          class_id: payload.class,
          units: 1,
          price_per_unit: examPrice.toNumber(),
          description: examDescription,
          billing_timing: "IMMEDIATE",
          lesson_date: new Date(payload.start),
        });
        console.log(
          `📄 Invoice ${invoiceResult.invoice_number} created for exam appointment ${appointment.id} (${examDescription})`
        );
      } else if (billingTiming === "ON_COMPLETION") {
        console.log(
          `⏳ Invoice will be created on exam completion for appointment ${appointment.id} (ON_COMPLETION billing)`
        );
      } else if (examPrice.isZero()) {
        console.log(
          `ℹ️ No invoice created for exam appointment ${appointment.id} - no exam price configured in price list`
        );
      }

      return appointment;
    },
    {
      maxWait: 15000, // 15 seconds
      timeout: 30000, // 30 seconds - increased for invoice creation
    }
  );

  return result;
}

async function deleteTrainingAppointments(ids: string[]): Promise<boolean> {
  await prisma.$transaction(
    async tx => {
      await validateTrainingAppointmentExist(ids, tx);

      // Fetch all appointments to be deleted
      const appointments = await tx.trainingAppointment.findMany({
        where: { id: { in: ids }, deleted_at: null },
        select: { id: true, price: true, is_payment_refunded: true },
      });

      // Refund each appointment's price to the original payer if it hasn't been refunded
      for (const appointment of appointments) {
        if (appointment.price && !appointment.price.isZero() && !appointment.is_payment_refunded) {
          await refundToOriginalPayer(tx, appointment.id, appointment.price);
          await tx.trainingAppointment.updateMany({
            where: { id: appointment.id },
            data: { is_payment_refunded: true },
          });
        }
      }

      // Soft delete the appointments
      await tx.trainingAppointment.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date() },
      });
    },
    {
      maxWait: 10000, // 10 seconds
      timeout: 15000, // 15 seconds
    }
  );
  return true;
}

// Check training appointment exist
async function checkTrainingAppointmentExist(id: string): Promise<boolean> {
  const record = await prisma.trainingAppointment.findMany({
    where: {
      OR: [{ id: id }],
    },
  });

  return record.length > 0 ? true : false;
}

// Validate Appointments
async function validateTrainingAppointmentExist(
  ids: string | string[],
  tx?: Prisma.TransactionClient
): Promise<void> {
  if (!ids) {
    throw new BadRequestError(serviceMessages.validation.idRequired("appointment"));
  }

  const client = tx || prisma;

  if (Array.isArray(ids)) {
    const records = await client.trainingAppointment.findMany({
      where: {
        id: { in: ids },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Check that all ids are valid
    if (records.length < ids.length) {
      // Extract missing ids
      const appointments = records.map(x => x.id);
      const invalidIds = ids.filter(id => !appointments.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(
          serviceMessages.validation.invalidIds("appointment", invalidIds.join(", "))
        );
      }
    }
  } else {
    const record = await client.trainingAppointment.findUnique({
      where: { id: ids },
    });

    if (!record) {
      throw new NotFoundError(serviceMessages.validation.invalidIds("appointment", ids));
    }
  }
}

async function createDriveAppointment(payload: IRegisterDriveAppointment, language: string = "de") {
  // First, check if student has all required documents signed
  await validateStudentDocumentsForActivity(payload.student, "appointment", { language });

  // Check if student can book (credit limit check)
  const bookingEligibility = await canStudentBookService(payload.student, language);
  if (!bookingEligibility.canBook) {
    // Use the already-translated reason from the service
    throw new BadRequestError(bookingEligibility.reason || "Booking not allowed");
  }

  const result = await prisma.$transaction(
    async tx => {
      const instructor = await tx.drivingInstructor.findUnique({
        where: { id: payload.instructor, deleted_at: null },
        select: {
          training_appointments: { where: { deleted_at: null, status: { not: "CANCELLED" } } },
          lessons: { where: { deleted_at: null } },
          availability: true,
          first_name: true,
          last_name: true,
        },
      });

      // Use transaction context for all queries
      const vehicle = await tx.vehicle.findUnique({
        where: { id: payload.vehicle, deleted_at: null },
      });

      const student = await tx.student.findUnique({
        where: { id: payload.student, deleted_at: null },
        include: {
          benefactors: {
            where: { deleted_at: null },
            include: {
              branches: true,
              payment_methods: true,
              credit_transactions: true,
            },
          },
        },
      });

      const classData = await tx.class.findUnique({
        where: { id: payload.class, deleted_at: null },
      });

      if (!instructor) {
        throw new NotFoundError(messages.notFound("Fahrlehrer"));
      }
      if (!vehicle) {
        throw new NotFoundError(messages.notFound("Fahrzeug"));
      }
      if (!student) {
        throw new NotFoundError(messages.notFound("Schüler"));
      }
      if (!classData) {
        throw new NotFoundError(messages.notFound("Klasse"));
      }

      // Validate product exists within transaction
      const product = await tx.priceListEntryType.findUnique({
        where: { id: payload.product_id, deleted_at: null },
      });

      if (!product) {
        throw new NotFoundError(messages.notFound("Price list product/appointment type"));
      }

      const localizedSm = createServiceMessages(language);

      const priceListItem = await tx.priceListItem.findFirst({
        where: { class_id: payload.class, entry_type_id: payload.product_id },
      });
      if (!priceListItem) {
        throw new BadRequestError(
          localizedSm.custom("appointment.price_list_item_not_found", {
            className: classData.name,
            productName: product.name,
            productId: payload.product_id,
          })
        );
      }

      // Check for training hours: first try exact class+product match, then fall back to class-only (product_id NULL)
      const trainingHour = await tx.trainingHours.findFirst({
        where: {
          class_id: payload.class,
          OR: [{ product_id: payload.product_id }, { product_id: null }],
        },
        orderBy: { product_id: "desc" },
      });
      if (!trainingHour) {
        throw new BadRequestError(
          localizedSm.custom("appointment.training_hours_not_configured", {
            className: classData.name,
            productName: product.name,
            productId: payload.product_id,
          })
        );
      }

      const start = parseISO(payload.start);
      const end = parseISO(payload.end);
      const diffMin = differenceInMinutes(end, start);

      if (trainingHour.mins_per_hour > 0 && diffMin % trainingHour.mins_per_hour !== 0) {
        throw new BadRequestError(
          localizedSm.custom("appointment.time_slot_not_divisible", {
            minutes: diffMin,
            minsPerHour: trainingHour.mins_per_hour,
          })
        );
      }

      const dayLocale = language === "de" ? de : undefined;
      const slotDay = format(start, "EEEE", { locale: dayLocale });
      const hours = trainingHour.mins_per_hour > 0 ? diffMin / trainingHour.mins_per_hour : 1;

      const price = new Prisma.Decimal(priceListItem.main_class_price).mul(hours);

      // Check if the booking would push the balance over the credit limit
      // Determine who will be charged: benefactor (if exists) or student
      const hasBenefactor = student.benefactors && student.benefactors.length > 0;

      if (hasBenefactor) {
        // Check benefactor's credit limit
        const benefactor = student.benefactors[0];
        const benefactorBalance = benefactor.balance ?? new Prisma.Decimal(0);
        const projectedBenefactorBalance = benefactorBalance.minus(price);
        const benefactorCreditLimit = (benefactor as { credit_limit?: Prisma.Decimal })
          .credit_limit;
        const creditLimit = benefactorCreditLimit ?? DEFAULT_BENEFACTOR_CREDIT_LIMIT;
        const negatedLimit = creditLimit.negated();

        if (projectedBenefactorBalance.lessThan(negatedLimit)) {
          throw new BadRequestError(
            translateError("booking.benefactor_credit_limit_would_exceed", language, {
              benefactorName: benefactor.name,
              balance: benefactorBalance.toFixed(2),
              cost: price.toFixed(2),
              limit: creditLimit.toFixed(2),
            })
          );
        }
      } else {
        // Check student's credit limit
        const currentBalance = student.balance ?? new Prisma.Decimal(0);
        const projectedBalance = currentBalance.minus(price);
        const studentCreditLimit = (student as { credit_limit?: Prisma.Decimal }).credit_limit;
        const creditLimit = studentCreditLimit ?? DEFAULT_CREDIT_LIMIT;
        const negatedLimit = creditLimit.negated();

        if (projectedBalance.lessThan(negatedLimit)) {
          throw new BadRequestError(
            translateError("booking.credit_limit_would_exceed", language, {
              balance: currentBalance.toFixed(2),
              cost: price.toFixed(2),
              limit: creditLimit.toFixed(2),
            })
          );
        }
      }

      // Get billing timing from company settings
      const billingTiming = await getBillingTiming(tx);

      let payer_student_id: string | null = null;
      let payer_benefactor_id: string | null = null;
      let isCharged = false;

      if (billingTiming === "IMMEDIATE" && price.greaterThan(0)) {
        // Charge immediately on admin-created confirmed lesson
        const payerInfo = await chargeStudentOrBenefactorOnCreate(
          tx,
          student,
          student.benefactors,
          price,
          hours
        );
        payer_student_id = payerInfo.payer_student_id;
        payer_benefactor_id = payerInfo.payer_benefactor_id;
        isCharged = true;
      } else {
        // ON_COMPLETION: Record who will be charged but don't charge yet
        if (hasBenefactor) {
          payer_benefactor_id = student.benefactors[0].id;
        } else {
          payer_student_id = student.id;
        }
        isCharged = false;
      }

      if (isInstructorUnavailable(instructor as any, start)) {
        throw new ConflictError(
          localizedSm.custom("appointment.instructor_unavailable", {
            instructorName: `${instructor.first_name} ${instructor.last_name}`,
            day: slotDay,
          })
        );
      }

      const overlappingAppointment = findOverlappingAppointment(
        instructor.training_appointments,
        start,
        end
      );
      const overlappingLessonAppointments = findOverlappingAppointment(
        instructor.lessons as any,
        start,
        end
      );

      if (overlappingAppointment) {
        const appointment = overlappingAppointment;
        const dateLocale = language === "de" ? de : undefined;
        throw new ConflictError(
          serviceMessages.custom("appointment.appointment_conflict", {
            appointmentType: appointment.type,
            date: format(parseISO(appointment.start.toISOString()), "d.MM.yyyy", {
              locale: dateLocale,
            }),
            startTime: format(parseISO(appointment.start.toISOString()), "HH:mm", {
              locale: dateLocale,
            }),
            endTime: format(parseISO(appointment.end.toISOString()), "HH:mm", {
              locale: dateLocale,
            }),
          })
        );
      }
      if (overlappingLessonAppointments) {
        const appointment = overlappingLessonAppointments;
        const dateLocale = language === "de" ? de : undefined;
        throw new ConflictError(
          serviceMessages.custom("appointment.appointment_conflict", {
            appointmentType: appointment.type,
            date: format(parseISO(appointment.start.toISOString()), "d.MM.yyyy", {
              locale: dateLocale,
            }),
            startTime: format(parseISO(appointment.start.toISOString()), "HH:mm", {
              locale: dateLocale,
            }),
            endTime: format(parseISO(appointment.end.toISOString()), "HH:mm", {
              locale: dateLocale,
            }),
          })
        );
      }

      const isAvailable =
        !overlappingAppointment && !overlappingLessonAppointments
          ? true
          : overlappingAppointment || overlappingLessonAppointments;

      if (isAvailable === true) {
        const updatedStudent = await tx.student.update({
          where: { id: payload.student },
          data: {
            appointments: {
              create: {
                product_id: payload.product_id,
                type: product.name,
                end: payload.end,
                start: payload.start,
                class_id: payload.class,
                instructor_id: payload.instructor,
                units: payload.units,
                vehicle_id: payload.vehicle,
                notes: payload.notes,
                payer_student_id,
                payer_benefactor_id,
                price,
                is_charged: isCharged,
              },
            },
          },
          select: {
            appointments: {
              where: { start: payload.start, end: payload.end },
              take: 1,
              include: trainingAppointmentInclude,
            },
          },
        });

        const appointment = updatedStudent.appointments[0];

        // Create invoice INSIDE the transaction for IMMEDIATE billing
        // IMPORTANT: No try/catch - if invoice creation fails, the entire transaction
        // (including appointment creation) will be rolled back. This ensures data integrity.
        if (billingTiming === "IMMEDIATE" && price.greaterThan(0)) {
          const invoiceResult = await createAppointmentInvoiceWithTx(tx, {
            appointment_id: appointment.id,
            student_id: payload.student,
            benefactor_id: payer_benefactor_id || undefined,
            product_id: payload.product_id,
            class_id: payload.class,
            units: payload.units,
            price_per_unit: priceListItem.main_class_price,
            description: product.name || undefined,
            billing_timing: "IMMEDIATE",
            lesson_date: new Date(payload.start),
          });
          console.log(
            `📄 Invoice ${invoiceResult.invoice_number} created for manual appointment ${appointment.id}`
          );
        } else if (billingTiming === "ON_COMPLETION") {
          console.log(
            `⏳ Invoice will be created on lesson completion for appointment ${appointment.id} (ON_COMPLETION billing)`
          );
        }

        return {
          data: appointment,
          isOverlapping: false,
          pricePerUnit: priceListItem.main_class_price,
          benefactorId: payer_benefactor_id,
        };
      } else {
        return { data: isAvailable, isOverlapping: true, pricePerUnit: null, benefactorId: null };
      }
    },
    {
      maxWait: 15000, // 15 seconds
      timeout: 30000, // 30 seconds - increased for invoice creation
    }
  );

  // Return original format (without pricePerUnit to maintain API compatibility)
  return { data: result.data, isOverlapping: result.isOverlapping };
}

/**
 * Calculate training units from appointment duration.
 * Uses the training hour's mins_per_hour if available, otherwise falls back to the 45-min standard.
 *
 * @param existingUnits - Pre-existing units value (from payload or current appointment)
 * @param start - Appointment start time
 * @param end - Appointment end time
 * @param minsPerHour - mins_per_hour from training hour config (0 or undefined = no config)
 * @returns Calculated units, or the existing value if already set
 */
function calculateUnitsFromDuration(
  existingUnits: number | null | undefined,
  start: Date | string | null | undefined,
  end: Date | string | null | undefined,
  minsPerHour: number | undefined
): number | null | undefined {
  let units = existingUnits;
  if (!units && start && end && minsPerHour && minsPerHour > 0) {
    const parsedStart = typeof start === "string" ? parseISO(start) : start;
    const parsedEnd = typeof end === "string" ? parseISO(end) : end;
    const diffMin = differenceInMinutes(parsedEnd, parsedStart);
    units = diffMin / minsPerHour;
  }
  // Fallback: calculate from duration using 45-min standard
  if (!units && start && end) {
    const parsedStart = typeof start === "string" ? parseISO(start) : start;
    const parsedEnd = typeof end === "string" ? parseISO(end) : end;
    const diffMin = differenceInMinutes(parsedEnd, parsedStart);
    units = Math.ceil(diffMin / 45);
  }
  return units;
}

async function updateDriveAppointment(
  id: string,
  data: Partial<
    IRegisterDriveAppointment & {
      refund_customer: boolean;
      status: TrainingAppointmentStatus;
      signatureId?: string; // Accept signatureId from controller
      vehicle_mileage?: string;
      instructor_notes?: string;
      cancellation_reason?: string; // Reason for cancellation
      payment_intent_id?: string; // Stripe payment intent ID for Tap-to-Pay reconciliation
    }
  >,
  language: string = "en"
) {
  const { product_id, signatureId, payment_intent_id: _payment_intent_id, ...payload } = data;
  let payment_intent_id = _payment_intent_id;
  return await prisma.$transaction(
    async tx => {
      // Fetch the current appointment from DB
      const current = await tx.trainingAppointment.findUnique({
        where: { id },
        include: {
          instructor: {
            include: {
              availability: true,
              training_appointments: { where: { deleted_at: null, status: { not: "CANCELLED" } } },
              lessons: true,
            },
          },
          student: { include: { benefactors: true } },
        },
      });
      if (!current) {
        throw new NotFoundError(serviceMessages.validation.recordNotFound("Appointment"));
      }

      // --- Handle cancellation and refund ---
      if (payload.status && payload.status === TrainingAppointmentStatus.CANCELLED) {
        const localizedSm = createServiceMessages(language);

        // Require cancellation reason
        if (!payload.cancellation_reason || payload.cancellation_reason.trim().length < 3) {
          throw new BadRequestError(localizedSm.custom("appointment.cancellation_reason_required"));
        }

        // Check if appointment is already cancelled
        if (current.status === TrainingAppointmentStatus.CANCELLED) {
          throw new ConflictError(localizedSm.custom("appointment.already_cancelled"));
        }

        // Check if appointment has already been refunded
        if (current.is_payment_refunded === true) {
          throw new ConflictError(localizedSm.custom("appointment.already_refunded"));
        }

        if (payload.refund_customer) {
          // Refund the original payer for the full appointment
          const prevPriceListItem = await tx.priceListItem.findFirst({
            where: {
              class_id: current.class_id,
              entry_type_id: current.product_id,
            },
          });
          const prevTrainingHour = await tx.trainingHours.findFirst({
            where: {
              class_id: current.class_id,
              product_id: current.product_id,
            },
          });

          if (prevPriceListItem && prevTrainingHour) {
            const prevStartDate = parseISO(current.start.toISOString());
            const prevEndDate = parseISO(current.end.toISOString());
            const prevMinutes = differenceInMinutes(prevEndDate, prevStartDate);
            const refundHours = prevMinutes / prevTrainingHour.mins_per_hour;
            const refundValue =
              current.price ??
              new Prisma.Decimal(prevPriceListItem.main_class_price).mul(refundHours);
            await refundToOriginalPayer(tx, id, refundValue);
            // Perform the update with the cancelled status
            const updatedAppointment = await tx.trainingAppointment.update({
              where: { id },
              data: {
                status: payload.status,
                is_payment_refunded: true,
                cancellation_reason: payload.cancellation_reason,
              },
              include: trainingAppointmentInclude,
            });

            return { data: updatedAppointment, isOverlapping: false };
          }
        } else {
          // Perform the update with the cancelled status
          const updatedAppointment = await tx.trainingAppointment.update({
            where: { id },
            data: {
              status: payload.status,
              is_payment_refunded: false,
              cancellation_reason: payload.cancellation_reason,
            },
            include: trainingAppointmentInclude,
          });

          return { data: updatedAppointment, isOverlapping: false };
        }
      }

      // Resolve all relevant values (old and new)
      const prevStudentId = current.student_id;
      const prevProductId = current.product_id;
      const prevClassId = current.class_id;
      const prevStart = current.start.toISOString();
      const prevEnd = current.end.toISOString();

      const newStudentId = payload.student ?? prevStudentId;
      const newProductId = product_id ?? current.product_id;
      const newClassId = payload.class ?? prevClassId;
      const newStart = payload.start ?? prevStart;
      const newEnd = payload.end ?? prevEnd;

      // Validate instructor
      const instructorId = payload.instructor ?? current.instructor_id;
      if (!instructorId) {
        throw new BadRequestError(serviceMessages.validation.fieldRequired("Instructor ID"));
      }
      const instructor = await getInstructor({ id: instructorId }, tx);

      // Validate vehicle
      const vehicleId = payload.vehicle ?? current.vehicle_id;
      if (vehicleId) {
        const vehicle = await tx.vehicle.findUnique({
          where: { id: vehicleId, deleted_at: null },
        });
        if (!vehicle) {
          throw new NotFoundError(serviceMessages.validation.recordNotFound("Vehicle"));
        }
      }

      // Validate student
      if (newStudentId) {
        const student = await tx.student.findUnique({
          where: { id: newStudentId, deleted_at: null },
        });
        if (!student) {
          throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
        }
      }

      // Validate class
      if (newClassId) {
        const classRecord = await tx.class.findUnique({
          where: { id: newClassId, deleted_at: null },
        });
        if (!classRecord) {
          throw new NotFoundError(serviceMessages.validation.recordNotFound("Class"));
        }
      }

      // Validate payments
      if (payload.payments) {
        const paymentMethods = await tx.studentPaymentMethod.findMany({
          where: { id: { in: payload.payments }, deleted_at: null },
        });
        if (paymentMethods.length !== payload.payments.length) {
          throw new NotFoundError(serviceMessages.validation.recordNotFound("Payment method"));
        }
      }

      // Validate type/product
      if (newProductId) {
        const productExists = await tx.priceListEntryType.findUnique({
          where: { id: newProductId, deleted_at: null },
        });
        if (!productExists) {
          throw new NotFoundError(
            serviceMessages.validation.recordNotFound("Price list product/appointment type")
          );
        }
      }

      // Validate price list item and training hour for the resolved class + product combination
      // Runs whenever either class or product is being changed (newClassId/newProductId
      // always resolve to a value via fallback to current appointment values)
      let priceListItem: PriceListItem,
        trainingHour: TrainingHours,
        classData: Class,
        product: PriceListEntryType;
      if (newClassId && newProductId) {
        const localizedSm = createServiceMessages(language);
        classData = await tx.class.findUnique({
          where: { id: newClassId, deleted_at: null },
        });
        if (!classData) {
          throw new NotFoundError(serviceMessages.validation.recordNotFound("Class"));
        }

        product = await tx.priceListEntryType.findUnique({
          where: { id: newProductId, deleted_at: null },
        });
        if (!product) {
          throw new NotFoundError(serviceMessages.validation.recordNotFound("Price list product"));
        }

        priceListItem = await tx.priceListItem.findFirst({
          where: { class_id: newClassId, entry_type_id: newProductId },
        });
        if (!priceListItem) {
          throw new BadRequestError(
            localizedSm.custom("appointment.price_list_item_not_found", {
              className: classData.name,
              productName: product.name,
              productId: newProductId,
            })
          );
        }

        // Check for training hours: first try exact class+product match, then fall back to class-only (product_id NULL)
        trainingHour = await tx.trainingHours.findFirst({
          where: {
            class_id: newClassId,
            OR: [{ product_id: newProductId }, { product_id: null }],
          },
          orderBy: { product_id: "desc" },
        });
        if (!trainingHour) {
          throw new BadRequestError(
            localizedSm.custom("appointment.training_hours_not_configured", {
              className: classData.name,
              productName: product.name,
              productId: newProductId,
            })
          );
        }
      }

      // Validate start/end and time slot
      const sm = createServiceMessages(language);
      if ((payload.start && !newEnd) || (payload.end && !newStart)) {
        throw new BadRequestError(
          serviceMessages.validation.fieldsRequired("Both start and end dates")
        );
      }
      if (newStart && newEnd && trainingHour) {
        const diffMin = differenceInMinutes(parseISO(newEnd), parseISO(newStart));
        if (trainingHour.mins_per_hour > 0 && diffMin % trainingHour.mins_per_hour !== 0) {
          throw new BadRequestError(
            sm.custom("appointment.time_slot_not_divisible", {
              minutes: diffMin,
              minsPerHour: trainingHour.mins_per_hour,
            })
          );
        }
        // Check instructor availability
        const slotDay = format(parseISO(newStart), "EEEE", { locale: de });
        const isDayUnavailable = instructor.availability.some(
          e => e.day === slotDay && e.is_available === false
        );
        if (isDayUnavailable) {
          throw new ConflictError(
            `${instructor.first_name} ${instructor.last_name} ist am ${slotDay} nicht verfügbar`
          );
        }
        // Check for overlapping appointments
        const overlappingAppointment = instructor.training_appointments.find(appointment => {
          if (appointment.id === id) {
            return false;
          }
          const appointmentStart = parseISO(appointment.start.toISOString());
          const appointmentEnd = parseISO(appointment.end.toISOString());
          return areIntervalsOverlapping(
            { start: parseISO(newStart), end: parseISO(newEnd) },
            { start: appointmentStart, end: appointmentEnd },
            { inclusive: false }
          );
        });
        if (overlappingAppointment) {
          return { data: overlappingAppointment, isOverlapping: true };
        }
      }

      // --- Payment logic: refund/charge only for non-overlapping intervals ---

      const paymentRelevantChanged =
        newStudentId !== prevStudentId ||
        newProductId !== prevProductId ||
        newClassId !== prevClassId ||
        newStart !== prevStart ||
        newEnd !== prevEnd;

      if (
        paymentRelevantChanged &&
        prevStudentId &&
        prevProductId &&
        prevClassId &&
        prevStart &&
        prevEnd &&
        newStudentId &&
        newProductId &&
        newClassId &&
        priceListItem &&
        trainingHour &&
        newStart &&
        newEnd
      ) {
        // Fetch previous priceListItem and trainingHour
        const prevPriceListItem = await tx.priceListItem.findFirst({
          where: { class_id: prevClassId, entry_type_id: prevProductId },
        });
        const prevTrainingHour = await tx.trainingHours.findFirst({
          where: { class_id: prevClassId, product_id: prevProductId },
        });

        if (prevPriceListItem && prevTrainingHour) {
          // Calculate overlap and differences
          const prevStartDate = parseISO(prevStart);
          const prevEndDate = parseISO(prevEnd);
          const newStartDate = parseISO(newStart);
          const newEndDate = parseISO(newEnd);

          const prevMinutes = differenceInMinutes(prevEndDate, prevStartDate);
          const newMinutes = differenceInMinutes(newEndDate, newStartDate);
          const overlapMinutes = calculateOverlapMinutes(
            prevStartDate,
            prevEndDate,
            newStartDate,
            newEndDate
          );

          const refundMinutes = prevMinutes - overlapMinutes;
          const chargeMinutes = newMinutes - overlapMinutes;

          // Refund for time removed
          if (refundMinutes > 0) {
            const refundHours = refundMinutes / prevTrainingHour.mins_per_hour;
            const refundValue = new Prisma.Decimal(prevPriceListItem.main_class_price).mul(
              refundHours
            );
            await refundToOriginalPayer(tx, id, refundValue);

            // Update the appointment price to reflect the new total price (not the refund value)
            const newTotalHours = newMinutes / trainingHour.mins_per_hour;
            const newTotalPrice = new Prisma.Decimal(priceListItem.main_class_price).mul(
              newTotalHours
            );
            await tx.trainingAppointment.update({
              where: { id },
              data: { price: newTotalPrice },
            });
          }

          // Charge for time added
          if (chargeMinutes > 0) {
            const chargeHours = chargeMinutes / trainingHour.mins_per_hour;
            const chargeValue = new Prisma.Decimal(priceListItem.main_class_price).mul(chargeHours);
            await chargeStudentOrBenefactor(tx, newStudentId, chargeValue);
            await tx.trainingAppointment.update({
              where: { id },
              data: { price: chargeValue },
            });
          }
        }
      }

      // --- Handle completion logic ---
      if (payload.status && payload.status === TrainingAppointmentStatus.COMPLETED) {
        const localizedSmCompletion = createServiceMessages(language);

        if (!signatureId) {
          throw new BadRequestError(localizedSmCompletion.custom("appointment.signature_required"));
        }
        if (!payload.vehicle_mileage) {
          throw new BadRequestError(
            localizedSmCompletion.custom("appointment.vehicle_mileage_required")
          );
        }
        // If appointment has a vehicle, validate and update its mileage
        const vehicleId = payload.vehicle ?? current.vehicle_id;
        if (vehicleId && payload.vehicle_mileage) {
          const vehicle = await tx.vehicle.findUnique({
            where: { id: vehicleId },
            select: { current_millage: true },
          });
          const newMileage = parseInt(payload.vehicle_mileage, 10);
          const currentMileage = parseInt(vehicle?.current_millage || "0", 10);
          if (!isNaN(newMileage) && !isNaN(currentMileage) && newMileage < currentMileage) {
            throw new BadRequestError(
              localizedSmCompletion.custom("appointment.vehicle_mileage_must_be_greater", {
                newMileage: payload.vehicle_mileage,
                currentMileage: vehicle?.current_millage || "0",
              })
            );
          }
          await tx.vehicle.update({
            where: { id: vehicleId },
            data: { current_millage: payload.vehicle_mileage },
          });
        }

        // --- Update student's training progress ---
        // Only update progress if it hasn't been counted yet
        if (!current.progress_counted) {
          const studentId = payload.student ?? current.student_id;
          const classId = payload.class ?? current.class_id;
          // Find the relevant training hour for this appointment
          // Tries product_id match first, then falls back to type-based matching
          const trainingHour = await findTrainingHourForAppointment(
            classId,
            current.product_id,
            current.type,
            tx
          );
          if (studentId && classId && trainingHour) {
            // Find the student's training progress record
            const trainingProgress = await tx.trainingProgress.findFirst({
              where: {
                student_id: studentId,
                class_id: classId,
                training_hour_id: trainingHour.id,
              },
            });
            // Calculate units if not present
            const units = calculateUnitsFromDuration(
              payload.units ?? current.units,
              current.start,
              current.end,
              trainingHour.mins_per_hour
            );
            if (trainingProgress && units) {
              await tx.trainingProgress.update({
                where: { id: trainingProgress.id },
                data: {
                  completed_hours: { increment: units },
                },
              });
              // Mark this appointment as progress counted to prevent double updates
              await tx.trainingAppointment.update({
                where: { id },
                data: { progress_counted: true },
              });
            }
          }
        }

        // --- Handle deferred payment charging on completion ---
        // Only charge if payment_timing is DEFERRED and not already charged
        if (current.payment_timing === PaymentTiming.DEFERRED && !current.is_charged) {
          const priceValue = current.price;
          if (priceValue && new Prisma.Decimal(priceValue).greaterThan(0)) {
            // Fetch the student with benefactors for charging
            const studentForCharging = await tx.student.findUnique({
              where: { id: current.student_id },
              include: { benefactors: true },
            });

            if (studentForCharging) {
              // Calculate hours from appointment duration
              const appointmentStart =
                typeof current.start === "string" ? parseISO(current.start) : current.start;
              const appointmentEnd =
                typeof current.end === "string" ? parseISO(current.end) : current.end;
              const durationMin = differenceInMinutes(appointmentEnd, appointmentStart);

              // Get training hours config
              const trainingHourForCharging = await tx.trainingHours.findFirst({
                where: {
                  class_id: current.class_id,
                  product_id: current.product_id,
                },
              });
              const minsPerHour = trainingHourForCharging?.mins_per_hour || 45;
              const chargingHours = durationMin / minsPerHour;

              // Charge the student or benefactor
              await chargeStudentOrBenefactorOnCreate(
                tx,
                studentForCharging,
                studentForCharging.benefactors,
                new Prisma.Decimal(priceValue),
                chargingHours
              );

              // Mark as charged
              await tx.trainingAppointment.update({
                where: { id },
                data: { is_charged: true },
              });
            }
          }
        }

        // --- Payment reconciliation: verify and link Stripe payment if provided ---
        // If no payment_intent_id provided, check if a successful payment already exists
        // This handles retry after: payment succeeded but previous completion failed
        if (!payment_intent_id) {
          const existingPayment = await tx.stripePaymentIntent.findFirst({
            where: {
              appointment_id: id,
              status: "SUCCEEDED",
            },
            select: { stripe_payment_intent_id: true, amount: true },
          });
          if (existingPayment) {
            payment_intent_id = existingPayment.stripe_payment_intent_id;
            logger.info(
              `Auto-reconciled existing payment ${existingPayment.stripe_payment_intent_id} for appointment ${id}`
            );
          }
        }

        if (payment_intent_id) {
          logger.info(`🔍 Looking up payment intent: ${payment_intent_id}`);

          const stripePaymentIntent = await tx.stripePaymentIntent.findUnique({
            where: { stripe_payment_intent_id: payment_intent_id },
          });

          if (stripePaymentIntent) {
            logger.info(
              `📋 Found payment intent in database: status=${stripePaymentIntent.status}, id=${stripePaymentIntent.id}`
            );

            // Verify payment succeeded
            let paymentSucceeded = stripePaymentIntent.status === StripePaymentStatus.SUCCEEDED;

            // If status is not SUCCEEDED in our database, double-check with Stripe
            // This handles race conditions where capture succeeds but DB update is delayed
            if (!paymentSucceeded && stripePaymentIntent.status === StripePaymentStatus.PENDING) {
              logger.info(`🔄 Payment status is PENDING, verifying with Stripe...`);
              try {
                // Import stripe client dynamically to avoid circular deps
                const { getStripeClient } = await import("@/services/stripe/stripe-client.js");
                const stripe = await getStripeClient();
                const stripePI = await stripe.paymentIntents.retrieve(payment_intent_id);

                logger.info(`📡 Stripe reports status: ${stripePI.status}`);

                if (stripePI.status === "succeeded") {
                  // Update our database to match Stripe
                  await tx.stripePaymentIntent.update({
                    where: { id: stripePaymentIntent.id },
                    data: {
                      status: StripePaymentStatus.SUCCEEDED,
                      succeeded_at: new Date(),
                      amount_received: stripePI.amount_received
                        ? new Prisma.Decimal(stripePI.amount_received / 100)
                        : undefined,
                    },
                  });
                  logger.info(`✅ Synced payment intent status to SUCCEEDED in database`);
                  paymentSucceeded = true;
                }
              } catch (stripeErr) {
                logger.error(`❌ Failed to verify payment with Stripe:`, stripeErr);
              }
            }

            if (paymentSucceeded) {
              // Link the payment intent to this appointment if not already linked
              if (stripePaymentIntent.appointment_id !== id) {
                await tx.stripePaymentIntent.update({
                  where: { id: stripePaymentIntent.id },
                  data: { appointment_id: id },
                });
                logger.info(`💳 Linked payment intent ${payment_intent_id} to appointment ${id}`);
              }
              // Mark appointment as paid
              await tx.trainingAppointment.update({
                where: { id },
                data: { is_paid: true },
              });
              logger.info(
                `✅ Appointment ${id} marked as paid via Tap-to-Pay (${payment_intent_id})`
              );
            } else {
              logger.warn(
                `⚠️ Payment intent ${payment_intent_id} has status ${stripePaymentIntent.status}, expected SUCCEEDED`
              );
            }
          } else {
            logger.warn(`⚠️ Payment intent ${payment_intent_id} not found in database`);
          }
        }
      }

      // --- Handle status change from COMPLETED to another status ---
      if (
        payload.status &&
        payload.status !== TrainingAppointmentStatus.COMPLETED &&
        current.status === TrainingAppointmentStatus.COMPLETED &&
        current.progress_counted
      ) {
        // Reverse the progress counting if appointment was previously completed and counted
        const studentId = current.student_id;
        const classId = current.class_id;
        const trainingHour = await findTrainingHourForAppointment(
          classId,
          current.product_id,
          current.type,
          tx
        );

        if (studentId && classId && trainingHour) {
          const trainingProgress = await tx.trainingProgress.findFirst({
            where: {
              student_id: studentId,
              class_id: classId,
              training_hour_id: trainingHour.id,
            },
          });

          // Calculate units to deduct
          const units = calculateUnitsFromDuration(
            current.units,
            current.start,
            current.end,
            trainingHour.mins_per_hour
          );

          if (trainingProgress && units) {
            // Deduct the previously counted hours
            await tx.trainingProgress.update({
              where: { id: trainingProgress.id },
              data: {
                completed_hours: {
                  decrement: units,
                },
              },
            });
            // Reset progress_counted flag
            await tx.trainingAppointment.update({
              where: { id },
              data: { progress_counted: false },
            });
          }
        }
      }

      // Calculate units if completing and not already set
      if (
        payload.status === TrainingAppointmentStatus.COMPLETED &&
        !payload.units &&
        !current.units &&
        current.start &&
        current.end
      ) {
        const completionStart =
          typeof current.start === "string" ? parseISO(current.start) : current.start;
        const completionEnd = typeof current.end === "string" ? parseISO(current.end) : current.end;
        const completionDuration = differenceInMinutes(completionEnd, completionStart);
        const completionTrainingHr = await tx.trainingHours.findFirst({
          where: {
            class_id: current.class_id,
            OR: [{ product_id: current.product_id }, { product_id: null }],
          },
          orderBy: { product_id: "desc" },
        });
        const completionMinsPerUnit =
          completionTrainingHr?.mins_per_hour && completionTrainingHr.mins_per_hour > 0
            ? completionTrainingHr.mins_per_hour
            : 45;
        payload.units = completionDuration / completionMinsPerUnit;
      }

      // Update appointment
      const updatedAppointment = await tx.trainingAppointment.update({
        where: { id },
        data: {
          ...payload,
          ...(signatureId && {
            signature: { connect: { id: signatureId } },
            signed_at: new Date(),
          }),
          ...(payload.instructor && {
            instructor: { connect: { id: payload.instructor } },
          }),
          ...(payload.class && { class: { connect: { id: payload.class } } }),
          ...(payload.student && {
            student: { connect: { id: payload.student } },
          }),
          ...(payload.vehicle && {
            vehicle: { connect: { id: payload.vehicle } },
          }),
          ...(payload.payments && {
            payments: { connect: payload.payments.map(id => ({ id })) },
          }),
          ...(product_id && { product: { connect: { id: product_id } } }),
        },
        include: trainingAppointmentInclude,
      });
      return { data: updatedAppointment, isOverlapping: false };
    },
    {
      maxWait: 10000, // how long to wait for a connection (ms)
      timeout: 10000, // total transaction timeout (ms)
    }
  );
}

// =============================================================================
// Appointment Action Functions (Start, Complete, No-Show, Cancel)
// =============================================================================

const START_LESSON_WINDOW_MINUTES = 15;
const COMPLETE_LESSON_WINDOW_MINUTES = 15;

interface StartLessonResult {
  success: boolean;
  message: string;
  appointment: TrainingAppointment | null;
}

interface CompleteLessonResult {
  success: boolean;
  message: string;
  appointment: TrainingAppointment | null;
}

interface MarkNoShowResult {
  success: boolean;
  message: string;
  appointment: TrainingAppointment | null;
  feeApplied?: boolean;
  feePercent?: number;
}

interface CancelAppointmentResult {
  success: boolean;
  message: string;
  appointment: TrainingAppointment | null;
  isLateCancellation: boolean;
  feePercent?: number;
}

/**
 * Start a driving lesson appointment
 * - Validates appointment exists and belongs to instructor
 * - Validates status is PLANNED
 * - Validates within 15 minutes of start time
 * - Validates student documents are signed
 * - Updates status to IN_PROGRESS
 */
async function startLesson(
  appointmentId: string,
  instructorId: string,
  language: string = "de"
): Promise<StartLessonResult> {
  const localizedSm = createServiceMessages(language);

  return await prisma.$transaction(async tx => {
    // Fetch appointment with student and documents
    const appointment = await tx.trainingAppointment.findUnique({
      where: { id: appointmentId, deleted_at: null },
      include: {
        student: {
          include: {
            documents: {
              where: { deleted_at: null },
              include: { template: true },
            },
          },
        },
        instructor: true,
      },
    });

    if (!appointment) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Appointment"));
    }

    // Validate instructor owns this appointment
    if (appointment.instructor_id !== instructorId) {
      throw new BadRequestError(serviceMessages.validation.recordNotFound("Appointment"));
    }

    // Validate status is PLANNED
    if (appointment.status !== TrainingAppointmentStatus.PLANNED) {
      throw new BadRequestError(localizedSm.booking.cannotStartNotPlanned(appointment.status));
    }

    // Validate within start window (15 minutes before start time)
    const now = new Date();
    const appointmentStart = new Date(appointment.start);
    const minutesUntilStart = differenceInMinutes(appointmentStart, now);

    if (minutesUntilStart > START_LESSON_WINDOW_MINUTES) {
      throw new BadRequestError(
        localizedSm.booking.cannotStartTooEarly(START_LESSON_WINDOW_MINUTES)
      );
    }

    // Validate student documents are signed
    const unsignedDocs = appointment.student.documents.filter(
      doc =>
        doc.template?.requires_signature &&
        doc.status !== "SIGNED" &&
        doc.template?.status === "ACTIVE"
    );

    if (unsignedDocs.length > 0) {
      const docNames = unsignedDocs.map(d => d.template?.name || "Unknown").join(", ");
      throw new BadRequestError(localizedSm.booking.documentsNotSigned(docNames));
    }

    // Update appointment to IN_PROGRESS
    const updatedAppointment = await tx.trainingAppointment.update({
      where: { id: appointmentId },
      data: {
        status: TrainingAppointmentStatus.IN_PROGRESS,
        started_at: now,
      },
      include: trainingAppointmentInclude,
    });

    return {
      success: true,
      message: localizedSm.booking.lessonStarted(),
      appointment: updatedAppointment,
    };
  });
}

/**
 * Complete a driving lesson appointment
 * - Validates appointment exists and belongs to instructor
 * - Validates status is IN_PROGRESS
 * - Validates within 15 minutes of end time
 * - Reconciles with Stripe payment if payment_intent_id provided
 * - Updates status to COMPLETED
 */
async function completeLesson(
  appointmentId: string,
  instructorId: string,
  notes?: string,
  language: string = "de",
  paymentIntentId?: string
): Promise<CompleteLessonResult> {
  const localizedSm = createServiceMessages(language);

  // Run the main transaction
  const result = await prisma.$transaction(async tx => {
    const appointment = await tx.trainingAppointment.findUnique({
      where: { id: appointmentId, deleted_at: null },
      include: {
        instructor: true,
        student: {
          include: {
            benefactors: true,
          },
        },
      },
    });

    if (!appointment) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Appointment"));
    }

    // Validate instructor owns this appointment
    if (appointment.instructor_id !== instructorId) {
      throw new BadRequestError(serviceMessages.validation.recordNotFound("Appointment"));
    }

    // Validate status is IN_PROGRESS
    if (appointment.status !== TrainingAppointmentStatus.IN_PROGRESS) {
      throw new BadRequestError(
        localizedSm.booking.cannotCompleteNotInProgress(appointment.status)
      );
    }

    // Validate within completion window (15 minutes before scheduled end time)
    const now = new Date();
    const appointmentEnd = new Date(appointment.end);
    const minutesUntilEnd = differenceInMinutes(appointmentEnd, now);

    if (minutesUntilEnd > COMPLETE_LESSON_WINDOW_MINUTES) {
      throw new BadRequestError(
        localizedSm.booking.cannotCompleteTooEarly(COMPLETE_LESSON_WINDOW_MINUTES)
      );
    }

    // Payment reconciliation: verify and link Stripe payment if provided
    // If no paymentIntentId provided, check if a successful payment already exists
    // This handles retry after: payment succeeded but previous completion failed
    let paymentIntentIdResolved = paymentIntentId;
    if (!paymentIntentIdResolved) {
      const existingPayment = await tx.stripePaymentIntent.findFirst({
        where: {
          appointment_id: appointmentId,
          status: "SUCCEEDED",
        },
        select: { stripe_payment_intent_id: true, amount: true },
      });
      if (existingPayment) {
        paymentIntentIdResolved = existingPayment.stripe_payment_intent_id;
        logger.info(
          `Auto-reconciled existing payment ${existingPayment.stripe_payment_intent_id} for appointment ${appointmentId}`
        );
      }
    }

    let paymentVerified = false;
    if (paymentIntentIdResolved) {
      const stripePaymentIntent = await tx.stripePaymentIntent.findUnique({
        where: { stripe_payment_intent_id: paymentIntentIdResolved },
      });

      if (stripePaymentIntent) {
        // Verify payment succeeded
        if (stripePaymentIntent.status === StripePaymentStatus.SUCCEEDED) {
          paymentVerified = true;

          // Link the payment intent to this appointment if not already linked
          if (stripePaymentIntent.appointment_id !== appointmentId) {
            await tx.stripePaymentIntent.update({
              where: { id: stripePaymentIntent.id },
              data: { appointment_id: appointmentId },
            });
            logger.info(
              `💳 Linked payment intent ${paymentIntentIdResolved} to appointment ${appointmentId}`
            );
          }
        } else {
          logger.warn(
            `⚠️ Payment intent ${paymentIntentIdResolved} has status ${stripePaymentIntent.status}, expected SUCCEEDED`
          );
        }
      } else {
        logger.warn(`⚠️ Payment intent ${paymentIntentIdResolved} not found in database`);
      }
    }

    // Check if we need to charge on completion
    const billingTiming = await getBillingTiming(tx);
    const priceValue = appointment.price
      ? new Prisma.Decimal(appointment.price)
      : new Prisma.Decimal(0);

    // Don't charge if payment was already collected via Tap-to-Pay
    const shouldChargeNow =
      billingTiming === "ON_COMPLETION" &&
      !appointment.is_charged &&
      !paymentVerified &&
      priceValue.greaterThan(0);

    // Calculate hours/units for charging and saving
    let chargeApplied = false;
    const start = new Date(appointment.start);
    const end = new Date(appointment.end);
    const durationMinutes = differenceInMinutes(end, start);

    // Find training hour config for accurate unit calculation
    const completionTrainingHour = await tx.trainingHours.findFirst({
      where: {
        class_id: appointment.class_id,
        OR: [{ product_id: appointment.product_id }, { product_id: null }],
      },
      orderBy: { product_id: "desc" },
    });
    const minsPerUnit =
      completionTrainingHour?.mins_per_hour && completionTrainingHour.mins_per_hour > 0
        ? completionTrainingHour.mins_per_hour
        : 45; // Standard 45-min training unit fallback
    const calculatedUnits = durationMinutes / minsPerUnit;

    if (shouldChargeNow && appointment.student) {
      // Charge the student or benefactor
      await chargeStudentOrBenefactorOnCreate(
        tx,
        appointment.student,
        appointment.student.benefactors,
        priceValue,
        calculatedUnits
      );
      chargeApplied = true;
    }

    // Update appointment to COMPLETED
    // Mark as is_paid if payment was verified via Tap-to-Pay
    // Mark as is_charged if we charged the balance now
    const updatedAppointment = await tx.trainingAppointment.update({
      where: { id: appointmentId },
      data: {
        status: TrainingAppointmentStatus.COMPLETED,
        completed_at: now,
        units: calculatedUnits,
        ...(notes && { instructor_notes: notes }),
        ...(chargeApplied && { is_charged: true }),
        ...(paymentVerified && { is_paid: true }),
      },
      include: trainingAppointmentInclude,
    });

    if (paymentVerified) {
      logger.info(
        `✅ Appointment ${appointmentId} marked as paid via Tap-to-Pay (${paymentIntentIdResolved})`
      );
    }

    // --- Update student's training progress ---
    // Only update progress if it hasn't been counted yet (prevents double-counting)
    if (!appointment.progress_counted) {
      const studentId = appointment.student_id;
      const classId = appointment.class_id;

      // Find the relevant training hour configuration for this appointment
      // Tries product_id match first, then falls back to type-based matching
      const trainingHour = await findTrainingHourForAppointment(
        classId,
        appointment.product_id,
        appointment.type,
        tx
      );

      if (studentId && classId && trainingHour) {
        // Find the student's training progress record
        const trainingProgress = await tx.trainingProgress.findFirst({
          where: {
            student_id: studentId,
            class_id: classId,
            training_hour_id: trainingHour.id,
          },
        });

        // Calculate units based on appointment duration
        let units = appointment.units;
        if (!units && appointment.start && appointment.end && trainingHour.mins_per_hour > 0) {
          const start =
            typeof appointment.start === "string" ? parseISO(appointment.start) : appointment.start;
          const end =
            typeof appointment.end === "string" ? parseISO(appointment.end) : appointment.end;
          const diffMin = differenceInMinutes(end, start);
          units = diffMin / trainingHour.mins_per_hour;
        }

        // Fallback: if units is still 0/null, calculate from appointment duration using 45-min standard
        if (!units && appointment.start && appointment.end) {
          const start =
            typeof appointment.start === "string" ? parseISO(appointment.start) : appointment.start;
          const end =
            typeof appointment.end === "string" ? parseISO(appointment.end) : appointment.end;
          const diffMin = differenceInMinutes(end, start);
          units = Math.ceil(diffMin / 45); // Standard 45-min training unit
        }

        if (trainingProgress && units) {
          // Increment the student's completed hours
          await tx.trainingProgress.update({
            where: { id: trainingProgress.id },
            data: {
              completed_hours: { increment: units },
            },
          });

          // Mark this appointment as progress counted to prevent double updates
          await tx.trainingAppointment.update({
            where: { id: appointmentId },
            data: { progress_counted: true },
          });

          logger.info(
            `📊 Training progress updated for student ${studentId}: +${units} hours (type: ${appointment.type} → ${trainingHour.type}, appointment ${appointmentId})`
          );
        } else {
          logger.warn(
            `⚠️ Training progress NOT updated for appointment ${appointmentId}: trainingProgress=${!!trainingProgress}, units=${units}`
          );
        }
      } else {
        logger.warn(
          `⚠️ No matching TrainingHours found for appointment ${appointmentId} (class=${classId}, product=${appointment.product_id}, type=${appointment.type})`
        );
      }
    }

    // Create SERVICE invoice for ON_COMPLETION billing
    // IMPORTANT: No try/catch - if invoice creation fails, the entire transaction
    // (including the charge and status update) will be rolled back. This ensures data integrity.
    let invoiceId: string | undefined;
    if (shouldChargeNow && appointment.student) {
      const benefactor = appointment.student.benefactors?.[0];

      const invoiceResult = await createAppointmentInvoiceWithTx(tx, {
        appointment_id: appointmentId,
        student_id: appointment.student_id,
        benefactor_id: benefactor?.id,
        product_id: appointment.product_id || "",
        class_id: appointment.class_id,
        units: calculatedUnits,
        price_per_unit: priceValue,
        billing_timing: "ON_COMPLETION",
        completed_date: now,
      });
      invoiceId = invoiceResult.invoice_id;
      logger.info(
        `📄 Invoice ${invoiceResult.invoice_number} created for completed lesson ${appointmentId}`
      );
    }

    return {
      success: true,
      message: localizedSm.booking.lessonCompleted(),
      appointment: updatedAppointment,
      invoiceId,
    };
  });

  // Send invoice email AFTER transaction commits successfully
  // This ensures the invoice exists before we try to email it
  if (result.invoiceId) {
    try {
      await sendInvoiceEmail({
        invoiceId: result.invoiceId,
        templateType: "invoice",
      });
      logger.info(`📧 Invoice email sent for invoice ${result.invoiceId}`);
    } catch (emailError) {
      // Log but don't fail - the lesson completion succeeded
      logger.error("Failed to send invoice email after lesson completion:", emailError);
    }
  }

  // Check if all training requirements are now complete → auto-generate Ausbildungsbescheinigung
  // Fire-and-forget: do not block or fail the lesson completion response
  if (result.appointment?.student_id && result.appointment?.class_id) {
    const studentId = result.appointment.student_id;
    const classId = result.appointment.class_id;

    checkTrainingCompletion(studentId, classId)
      .then(async completion => {
        if (!completion.allComplete) {
          return;
        }

        logger.info(
          `🎓 All training requirements complete for student ${studentId}, class ${completion.className} — generating Ausbildungsbescheinigung`
        );

        // Look up student's branch for PDF generation
        const student = await prisma.student.findUnique({
          where: { id: studentId },
          select: { branch_id: true },
        });

        if (!student?.branch_id) {
          logger.warn(
            `Cannot auto-generate Ausbildungsbescheinigung: student ${studentId} has no branch assigned`
          );
          return;
        }

        await generateAusbildungsnachweisPDF({
          studentId,
          classId,
          branchId: student.branch_id,
        });

        logger.info(
          `📄 Ausbildungsbescheinigung auto-generated for student ${studentId}, class ${completion.className}`
        );
      })
      .catch(certError => {
        // Log but never fail - the lesson completion already succeeded
        logger.error("Failed to auto-generate Ausbildungsbescheinigung:", certError);
      });
  }

  return {
    success: result.success,
    message: result.message,
    appointment: result.appointment,
  };
}

/**
 * Mark student as no-show for an appointment
 * - Validates appointment exists and belongs to instructor
 * - Validates status is IN_PROGRESS
 * - Applies no-show fee if configured
 * - Updates status to NO_SHOW
 */
async function markNoShow(
  appointmentId: string,
  instructorId: string,
  notes?: string,
  language: string = "de"
): Promise<MarkNoShowResult> {
  const localizedSm = createServiceMessages(language);

  return await prisma.$transaction(async tx => {
    const appointment = await tx.trainingAppointment.findUnique({
      where: { id: appointmentId, deleted_at: null },
      include: {
        instructor: {
          include: {
            branches: true,
          },
        },
        student: {
          include: {
            benefactors: true,
          },
        },
      },
    });

    if (!appointment) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Appointment"));
    }

    // Validate instructor owns this appointment
    if (appointment.instructor_id !== instructorId) {
      throw new BadRequestError(serviceMessages.validation.recordNotFound("Appointment"));
    }

    // Validate status is IN_PROGRESS
    if (appointment.status !== TrainingAppointmentStatus.IN_PROGRESS) {
      throw new BadRequestError(
        localizedSm.booking.cannotMarkNoShowNotInProgress(appointment.status)
      );
    }

    // Get no-show fee configuration from branch
    const noShowFeePercent = appointment.instructor?.branches?.[0]?.no_show_fee_percent ?? 100;

    // Apply no-show fee if configured and appointment has a price
    let feeApplied = false;
    if (noShowFeePercent > 0 && appointment.price && !appointment.price.isZero()) {
      // Fee is kept (not refunded) - the student already paid when booking
      // If fee is < 100%, we refund the difference
      if (noShowFeePercent < 100) {
        const refundPercent = 100 - noShowFeePercent;
        const refundAmount = new Prisma.Decimal(appointment.price).mul(refundPercent).div(100);
        await refundToOriginalPayer(tx, appointmentId, refundAmount);
      }
      feeApplied = true;
    }

    // Update appointment to NO_SHOW
    const updatedAppointment = await tx.trainingAppointment.update({
      where: { id: appointmentId },
      data: {
        status: TrainingAppointmentStatus.NO_SHOW,
        completed_at: new Date(),
        ...(notes && { instructor_notes: notes }),
      },
      include: trainingAppointmentInclude,
    });

    return {
      success: true,
      message: localizedSm.booking.studentMarkedNoShow(),
      appointment: updatedAppointment,
      feeApplied,
      feePercent: noShowFeePercent,
    };
  });
}

/**
 * Cancel an appointment (by instructor or student)
 * - Validates appointment exists
 * - Validates status allows cancellation (PLANNED only)
 * - Validates appointment is not in the past
 * - Handles late cancellation fee if within cancellation window
 * - Updates status to CANCELLED
 */
async function cancelAppointment(
  appointmentId: string,
  userId: string,
  role: "INSTRUCTOR" | "STUDENT",
  reason?: string,
  language: string = "de"
): Promise<CancelAppointmentResult> {
  const localizedSm = createServiceMessages(language);

  const result = await prisma.$transaction(async tx => {
    const appointment = await tx.trainingAppointment.findUnique({
      where: { id: appointmentId, deleted_at: null },
      include: {
        instructor: {
          include: {
            branches: true,
            user: true,
          },
        },
        student: {
          include: {
            benefactors: true,
            user: true,
          },
        },
      },
    });

    if (!appointment) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Appointment"));
    }

    // Validate the user has permission to cancel
    if (role === "INSTRUCTOR" && appointment.instructor?.user?.id !== userId) {
      throw new BadRequestError(serviceMessages.validation.recordNotFound("Appointment"));
    }
    if (role === "STUDENT" && appointment.student?.user?.id !== userId) {
      throw new BadRequestError(serviceMessages.validation.recordNotFound("Appointment"));
    }

    // Validate status allows cancellation
    if (
      appointment.status !== TrainingAppointmentStatus.PLANNED &&
      appointment.status !== TrainingAppointmentStatus.PENDING
    ) {
      throw new BadRequestError(localizedSm.booking.cannotCancelStatus(appointment.status));
    }

    // Validate appointment is not in the past
    const now = new Date();
    const appointmentStart = new Date(appointment.start);
    if (appointmentStart < now) {
      throw new BadRequestError(localizedSm.booking.cannotCancelPastAppointment());
    }

    // Calculate hours until appointment start
    const hoursUntilStart = differenceInMinutes(appointmentStart, now) / 60;

    // Get cancellation policy from company settings (with branch fallback)
    const instructorBranch = appointment.instructor?.branches?.[0];
    const branchFallback = instructorBranch
      ? {
          cancellation_window_hours: instructorBranch.cancellation_window_hours,
          late_cancellation_fee_percent: instructorBranch.late_cancellation_fee_percent,
        }
      : null;

    const policyResult = await getCancellationPolicy(tx, hoursUntilStart, branchFallback);
    const { feePercent, isLateCancellation, matchedTier } = policyResult;

    // Log matched tier for debugging
    if (matchedTier) {
      logger.debug(
        `Cancellation policy tier matched: ${matchedTier.hours_before}h → ${matchedTier.fee_percent}% fee`,
        { appointmentId: appointment.id, hoursUntilStart, matchedTier }
      );
    }

    // Handle refund/fee based on cancellation timing
    let refundResult: RefundResult | null = null;

    if (appointment.price && !appointment.price.isZero()) {
      if (feePercent > 0) {
        // Late cancellation - apply fee
        if (feePercent < 100) {
          // Partial refund
          const refundPercent = 100 - feePercent;
          const refundAmount = new Prisma.Decimal(appointment.price).mul(refundPercent).div(100);
          refundResult = await refundToOriginalPayer(tx, appointmentId, refundAmount);
        }
        // If fee is 100%, no refund needed - amount is already charged
      } else {
        // Normal cancellation - full refund
        refundResult = await refundToOriginalPayer(tx, appointmentId, appointment.price);
      }
    }

    // Update appointment to CANCELLED
    const updatedAppointment = await tx.trainingAppointment.update({
      where: { id: appointmentId },
      data: {
        status: TrainingAppointmentStatus.CANCELLED,
        cancelled_at: now,
        cancelled_by: role === "INSTRUCTOR" ? "INSTRUCTOR" : "STUDENT",
        cancellation_reason: reason,
        is_late_cancellation: isLateCancellation,
        is_payment_refunded: feePercent < 100,
      },
      include: trainingAppointmentInclude,
    });

    // Build response message
    const message =
      isLateCancellation && feePercent > 0
        ? localizedSm.booking.appointmentCancelledWithFee(feePercent)
        : localizedSm.booking.appointmentCancelled();

    return {
      success: true,
      message,
      appointment: updatedAppointment,
      isLateCancellation,
      feePercent: isLateCancellation ? feePercent : undefined,
      refundResult, // Include refund info for Gutschrift creation
    };
  });

  // After transaction completes, create Gutschrift (credit note) if needed
  let gutschriftCreated = false;
  if (result.refundResult?.needsGutschrift && result.refundResult.invoiceId) {
    try {
      const cancellationReason =
        reason || (result.isLateCancellation ? "Verspätete Stornierung" : "Stornierung");
      await createAppointmentCreditNote(
        result.refundResult.invoiceId,
        result.refundResult.refundAmount,
        cancellationReason
      );
      gutschriftCreated = true;
      console.log(
        `✅ Gutschrift created for cancelled appointment ${appointmentId}: ${result.refundResult.refundAmount.toString()} EUR`
      );
    } catch (gutschriftError) {
      // Log but don't fail the cancellation if Gutschrift fails
      console.error(
        `⚠️ Failed to create Gutschrift for appointment ${appointmentId}:`,
        gutschriftError
      );
    }
  }

  // Void/delete any associated invoices
  // - For PAID invoices: Void only after Gutschrift is created (paper trail)
  // - For SENT/OVERDUE invoices: Void (no payment, no Gutschrift needed)
  // - For DRAFT invoices: Soft delete (never sent to customer)
  try {
    const cancellationReason =
      reason || (result.isLateCancellation ? "Verspätete Stornierung" : "Stornierung");
    await voidAppointmentInvoice(
      appointmentId,
      `Termin storniert: ${cancellationReason}`,
      { userId },
      {
        includePaid: gutschriftCreated, // Only void PAID invoices if Gutschrift was created
        softDeleteDrafts: true, // Soft delete drafts instead of voiding
      }
    );
  } catch (voidError) {
    // Log but don't fail the cancellation if invoice voiding fails
    console.error(`⚠️ Failed to void invoice for appointment ${appointmentId}:`, voidError);
  }

  // Return result without internal refundResult
  return {
    success: result.success,
    message: result.message,
    appointment: result.appointment,
    isLateCancellation: result.isLateCancellation,
    feePercent: result.feePercent,
  };
}

export {
  getAllTrainingAppointments,
  createDriveAppointment,
  getTrainingAppointment,
  createTestAppointment,
  updateDriveAppointment,
  updateTestAppointment,
  deleteTrainingAppointments,
  checkTrainingAppointmentExist,
  validateTrainingAppointmentExist,
  // Appointment action functions
  startLesson,
  completeLesson,
  markNoShow,
  cancelAppointment,
  // Training progress helpers (exported for testing)
  mapAppointmentTypeToTrainingHoursType,
  findTrainingHourForAppointment,
  // Constants
  START_LESSON_WINDOW_MINUTES,
  COMPLETE_LESSON_WINDOW_MINUTES,
};
