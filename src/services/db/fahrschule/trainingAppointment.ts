import {
  DrivingInstructor,
  Student,
  TestPlanner,
  TrainingAppointment,
  TrainingPayment,
} from "@prisma/client";
import {
  IRegisterDriveAppointment,
  ITrainingAppointment,
} from "../../../controllers/fahrschule/appointmentController.js";
import { messages } from "../../../config/messages.js";
import { getVehicle } from "./vehicles.js";
import { getStudentService } from "./students.js";
import { getClass } from "./classes.js";
import {
  DrivingAppointmentTypes,
  ExamStatus,
  TrainingTestAppointmentStatus,
  TrainingTestType,
} from "../../Types/index.js";
import { cleanObject } from "../../../utils/cleanObjects.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../../middleware/appError.js";
import {
  addMinutes,
  areIntervalsOverlapping,
  format,
  isFuture,
  parseISO,
} from "date-fns";
import { de } from "date-fns/locale";
import prisma from "../../../prismaClient.js";
import { getInstructor } from "./instructors.js";
import { checkPaymentMethodExist } from "./paymentMethods.js";

// Return all training appointments
async function getAllTrainingAppointments() {
  const record = await prisma.trainingAppointment.findMany({
    where: { deleted_at: null },
    include: {
      test_info: true,
      payments: true,
      instructor: true,
      student: true,
      vehicle: true,
    },
  });
  return record;
}

// Return single training appointment
async function getTrainingAppointment(id: string) {
  validateTrainingAppointmentExist(id);

  const record = await prisma.trainingAppointment.findUnique({
    where: { id: id, deleted_at: null },
    include: {
      test_info: true,
      payments: true,
      instructor: true,
      student: true,
      vehicle: true,
    },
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
    payments?: TrainingPayment[];
    instructor?: DrivingInstructor;
    test_info?: TestPlanner;
  }
> {
  const result = await prisma.$transaction(async (prisma) => {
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
      include: {
        student: true,
        payments: true,
        instructor: true,
        test_info: true,
      },
    });

    return updatedAppointment;
  });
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
  classes?: string[];
};

// Create new training appointment
async function createTestAppointment(payload: TrainingAppointmentBody): Promise<
  TrainingAppointment & {
    student: Student;
    payments?: TrainingPayment[];
    instructor?: DrivingInstructor;
    test_info?: TestPlanner;
  }
> {
  const result = await prisma.$transaction(async (prisma) => {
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

    // Check that there's no unconcluded tests
    student.tests.forEach((test) => {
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
      payload.type.toLocaleLowerCase() ===
        TrainingTestType.Practical.toLocaleLowerCase() ||
      payload.type.toLocaleLowerCase() ===
        TrainingTestType.Theory.toLocaleLowerCase()
    ) {
      // Check for open seat
      if (
        test.seats_booked >= test.seats_available ||
        test.students.length >= test.seats_available
      ) {
        throw new ConflictError(messages.fullyBooked);
      }

      const studentExists = test.students.some((s) => s.id === payload.student);

      if (studentExists) {
        throw new ConflictError(messages.alreadyBooked);
      }
    }

    // Set default end time.
    const endTime = addMinutes(new Date(payload.start), 45).toISOString();
    payload = {
      ...payload,
      end: endTime,
      classes: test.classes.map((x) => x.id),
    };

    // Prepare create data object
    const crateData: any = {
      start: payload.start,
      end: payload.end,
      type: payload.type,
      class_id: payload.classes[0], // Assign the first class ID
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
      include: {
        student: true,
        payments: true,
        test_info: true,
        instructor: true,
      },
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
  });

  return result;
}

// Delete training appointment
async function deleteTrainingAppointments(ids: string[]): Promise<boolean> {
  validateTrainingAppointmentExist(ids);

  await prisma.trainingAppointment.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date().toISOString() },
  });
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
  ids: string | string[]
): Promise<void> {
  if (!ids) throw new BadRequestError("Provide an appointment id.");

  if (Array.isArray(ids)) {
    const records = await prisma.trainingAppointment.findMany({
      where: {
        id: { in: ids },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Check that all ids are valid
    if (records.length < ids.length) {
      // Extract missing ids
      const appointments = records.map((x) => x.id);
      const invalidIds = ids.filter((id) => !appointments.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(
          `Invalid appointment ids: ${invalidIds.join(", ")}`
        );
      }
    }
  } else {
    const record = await prisma.trainingAppointment.findUnique({
      where: { id: ids },
    });

    if (!record) throw new NotFoundError(`Invalid appointment id: ${record}`);
  }
}

async function createDriveAppointment(payload: IRegisterDriveAppointment) {
  const instructor = await prisma.drivingInstructor.findUnique({
    where: { id: payload.instructor, deleted_at: null },
    select: {
      training_appointments: {
        where: { deleted_at: null },
      },
      lessons: { where: { deleted_at: null } },
      availability: true,
      first_name: true,
      last_name: true,
    },
  });
  const vehicle = await getVehicle({ id: payload.vehicle });
  const student = await getStudentService({ id: payload.student });
  const classData = await getClass(payload.class);

  // Throw error if a either dependency records doesn't exist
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

  // Check that the date doesn't fall on day of week where is_available is false
  const slotDay = format(parseISO(payload.start), "EEEE", {
    locale: de,
  });
  const isDayUnavailable = instructor.availability.some((e) => {
    return e.day === slotDay && e.is_available === false;
  });

  if (isDayUnavailable) {
    throw new ConflictError(
      `${instructor.first_name} ${instructor.last_name} ist am ${slotDay} nicht verfügbar`
    );
  }
  // Check that time slot is available to be booked
  // If unavailable return the overlapping appointment
  const overlappingAppointment = instructor.training_appointments.find(
    (appointment) => {
      const appointmentStart = parseISO(appointment.start.toISOString());
      const appointmentEnd = parseISO(appointment.end.toISOString());
      const payloadStart = parseISO(payload.start);
      const payloadEnd = parseISO(payload.end);

      // Check for overlap
      return areIntervalsOverlapping(
        { start: payloadStart, end: payloadEnd },
        { start: appointmentStart, end: appointmentEnd },
        { inclusive: false } // Ensures that touching intervals are not considered overlapping
      );
    }
  );

  // If unavailable return the overlapping lesson appointment
  const overlappingLessonAppointments = instructor.lessons.find(
    (appointment) => {
      const appointmentStart = parseISO(appointment.start.toISOString());
      const appointmentEnd = parseISO(appointment.end.toISOString());
      const payloadStart = parseISO(payload.start);
      const payloadEnd = parseISO(payload.end);

      // Check for overlap
      return areIntervalsOverlapping(
        { start: payloadStart, end: payloadEnd },
        { start: appointmentStart, end: appointmentEnd },
        { inclusive: false } // Ensures that touching intervals are not considered overlapping
      );
    }
  );

  // If there's an overlap, return the conflicting appointment; otherwise, return null
  const isAvailable =
    !overlappingAppointment && !overlappingLessonAppointments
      ? true
      : overlappingAppointment || overlappingLessonAppointments;

  if (isAvailable === true) {
    // Create plan with data
    const updatedStudent = await prisma.student.update({
      where: { id: payload.student },
      data: {
        appointments: {
          create: {
            type: payload.type,
            end: payload.end,
            start: payload.start,
            class_id: payload.class,
            instructor_id: payload.instructor,
            units: payload.units,
            vehicle_id: payload.vehicle,
            notes: payload.notes,
          },
        },
      },
      select: {
        appointments: {
          where: {
            start: payload.start,
            end: payload.end,
          },
          take: 1,
          include: {
            test_info: true,
            payments: true,
            instructor: true,
            student: true,
            vehicle: true,
          },
        },
      },
    });

    return { data: updatedStudent.appointments[0], isOverlapping: false };
  } else {
    // Return overlapping appointment
    return { data: overlappingAppointment, isOverlapping: true };
  }
}

async function updateDriveAppointment(
  id: string,
  payload: Partial<IRegisterDriveAppointment>
) {
  // Throw error if a either dependency records doesn't exist
  if (!payload.instructor) {
    throw new BadRequestError("Instructor ID is mandatory");
  }
  if (payload.vehicle) {
    await getVehicle({ id: payload.vehicle });
  }
  if (payload.student) {
    await getStudentService({ id: payload.student });
  }
  if (payload.class) {
    await getClass(payload.class);
  }
  if (payload.payments) {
    await checkPaymentMethodExist(payload.payments);
  }

  const instructor = await getInstructor({ id: payload.instructor });

  if (payload.start || payload.end) {
    if (!payload.start || !payload.end)
      throw new BadRequestError(
        "Both start and end dates are synonyms! One cannot exist without the other."
      );
    // Check that the date doesn't fall on day of week where is_available is false
    const slotDay = format(parseISO(payload.start), "EEEE", {
      locale: de,
    });
    const isDayUnavailable = instructor.availability.some((e) => {
      return e.day === slotDay && e.is_available === false;
    });

    if (isDayUnavailable) {
      throw new ConflictError(
        `${instructor.first_name} ${instructor.last_name} ist am ${slotDay} nicht verfügbar`
      );
    }

    // Check that time slot is available to be booked
    // If unavailable return the overlapping appointment
    const overlappingAppointment = instructor.training_appointments.find(
      (appointment) => {
        const appointmentStart = parseISO(appointment.start.toISOString());
        const appointmentEnd = parseISO(appointment.end.toISOString());
        const payloadStart = parseISO(payload.start);
        const payloadEnd = parseISO(payload.end);

        // Check for overlap
        return appointment.id === id
          ? false
          : areIntervalsOverlapping(
              { start: payloadStart, end: payloadEnd },
              { start: appointmentStart, end: appointmentEnd },
              { inclusive: false } // Ensures that touching intervals are not considered overlapping
            );
      }
    );

    // If there's an overlap, return the conflicting appointment; otherwise, return null
    const isAvailable = !overlappingAppointment ? true : false;

    if (!isAvailable) {
      // Return overlapping appointment
      return { data: overlappingAppointment, isOverlapping: true };
    }
  }

  const updatedAppointment = await prisma.trainingAppointment.update({
    where: { id: id },
    data: {
      ...payload,
      ...(payload.instructor && {
        instructor: { connect: { id: payload.instructor } },
      }),
      ...(payload.class && { class: { connect: { id: payload.class } } }),
      ...(payload.student && { student: { connect: { id: payload.student } } }),
      ...(payload.vehicle && { vehicle: { connect: { id: payload.vehicle } } }),
      payments: { connect: payload.payments?.map((id) => ({ id: id })) },
    },
    include: {
      test_info: true,
      payments: true,
      instructor: true,
      student: true,
      vehicle: true,
    },
  });

  return { data: updatedAppointment, isOverlapping: false };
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
