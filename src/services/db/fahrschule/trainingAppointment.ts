import {
  Class,
  DrivingInstructor,
  PaymentTiming,
  PriceListEntryType,
  PriceListItem,
  Prisma,
  Student,
  TestPlanner,
  TrainingAppointment,
  TrainingAppointmentStatus,
  TrainingHours,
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
} from "@/services/utils/training-appointment/index.js";
import { trainingAppointmentInclude } from "./include-objects.js";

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

// Create new training appointment
async function createTestAppointment(payload: TrainingAppointmentBody): Promise<
  TrainingAppointment & {
    student: Student;

    instructor?: DrivingInstructor;
    test_info?: TestPlanner;
  }
> {
  // First, check if student has all required documents signed
  await validateStudentDocumentsForActivity(payload.student, "test_appointment");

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
        select: { tests: true },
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

      // Set default end time.
      const endTime = addMinutes(new Date(payload.start), 45).toISOString();
      payload = {
        ...payload,
        end: endTime,
      };

      // Prepare create data object
      const crateData: any = {
        start: payload.start,
        end: payload.end,
        type: payload.type,
        class_id: payload.class, // Assign the first class ID
        test_info_id: payload.test_info,
        instructor_id: payload.instructor,
        notes: payload.notes,
        student_id: payload.student,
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

      return appointment;
    },
    {
      maxWait: 10000, // 10 seconds
      timeout: 15000, // 15 seconds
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

async function createDriveAppointment(payload: IRegisterDriveAppointment, language: string = "en") {
  // First, check if student has all required documents signed
  await validateStudentDocumentsForActivity(payload.student, "appointment");

  return await prisma.$transaction(
    async tx => {
      const instructor = await tx.drivingInstructor.findUnique({
        where: { id: payload.instructor, deleted_at: null },
        select: {
          training_appointments: { where: { deleted_at: null } },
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
              branch: true,
              payment_method: true,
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

      const trainingHour = await tx.trainingHours.findFirst({
        where: { class_id: payload.class, product_id: payload.product_id },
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

      if (diffMin % trainingHour.mins_per_hour !== 0) {
        throw new BadRequestError(
          localizedSm.custom("appointment.time_slot_not_divisible", {
            minutes: diffMin,
            minsPerHour: trainingHour.mins_per_hour,
          })
        );
      }

      const dayLocale = language === "de" ? de : undefined;
      const slotDay = format(start, "EEEE", { locale: dayLocale });
      const hours = diffMin / trainingHour.mins_per_hour;

      const price = new Prisma.Decimal(priceListItem.main_class_price).mul(hours);

      const { payer_student_id, payer_benefactor_id } = await chargeStudentOrBenefactorOnCreate(
        tx,
        student,
        student.benefactors,
        price,
        hours
      );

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

        return { data: updatedStudent.appointments[0], isOverlapping: false };
      } else {
        return { data: isAvailable, isOverlapping: true };
      }
    },
    {
      maxWait: 10000, // 10 seconds
      timeout: 15000, // 15 seconds
    }
  );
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
    }
  >,
  language: string = "en"
) {
  const { product_id, signatureId, ...payload } = data;
  return await prisma.$transaction(
    async tx => {
      // Fetch the current appointment from DB
      const current = await tx.trainingAppointment.findUnique({
        where: { id },
        include: {
          instructor: {
            include: {
              availability: true,
              training_appointments: true,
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

      // Validate price list item and training hour for new values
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

        trainingHour = await tx.trainingHours.findFirst({
          where: { class_id: newClassId, product_id: newProductId },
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
      if ((payload.start && !newEnd) || (payload.end && !newStart)) {
        throw new BadRequestError(
          serviceMessages.validation.fieldsRequired("Both start and end dates")
        );
      }
      if (newStart && newEnd && trainingHour) {
        const diffMin = differenceInMinutes(parseISO(newEnd), parseISO(newStart));
        if (diffMin % trainingHour.mins_per_hour !== 0) {
          throw new BadRequestError(
            `Die gewählte Zeitspanne (${diffMin} Minuten) ist nicht durch die für diese Klasse und diesen Produkttyp festgelegte Ausbildungsstundenlänge (${trainingHour.mins_per_hour} Minuten) teilbar.`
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
        if (!signatureId) {
          throw new BadRequestError(
            "Unterschrift (PNG-Datei) ist erforderlich, um den Termin als abgeschlossen zu markieren."
          );
        }
        if (!payload.vehicle_mileage) {
          throw new BadRequestError(
            "Fahrzeugkilometerstand ist erforderlich, um den Termin als abgeschlossen zu markieren."
          );
        }
        // If appointment has a vehicle, update its mileage
        const vehicleId = payload.vehicle ?? current.vehicle_id;
        if (vehicleId && payload.vehicle_mileage) {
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
          const trainingHour = await tx.trainingHours.findFirst({
            where: { class_id: classId, product_id: current.product_id },
          });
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
            let units = payload.units ?? current.units;
            if (!units && current.start && current.end && trainingHour.mins_per_hour) {
              const start =
                typeof current.start === "string" ? parseISO(current.start) : current.start;
              const end = typeof current.end === "string" ? parseISO(current.end) : current.end;
              const diffMin = differenceInMinutes(end, start);
              units = diffMin / trainingHour.mins_per_hour;
            }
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
        const trainingHour = await tx.trainingHours.findFirst({
          where: { class_id: classId, product_id: current.product_id },
        });

        if (studentId && classId && trainingHour) {
          const trainingProgress = await tx.trainingProgress.findFirst({
            where: {
              student_id: studentId,
              class_id: classId,
              training_hour_id: trainingHour.id,
            },
          });

          // Calculate units to deduct
          let units = current.units;
          if (!units && current.start && current.end && trainingHour.mins_per_hour) {
            const start =
              typeof current.start === "string" ? parseISO(current.start) : current.start;
            const end = typeof current.end === "string" ? parseISO(current.end) : current.end;
            const diffMin = differenceInMinutes(end, start);
            units = diffMin / trainingHour.mins_per_hour;
          }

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
};
