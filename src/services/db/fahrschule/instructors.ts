import {
  Availability,
  Class,
  Vehicle,
  DrivingInstructor,
  Prisma,
  InstructorStatus,
  StripePaymentStatus,
} from "@prisma/client";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { messages } from "@/config/messages.js";
import {
  serviceMessages,
  createServiceMessages,
} from "../../../utils/service-translation-helper.js";

function getMessages(language?: string) {
  return language ? createServiceMessages(language) : serviceMessages;
}
import { addMinutes, isAfter, isBefore, parseISO, format } from "date-fns";
import { de } from "date-fns/locale";
import { generateUniqueNumericalID, getFormattedDate } from "../auxFunctions.js";
import prisma from "../../../prismaClient.js";
import { UploadedFile } from "express-fileupload";
import { uploadFileService } from "./files-service.js";
import { getCompanySettings, getSchedulingDefaults } from "./companySettings.js";
import crypto from "crypto";

// Return all instructors
async function getAllInstructors() {
  const records = await prisma.drivingInstructor.findMany({
    where: { deleted_at: null },
    include: {
      classes: { where: { deleted_at: null } },
      vehicles: { where: { deleted_at: null } },
      branches: {
        where: { deleted_at: null },
        select: { id: true, name: true, address: true, city: true, postcode: true },
      },
      image: true,
      availability: { where: { deleted_at: null }, orderBy: { day: "asc" } },
      students: {
        where: { deleted_at: null },
        include: {
          image: true,
          classes: { where: { deleted_at: null } },
          branch: { select: { id: true, name: true, address: true, city: true, postcode: true } },
          // Include training progress to calculate completed/total hours
          trainings_progress: {
            where: { deleted_at: null, archived_at: null },
            select: {
              completed_hours: true,
              mandatory_hours: true,
              type: true,
            },
          },
          // Include exam data for theory and practical exams
          exams: {
            where: { deleted_at: null },
            select: {
              id: true,
              exam_type: true,
              result: true,
              scheduled_date: true,
              actual_date: true,
              attempt_number: true,
            },
            orderBy: { scheduled_date: "desc" },
          },
        },
      },
      training_appointments: {
        where: { deleted_at: null },
        include: { class: true },
      },
    },
  });

  // Calculate completed_hours and total_hours for each student in each instructor
  return records.map(instructor => {
    if (instructor.students) {
      const studentsWithProgress = instructor.students.map(student => {
        const trainingsProgress = student.trainings_progress || [];

        // Calculate total completed hours
        const completedHours = trainingsProgress.reduce(
          (sum, tp) => sum + (tp.completed_hours || 0),
          0
        );

        // Calculate total mandatory hours
        const totalHours = trainingsProgress.reduce(
          (sum, tp) => sum + (tp.mandatory_hours || 0),
          0
        );

        // Return student with calculated hours, excluding raw trainings_progress
        const { trainings_progress: _tp, ...studentData } = student;
        return {
          ...studentData,
          completed_hours: completedHours,
          total_hours: totalHours,
        };
      });

      return {
        ...instructor,
        students: studentsWithProgress,
      };
    }
    return instructor;
  });
}

// Return single drivingInstructor
async function getInstructor(props: { id?: string }, tx?: Prisma.TransactionClient) {
  if (!props.id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("Email or Id"));
  }

  const client = tx || prisma;
  const user = await checkInstructorExist({ email: props.id, id: props.id }, client);
  if (!user) {
    throw new NotFoundError(messages.notFound(props.id));
  }

  const record = await client.drivingInstructor.findFirst({
    where: { OR: [{ id: props.id }, { email: props.id }], deleted_at: null },
    include: {
      classes: { where: { deleted_at: null } },
      vehicles: { where: { deleted_at: null } },
      branches: {
        where: { deleted_at: null },
        select: { id: true, name: true, address: true, city: true, postcode: true },
      },
      image: true,
      availability: { where: { deleted_at: null }, orderBy: { day: "asc" } },
      students: {
        where: { deleted_at: null },
        include: {
          image: true,
          classes: { where: { deleted_at: null } },
          branch: { select: { id: true, name: true, address: true, city: true, postcode: true } },
          // Include training progress to calculate completed/total hours
          trainings_progress: {
            where: { deleted_at: null, archived_at: null },
            select: {
              completed_hours: true,
              mandatory_hours: true,
              type: true,
            },
          },
          // Include exam data for theory and practical exams
          exams: {
            where: { deleted_at: null },
            select: {
              id: true,
              exam_type: true,
              result: true,
              scheduled_date: true,
              actual_date: true,
              attempt_number: true,
            },
            orderBy: { scheduled_date: "desc" },
          },
        },
      },
      training_appointments: {
        where: { deleted_at: null },
        include: { class: true },
      },
    },
  });

  // If record exists, calculate completed_hours and total_hours for each student
  if (record && record.students) {
    const studentsWithProgress = record.students.map(student => {
      // Aggregate all training progress records for the student
      const trainingsProgress = student.trainings_progress || [];

      // Calculate total completed hours (sum of all training types)
      const completedHours = trainingsProgress.reduce(
        (sum, tp) => sum + (tp.completed_hours || 0),
        0
      );

      // Calculate total mandatory hours (sum of all training types)
      const totalHours = trainingsProgress.reduce((sum, tp) => sum + (tp.mandatory_hours || 0), 0);

      // Return student with calculated hours, excluding raw trainings_progress
      const { trainings_progress: _tp, ...studentData } = student;
      return {
        ...studentData,
        completed_hours: completedHours,
        total_hours: totalHours,
      };
    });

    return {
      ...record,
      students: studentsWithProgress,
    };
  }

  return record;
}

interface IUpdateInstructorService extends Partial<DrivingInstructor> {
  classes?: string[];
  vehicles?: string[];
  branch_ids?: string[];
  availability?: Partial<Availability>[];
}

// Update drivingInstructor
async function updateInstructorService(
  id: string,
  { new_image, ...payload }: IUpdateInstructorService & { new_image?: UploadedFile }
): Promise<DrivingInstructor & { classes: Class[]; vehicles: Vehicle[] }> {
  const recordExist = await checkInstructorExist({ id });

  // Trow error if instructor doesn't exist
  if (!recordExist) {
    throw new NotFoundError(messages.notFound(id));
  }

  // Check that classes exist
  const classes =
    payload.classes &&
    (await prisma.class.findMany({
      where: {
        id: { in: payload.classes },
        deleted_at: null,
      },
      select: { id: true, name: true },
    }));

  if (payload.classes && classes) {
    // Extract ids
    const classIds = classes.map(x => x.id);

    // Identify missing ids
    const unavailableClasses = payload.classes.filter(x => !classIds.includes(x));

    // Throw error if a class is found unavailable
    if (unavailableClasses.length) {
      throw new BadRequestError(
        `Bereitgestellte Klassen: ${unavailableClasses.join(", ")} sind ungültig oder gelöscht`
      );
    }
  }

  // Validate vehicles
  if (payload.vehicles && payload.vehicles.length > 0) {
    const vehicles = await prisma.vehicle.findMany({
      where: {
        id: { in: payload.vehicles },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Extract vehicles
    const vehicleIds = vehicles.map(x => x.id);

    // Identify false ids
    const unavailableVehicles = payload.vehicles.filter(x => !vehicleIds.includes(x));

    // throw error if an id is false
    if (unavailableVehicles.length) {
      throw new BadRequestError(
        `Bereitgestellte Fahrzeuge: ${unavailableVehicles.join(", ")} sind ungültig oder gelöscht`
      );
    }
  }

  // Extract branch_ids before building data (many-to-many relation)
  const branch_ids = payload.branch_ids;

  // Normalize status to Prisma enum value
  const statusMap: Record<string, InstructorStatus> = {
    Archiviert: InstructorStatus.ARCHIVED,
    Aktiv: InstructorStatus.ACTIVE,
    ARCHIVED: InstructorStatus.ARCHIVED,
    ACTIVE: InstructorStatus.ACTIVE,
  };
  if (payload.status) {
    const mappedStatus = statusMap[payload.status];
    if (!mappedStatus) {
      throw new BadRequestError(`Invalid instructor status: ${payload.status}`);
    }
    payload.status = mappedStatus;
  }

  const data = {
    ...payload,
    ...(payload.salutation && {
      gender:
        payload.salutation === "Herr" || payload.salutation === "Mr." ? "Männlich" : "Weiblich",
    }),
    ...(payload.birthday && {
      birthday: getFormattedDate(payload.birthday),
    }),
  };

  // Remove branch_ids from data to avoid Prisma unknown field error
  delete data.branch_ids;

  // Handle new_image upload
  if (new_image) {
    const { fileRecord } = await uploadFileService({
      file: {
        name: new_image.name,
        data: new_image.data,
        mimetype: new_image.mimetype,
        size: new_image.size,
      },
    });
    data.image_id = fileRecord.id;
  }

  const record = await prisma.drivingInstructor.update({
    where: { id },
    data: {
      ...data,
      ...(data.classes && {
        classes: {
          connect: data.classes.map((x: string) => ({ id: x })),
        },
      }),
      ...(data.classes && {
        training_classes: classes.map(x => x.name),
      }),
      ...(data.vehicles && {
        vehicles: {
          connect: data.vehicles.map((x: string) => ({ id: x })),
        },
      }),
      ...(branch_ids && {
        branches: { set: branch_ids.map((id: string) => ({ id })) },
      }),
      ...(data.availability && {
        availability: {
          updateMany: data.availability.map((availabilityUpdate: Availability) => ({
            where: { id: availabilityUpdate.id },
            data: {
              is_available: availabilityUpdate.is_available,
              from_time: availabilityUpdate.from_time,
              till_time: availabilityUpdate.till_time,
            },
          })),
        },
      }),
    },
    include: {
      classes: { where: { deleted_at: null } },
      vehicles: { where: { deleted_at: null } },
      branches: {
        where: { deleted_at: null },
        select: { id: true, name: true, address: true, city: true, postcode: true },
      },
      image: true,
      availability: { where: { deleted_at: null } },
      students: {
        where: { deleted_at: null },
        include: {
          image: true,
          classes: { where: { deleted_at: null } },
        },
      },
      training_appointments: {
        where: { deleted_at: null },
        include: { class: true },
      },
    },
  });

  // Auto-reactivate if active_till is cleared or set to a future date
  if (payload.active_till !== undefined && record.status === InstructorStatus.ARCHIVED) {
    const newActiveTill = payload.active_till ? new Date(payload.active_till) : null;

    if (!newActiveTill || newActiveTill > new Date()) {
      await prisma.drivingInstructor.update({
        where: { id },
        data: { status: InstructorStatus.ACTIVE },
      });
      record.status = InstructorStatus.ACTIVE;

      // Re-enable account
      const instructorAccount = await prisma.account.findFirst({
        where: { entity_type: "INSTRUCTOR", entity_id: id, deleted_at: null },
      });
      if (instructorAccount) {
        await prisma.account.update({
          where: { id: instructorAccount.id },
          data: { is_active: true },
        });
      }
    }
  }

  return record;
}

// Create new drivingInstructor
async function createInstructor({
  new_image,
  language,
  ...data
}: DrivingInstructor & {
  classes: string[];
  vehicles: string[];
  new_image?: UploadedFile;
  language?: string;
}): Promise<DrivingInstructor & { classes: Class[]; vehicles: Vehicle[] }> {
  // check that user doesn't exist in database
  if (await checkInstructorExist({ email: data.email })) {
    throw new ConflictError(
      "Ein Dozent mit dieser E-Mail-Adresse ist bereits in der Datenbank vorhanden."
    );
  }

  // Check that classes exist
  const classes = await prisma.class.findMany({
    where: {
      id: { in: data.classes },
      deleted_at: null,
    },
    select: { id: true, name: true },
  });

  // Extract ids
  const classIds = classes.map(x => x.id);

  // Identify missing ids
  const unavailableClasses = data.classes.filter(x => !classIds.includes(x));

  // Throw error if a class is found unavailable
  if (unavailableClasses.length) {
    throw new BadRequestError(
      `Bereitgestellte Klassen: ${unavailableClasses.join(", ")} sind ungültig oder gelöscht`
    );
  }

  // Validate vehicles
  if (data.vehicles && data.vehicles.length > 0) {
    const vehicles = await prisma.vehicle.findMany({
      where: {
        id: { in: data.vehicles },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Extract vehicles
    const vehicleIds = vehicles.map(x => x.id);

    // Identify false ids
    const unavailableVehicles = data.vehicles.filter(x => !vehicleIds.includes(x));

    // throw error if an id is false
    if (unavailableVehicles.length) {
      throw new BadRequestError(
        `Bereitgestellte Fahrzeuge: ${unavailableVehicles.join(", ")} sind ungültig oder gelöscht`
      );
    }
  }

  // generate new id
  let userID: string;
  let userExist: boolean = true;

  // Generate new id if id already assigned to a user.
  while (userExist) {
    userID = generateUniqueNumericalID(10);
    userExist = await checkInstructorExist({ id: userID });
  }

  // Extract branch_ids before building updatedData (many-to-many relation)
  const branch_ids = (data as any).branch_ids as string[] | undefined;

  const updatedData: DrivingInstructor & {
    classes: string[];
    vehicles: string[];
  } = {
    ...data,
    id: userID,
    gender: data.salutation === "Herr" || data.salutation === "Mr." ? "Männlich" : "Weiblich",
    birthday: getFormattedDate(data.birthday),
    status: InstructorStatus.ACTIVE,
  };

  // Remove branch_ids from spread to avoid Prisma unknown field error
  delete (updatedData as any).branch_ids;

  // Handle new_image upload
  if (new_image) {
    const { fileRecord } = await uploadFileService({
      file: {
        name: new_image.name,
        data: new_image.data,
        mimetype: new_image.mimetype,
        size: new_image.size,
      },
    });
    updatedData.image_id = fileRecord.id;
  }

  // Derive default availability from company opening hours
  const companySettings = await getCompanySettings();
  const fallbackStart = companySettings.scheduling_default_start_time ?? "08:00";
  const fallbackEnd = companySettings.scheduling_default_end_time ?? "16:30";

  const dayMap = [
    {
      day: "MONDAY",
      isOpen: companySettings.monday_is_open,
      open: companySettings.monday_open_time,
      close: companySettings.monday_close_time,
    },
    {
      day: "TUESDAY",
      isOpen: companySettings.tuesday_is_open,
      open: companySettings.tuesday_open_time,
      close: companySettings.tuesday_close_time,
    },
    {
      day: "WEDNESDAY",
      isOpen: companySettings.wednesday_is_open,
      open: companySettings.wednesday_open_time,
      close: companySettings.wednesday_close_time,
    },
    {
      day: "THURSDAY",
      isOpen: companySettings.thursday_is_open,
      open: companySettings.thursday_open_time,
      close: companySettings.thursday_close_time,
    },
    {
      day: "FRIDAY",
      isOpen: companySettings.friday_is_open,
      open: companySettings.friday_open_time,
      close: companySettings.friday_close_time,
    },
    {
      day: "SATURDAY",
      isOpen: companySettings.saturday_is_open,
      open: companySettings.saturday_open_time,
      close: companySettings.saturday_close_time,
    },
    {
      day: "SUNDAY",
      isOpen: companySettings.sunday_is_open,
      open: companySettings.sunday_open_time,
      close: companySettings.sunday_close_time,
    },
  ] as const;

  const availabilityData = dayMap.map(({ day, isOpen, open, close }) => ({
    day,
    from_time: open ?? fallbackStart,
    till_time: close ?? fallbackEnd,
    is_available: isOpen ?? false,
  }));

  // =================================================================
  // TRANSACTIONAL: Create instructor + account atomically
  // If account creation fails, the instructor is rolled back.
  // =================================================================
  const { record, verificationToken } = await prisma.$transaction(async tx => {
    // 1. Create instructor record
    const instructorRecord = await tx.drivingInstructor.create({
      data: {
        ...updatedData,
        ...(updatedData.classes && {
          classes: {
            connect: updatedData.classes.map(x => ({ id: x })),
          },
          training_classes: classes.map(x => x.name),
        }),
        ...(updatedData.vehicles && {
          vehicles: { connect: updatedData.vehicles.map(x => ({ id: x })) },
        }),
        ...(branch_ids &&
          branch_ids.length > 0 && {
            branches: { connect: branch_ids.map((id: string) => ({ id })) },
          }),
        availability: {
          createMany: {
            data: availabilityData,
          },
        },
      },
      include: {
        classes: { where: { deleted_at: null } },
        vehicles: { where: { deleted_at: null } },
        branches: {
          where: { deleted_at: null },
          select: { id: true, name: true, address: true, city: true, postcode: true },
        },
        image: true,
        availability: { where: { deleted_at: null } },
        students: {
          where: { deleted_at: null },
          include: {
            image: true,
            classes: { where: { deleted_at: null } },
          },
        },
        training_appointments: {
          where: { deleted_at: null },
          include: { class: true },
        },
      },
    });

    // 2. Create account WITHOUT password (passwordless onboarding)
    // Using tx client so both operations are in the same transaction
    const existingAccount = await tx.account.findFirst({
      where: { email: data.email },
    });
    if (existingAccount) {
      throw new ConflictError(serviceMessages.auth.accountAlreadyExists());
    }

    const token = crypto.randomBytes(32).toString("hex");
    const tokenExpiry = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours

    const account = await tx.account.create({
      data: {
        email: data.email,
        password: null, // No password initially - instructor sets via email flow
        entity_type: "INSTRUCTOR",
        entity_id: instructorRecord.id,
        provider: "local",
        is_active: true,
        email_verified: false,
        email_verification_token: token,
        email_verification_expires: tokenExpiry,
      },
    });

    // 3. Assign INSTRUCTOR role to the account
    const instructorRole = await tx.role.findFirst({
      where: { name: "INSTRUCTOR", deleted_at: null },
    });
    if (instructorRole) {
      await tx.accountRole.create({
        data: {
          account_id: account.id,
          role_id: instructorRole.id,
        },
      });
    }

    console.log(
      `✅ Created instructor ${instructorRecord.id} with linked account and role (verification token generated)`
    );

    return { record: instructorRecord, verificationToken: token };
  });

  // =================================================================
  // NON-CRITICAL ASYNC OPERATIONS (outside transaction)
  // These can fail without rolling back the instructor/account creation
  // =================================================================

  // Auto-create contact record
  import("./contact-service.js")
    .then(async ({ autoCreateContactForEntity }) => {
      const { ContactEntityType } = await import("@prisma/client");
      await autoCreateContactForEntity({
        entity_type: ContactEntityType.INSTRUCTOR,
        entity_id: record.id,
        first_name: record.first_name,
        last_name: record.last_name,
        email: record.email,
        phone: record.telephone,
        street: record.address,
        city: record.city,
        postal_code: record.postcode,
        country: record.country,
        birthday: record.birthday,
        branch_id: (record as any).branches?.[0]?.id || null,
      });
    })
    .catch(contactError => {
      console.error(
        `⚠️  Failed to auto-create contact for instructor ${record.id}:`,
        contactError instanceof Error ? contactError.message : contactError
      );
    });

  // Send onboarding emails (async, non-blocking)
  import("./studentEmailService.js")
    .then(({ sendInstructorOnboardingEmails }) => {
      sendInstructorOnboardingEmails({
        email: data.email,
        firstName: data.first_name,
        verificationToken: verificationToken,
        language: (language as "de" | "en") || "de",
      }).catch(emailError => {
        console.error(
          `⚠️  Failed to send onboarding emails for instructor ${record.id}:`,
          emailError instanceof Error ? emailError.message : String(emailError)
        );
      });
    })
    .catch(importError => {
      console.error(
        `⚠️  Failed to import email service for instructor ${record.id}:`,
        importError instanceof Error ? importError.message : String(importError)
      );
    });

  return record;
}

// Delete drivingInstructor
async function deleteInstructors(ids: string[], language?: string): Promise<boolean> {
  // Fix #17: Rename to avoid shadowing module-level `messages` import
  const localMessages = getMessages(language);

  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(localMessages.validation.fieldRequired("instructor IDs"));
  }

  // Fetch all instructors with the provided IDs
  const existingInstructors = await prisma.drivingInstructor.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });

  // Extract the IDs of the existing instructors
  const existingIds = existingInstructors.map(instructor => instructor.id);

  // Identify any missing IDs
  const missingIds = ids.filter(id => !existingIds.includes(id));

  // Throw an error if any IDs are missing
  if (missingIds.length > 0) {
    throw new NotFoundError(
      `Record not found! Cannot delete record with IDs: ${missingIds.join(", ")}.`
    );
  }

  // Fix #8: Parallelize independent count queries with Promise.all
  const now = new Date();
  const [
    futureLessonsCount,
    lessonsWithSignaturesCount,
    activeStudentsCount,
    futureAppointmentsCount,
    pendingRequestsCount,
    pendingTransfersCount,
  ] = await Promise.all([
    // Protection Rule 1: Check for future lessons
    prisma.lesson.count({
      where: {
        instructor_id: { in: ids },
        deleted_at: null,
        start: { gt: now },
      },
    }),
    // Protection Rule 2: Check for lessons with signed attendances
    prisma.lesson.count({
      where: {
        instructor_id: { in: ids },
        deleted_at: null,
        attendances: {
          some: {
            signature_id: { not: null },
          },
        },
      },
    }),
    // Protection Rule 3: Check for active students
    prisma.student.count({
      where: {
        driving_instructors: { some: { id: { in: ids } } },
        deleted_at: null,
        archived_at: null,
      },
    }),
    // Protection Rule 4: Check for future appointments
    prisma.trainingAppointment.count({
      where: {
        instructor_id: { in: ids },
        start: { gt: now },
        deleted_at: null,
        cancelled_at: null,
      },
    }),
    // Protection Rule 5: Check for pending booking requests
    prisma.bookingRequest.count({
      where: {
        instructor_id: { in: ids },
        status: "PENDING",
      },
    }),
    // Protection Rule 6: Check for pending transfer requests
    prisma.studentInstructorRequest.count({
      where: {
        OR: [{ requesting_instructor_id: { in: ids } }, { current_instructor_id: { in: ids } }],
        status: "PENDING",
      },
    }),
  ]);

  if (futureLessonsCount > 0) {
    throw new BadRequestError(
      localMessages.validation.cannotDeleteInstructorWithFutureLessons(futureLessonsCount)
    );
  }

  if (lessonsWithSignaturesCount > 0) {
    throw new BadRequestError(
      localMessages.validation.cannotDeleteInstructorWithSignatures(lessonsWithSignaturesCount)
    );
  }

  if (activeStudentsCount > 0) {
    throw new BadRequestError(
      localMessages.validation.cannotDeleteInstructorWithActiveStudents(activeStudentsCount)
    );
  }

  if (futureAppointmentsCount > 0) {
    throw new BadRequestError(
      localMessages.validation.cannotDeleteInstructorWithFutureAppointments(futureAppointmentsCount)
    );
  }

  if (pendingRequestsCount > 0) {
    throw new BadRequestError(
      localMessages.validation.cannotDeleteInstructorWithPendingRequests(pendingRequestsCount)
    );
  }

  if (pendingTransfersCount > 0) {
    throw new BadRequestError(
      localMessages.validation.cannotDeleteInstructorWithPendingTransfers(pendingTransfersCount)
    );
  }

  await prisma.drivingInstructor.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return true;
}

// Check drivingInstructor exist
async function checkInstructorExist(
  {
    id,
    email,
  }: {
    id?: string;
    email?: string;
  },
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  try {
    const client = tx || prisma;
    const record = await client.drivingInstructor.findMany({
      where: {
        OR: [{ id: id }, { email: email }],
      },
    });
    return record.length > 0 ? true : false;
  } catch {
    throw new Error(serviceMessages.database.queryFailed());
  }
}

async function getAvailableVehiclesService(props: {
  instructor_id: string;
  start_date: string;
  end_date: string;
}) {
  if (!props.instructor_id) {
    throw new BadRequestError(messages.idIsRequired);
  }

  if (!props.start_date || !props.end_date) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("start and end date"));
  }

  // Convert string inputs to proper Date objects
  const startDate = new Date(props.start_date);
  const endDate = new Date(props.end_date);

  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    throw new BadRequestError(serviceMessages.validation.invalidFormat("Date"));
  }

  if (startDate >= endDate) {
    throw new BadRequestError(
      serviceMessages.validation.invalidFormat("Start date must be before end date")
    );
  }

  const recordExist = await checkInstructorExist({ id: props.instructor_id });
  if (!recordExist) {
    throw new NotFoundError(messages.notFound(props.instructor_id));
  }

  const vehicles = await prisma.drivingInstructor.findUnique({
    where: {
      id: props.instructor_id,
      status: { equals: InstructorStatus.ACTIVE },
      deleted_at: null,
      archived_at: null,
    },
    select: {
      vehicles: {
        where: {
          appointments: {
            none: {
              deleted_at: null,
              OR: [
                {
                  start: {
                    lt: endDate,
                  },
                  end: {
                    gt: startDate,
                  },
                },
                {
                  start: {
                    lt: startDate,
                  },
                  end: {
                    gt: endDate,
                  },
                },
              ],
            },
          },
        },
      },
    },
  });

  return vehicles?.vehicles;
}

async function getAvailabilityService(props: { instructor_id: string; date: string }) {
  if (!props.instructor_id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("Instructor ID"));
  }

  if (!props.date) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("Date"));
  }

  const recordExist = await prisma.drivingInstructor.findUnique({
    where: { id: props.instructor_id },
    include: {
      availability: true,
      training_appointments: {
        where: {
          archived_at: null,
          deleted_at: null,
          start: {
            gte: new Date(props.date),
            lt: addMinutes(new Date(props.date), 24 * 60), // End of the day
          },
        },
      },
    },
  });

  if (!recordExist) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Instructor"));
  }

  const { availability, training_appointments } = recordExist;

  // Filter availability for the specific day
  const dayAvailability = availability.filter(slot => {
    const slotDay = format(parseISO(props.date), "EEEE", {
      locale: de,
    });
    return slot.day === slotDay;
  });

  if (dayAvailability.length === 0) {
    return [];
  }

  // Fetch scheduling defaults for slot increment and lesson duration
  const availSchedulingDefaults = await getSchedulingDefaults();
  const slotIncrement = availSchedulingDefaults.slotIncrementMinutes;
  const lessonDuration = availSchedulingDefaults.lessonDurationMinutes;

  const availableTimes = [];

  dayAvailability.forEach(slot => {
    const datePart = props.date.split("T")[0];
    let currentTime = parseISO(`${datePart}T${slot.from_time}`);
    const endTime = parseISO(`${datePart}T${slot.till_time}`);

    while (isBefore(currentTime, endTime)) {
      const nextTime = addMinutes(currentTime, slotIncrement);
      const currentTimePlusDuration = addMinutes(currentTime, lessonDuration);

      const isBooked = training_appointments.some(appointment => {
        const appointmentStart = new Date(appointment.start);
        const appointmentEnd = new Date(appointment.end);

        return (
          (currentTime < appointmentEnd && nextTime > appointmentStart) ||
          (nextTime < appointmentEnd && currentTime > appointmentStart)
        );
      });

      if (!isBooked && !isAfter(currentTimePlusDuration, endTime)) {
        availableTimes.push(format(currentTime, "HH:mm"));
      }

      currentTime = nextTime;
    }
  });

  return availableTimes;
}

async function getInstructorAvailabilityDaysService(instructor_id: string) {
  if (!instructor_id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("Instructor ID"));
  }

  const recordExist = await prisma.drivingInstructor.findUnique({
    where: { id: instructor_id },
    select: {
      availability: {
        select: {
          day: true,
          from_time: true,
          till_time: true,
          is_available: true,
        },
      },
    },
  });

  if (!recordExist) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Instructor"));
  }

  return recordExist.availability;
}

async function getInstructorAppointmentsService(
  instructor_id: string,
  query?: {
    start?: string;
    end?: string;
    vehicle_id?: string;
    student_id?: string;
    class_id?: string;
    [key: string]: any;
    limit?: number;
  }
) {
  if (!instructor_id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("Instructor ID"));
  }

  const instructorExists = await checkInstructorExist({ id: instructor_id });

  if (!instructorExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Instructor"));
  }

  // Build dynamic where clause for appointments
  const appointmentWhere: any = {
    deleted_at: null,
    archived_at: null,
  };

  if (query?.start) {
    appointmentWhere.start = { gte: query.start };
  }
  if (query?.end) {
    appointmentWhere.end = { lte: query.end };
  }
  if (query?.vehicle_id) {
    appointmentWhere.vehicle_id = query.vehicle_id;
  }
  if (query?.student_id) {
    appointmentWhere.student_id = query.student_id;
  }
  if (query?.class_id) {
    appointmentWhere.class_id = query.class_id;
  }

  const limit = query?.limit && Number.isInteger(query.limit) ? query.limit : undefined;

  const appointments = await prisma.drivingInstructor.findUnique({
    where: { id: instructor_id },
    select: {
      training_appointments: {
        where: appointmentWhere,
        orderBy: { start: "asc" },
        ...(limit ? { take: limit } : {}),
        include: {
          class: true,
          test_info: true,
          product: true,
          student: {
            include: {
              image: true,
            },
          },
          vehicle: true,
          instructor: true,
          booking_request: {
            select: {
              id: true,
              status: true,
              pickup_location: true,
            },
          },
        },
      },
    },
  });

  const appointmentList = appointments?.training_appointments ?? [];

  // If no appointments, return early
  if (appointmentList.length === 0) {
    return [];
  }

  // Fetch payment intent details for paid appointments
  const paidAppointmentIds = appointmentList.filter(a => a.is_paid).map(a => a.id);

  if (paidAppointmentIds.length > 0) {
    const paymentIntents = await prisma.stripePaymentIntent.findMany({
      where: {
        appointment_id: { in: paidAppointmentIds },
        status: StripePaymentStatus.SUCCEEDED,
      },
      select: {
        appointment_id: true,
        payment_type: true,
        stripe_payment_intent_id: true,
        succeeded_at: true,
        amount: true,
      },
    });

    // Map payment intents by appointment ID
    const paymentMap = new Map(paymentIntents.map(pi => [pi.appointment_id, pi]));

    // Attach payment details to appointments
    return appointmentList.map(appointment => {
      const paymentIntent = paymentMap.get(appointment.id);
      return {
        ...appointment,
        payment_details: paymentIntent
          ? {
              payment_type: paymentIntent.payment_type,
              payment_intent_id: paymentIntent.stripe_payment_intent_id,
              paid_at: paymentIntent.succeeded_at,
              amount_paid: paymentIntent.amount,
            }
          : null,
      };
    });
  }

  // Return appointments with null payment_details for unpaid
  return appointmentList.map(appointment => ({
    ...appointment,
    payment_details: null,
  }));
}

// Validate Instructor
async function validateTrainingInstructors(ids: string | string[]): Promise<void> {
  if (!ids) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("instructor ID"));
  }

  if (Array.isArray(ids)) {
    const records = await prisma.drivingInstructor.findMany({
      where: {
        id: { in: ids },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Check that all ids are valid
    if (records.length < ids.length) {
      // Extract missing ids
      const instructor = records.map(x => x.id);
      const invalidIds = ids.filter(id => !instructor.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(
          serviceMessages.validation.invalidIds("instructor", invalidIds.join(", "))
        );
      }
    }
  } else {
    const record = await prisma.drivingInstructor.findUnique({
      where: { id: ids },
    });

    if (!record) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Instructor"));
    }
  }
}

// Assign students to instructor
async function assignStudentsToInstructorService(
  instructorId: string,
  studentIds: string[]
): Promise<any> {
  // Validate instructor exists
  const instructorExists = await checkInstructorExist({ id: instructorId });
  if (!instructorExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Instructor"));
  }

  // Validate all students exist
  const { validateStudents } = await import("./students.js");
  await validateStudents(studentIds);

  // Update instructor with new students
  const updatedInstructor = await prisma.drivingInstructor.update({
    where: { id: instructorId },
    data: {
      students: {
        connect: studentIds.map(id => ({ id })),
      },
    },
    include: {
      students: {
        where: { deleted_at: null },
        include: {
          image: true,
          classes: { where: { deleted_at: null } },
        },
      },
    },
  });

  return {
    success: true,
    message: serviceMessages.instructor.studentsAssigned(studentIds.length),
    data: {
      instructor_id: updatedInstructor.id,
      instructor_name: `${updatedInstructor.first_name} ${updatedInstructor.last_name}`,
      assigned_students: updatedInstructor.students,
      total_students: updatedInstructor.students.length,
    },
  };
}

// Unassign student from instructor
async function unassignStudentFromInstructorService(
  instructorId: string,
  studentId: string
): Promise<any> {
  // Validate instructor exists
  const instructorExists = await checkInstructorExist({ id: instructorId });
  if (!instructorExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Instructor"));
  }

  // Validate student exists
  const { validateStudents } = await import("./students.js");
  await validateStudents([studentId]);

  // Update instructor to disconnect the student
  const updatedInstructor = await prisma.drivingInstructor.update({
    where: { id: instructorId },
    data: {
      students: {
        disconnect: { id: studentId },
      },
    },
    include: {
      students: {
        where: { deleted_at: null },
        include: {
          image: true,
          classes: { where: { deleted_at: null } },
        },
      },
    },
  });

  return {
    success: true,
    message: serviceMessages.instructor.studentUnassigned(),
    data: {
      instructor_id: updatedInstructor.id,
      instructor_name: `${updatedInstructor.first_name} ${updatedInstructor.last_name}`,
      remaining_students: updatedInstructor.students,
      total_students: updatedInstructor.students.length,
    },
  };
}

// Assign vehicle to instructor
async function assignVehiclesToInstructorService(
  instructorId: string,
  vehicleIds: string[]
): Promise<any> {
  // Validate instructor exists
  const instructorExists = await checkInstructorExist({ id: instructorId });
  if (!instructorExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Instructor"));
  }

  // Validate all vehicles exist in a single batch query
  const existingVehicles = await prisma.vehicle.findMany({
    where: { id: { in: vehicleIds }, deleted_at: null },
    select: { id: true },
  });
  const existingVehicleIds = new Set(existingVehicles.map(v => v.id));
  const missingVehicleIds = vehicleIds.filter(id => !existingVehicleIds.has(id));
  if (missingVehicleIds.length > 0) {
    throw new NotFoundError(
      serviceMessages.validation.recordNotFound(`Vehicle (${missingVehicleIds.join(", ")})`)
    );
  }

  // Update instructor to connect the vehicles
  const updatedInstructor = await prisma.drivingInstructor.update({
    where: { id: instructorId },
    data: {
      vehicles: {
        connect: vehicleIds.map(id => ({ id })),
      },
    },
    include: {
      vehicles: {
        where: { deleted_at: null },
        select: {
          id: true,
          name: true,
          license_plate: true,
          transmission: true,
          status: true,
        },
      },
    },
  });

  return {
    success: true,
    message: serviceMessages.instructor.vehiclesAssigned(vehicleIds.length),
    data: {
      instructor_id: updatedInstructor.id,
      instructor_name: `${updatedInstructor.first_name} ${updatedInstructor.last_name}`,
      assigned_vehicles: updatedInstructor.vehicles,
      total_vehicles: updatedInstructor.vehicles.length,
    },
  };
}

// Unassign vehicle from instructor
async function unassignVehicleFromInstructorService(
  instructorId: string,
  vehicleId: string
): Promise<any> {
  // Validate instructor exists
  const instructorExists = await checkInstructorExist({ id: instructorId });
  if (!instructorExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Instructor"));
  }

  // Validate vehicle exists
  const { checkVehicleExist } = await import("./vehicles.js");
  const vehicleExists = await checkVehicleExist({ id: vehicleId });
  if (!vehicleExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Vehicle"));
  }

  // Update instructor to disconnect the vehicle
  const updatedInstructor = await prisma.drivingInstructor.update({
    where: { id: instructorId },
    data: {
      vehicles: {
        disconnect: { id: vehicleId },
      },
    },
    include: {
      vehicles: {
        where: { deleted_at: null },
        select: {
          id: true,
          name: true,
          license_plate: true,
          transmission: true,
          status: true,
        },
      },
    },
  });

  return {
    success: true,
    message: serviceMessages.instructor.vehicleUnassigned(),
    data: {
      instructor_id: updatedInstructor.id,
      instructor_name: `${updatedInstructor.first_name} ${updatedInstructor.last_name}`,
      remaining_vehicles: updatedInstructor.vehicles,
      total_vehicles: updatedInstructor.vehicles.length,
    },
  };
}

/**
 * Calculate instructor's practical exam success rate
 * Based on historical exam data where instructor was assigned to the student
 * Success rate = (passed exams / total practical exams) * 100
 */
async function getInstructorSuccessRateService(instructorId: string) {
  // Get all practical exams for this instructor (historical tracking)
  const exams = await prisma.studentExam.findMany({
    where: {
      instructor_id: instructorId,
      exam_type: "PRACTICAL",
      result: { not: null }, // Only completed exams
      deleted_at: null,
    },
    select: {
      id: true,
      result: true,
      student_id: true,
    },
  });

  // Also get exams from students currently assigned to this instructor
  // (for backwards compatibility with existing data without instructor_id)
  const currentStudentExams = await prisma.studentExam.findMany({
    where: {
      instructor_id: null, // Exams without instructor_id set
      exam_type: "PRACTICAL",
      result: { not: null },
      deleted_at: null,
      student: {
        driving_instructors: {
          some: { id: instructorId },
        },
      },
    },
    select: {
      id: true,
      result: true,
      student_id: true,
    },
  });

  // Combine both sets (avoid duplicates)
  const examIds = new Set(exams.map(e => e.id));
  const allExams = [...exams, ...currentStudentExams.filter(e => !examIds.has(e.id))];

  const totalExams = allExams.length;
  const passedExams = allExams.filter(e => e.result === "PASSED").length;
  const failedExams = allExams.filter(e => e.result === "FAILED").length;
  const cancelledExams = allExams.filter(
    e => e.result === "CANCELLED" || e.result === "NO_SHOW"
  ).length;

  // Calculate success rate (only passed vs failed, exclude cancelled/no-show)
  const attemptedExams = passedExams + failedExams;
  const successRate = attemptedExams > 0 ? Math.round((passedExams / attemptedExams) * 100) : null;

  // Get unique student count
  const uniqueStudentIds = new Set(allExams.map(e => e.student_id));

  return {
    success_rate: successRate,
    total_practical_exams: totalExams,
    passed_exams: passedExams,
    failed_exams: failedExams,
    cancelled_exams: cancelledExams,
    students_examined: uniqueStudentIds.size,
  };
}

export {
  getInstructorAvailabilityDaysService,
  getAvailableVehiclesService,
  getAllInstructors,
  getInstructor,
  createInstructor,
  updateInstructorService,
  deleteInstructors,
  checkInstructorExist,
  getAvailabilityService,
  getInstructorAppointmentsService,
  validateTrainingInstructors,
  assignStudentsToInstructorService,
  unassignStudentFromInstructorService,
  assignVehiclesToInstructorService,
  unassignVehicleFromInstructorService,
  getInstructorSuccessRateService,
};
