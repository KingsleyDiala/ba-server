import prisma from "../../../prismaClient.js";
import { Prisma, Vehicle, VehicleStatus } from "@prisma/client";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { messages } from "@/config/messages.js";
import { generateUniqueNumericalID } from "../auxFunctions.js";
import { serviceMessages, createServiceMessages } from "@/utils/service-translation-helper.js";

function getMessages(language?: string) {
  return language ? createServiceMessages(language) : serviceMessages;
}

// Sanitize vehicle data - convert string numbers to proper types
function sanitizeVehicleData(data: any): any {
  const sanitized = { ...data };

  // Convert seats from string to integer if provided
  if (sanitized.seats !== undefined && sanitized.seats !== null) {
    if (typeof sanitized.seats === "string") {
      const seatsNum = parseInt(sanitized.seats, 10);
      sanitized.seats = isNaN(seatsNum) ? null : seatsNum;
    }
  }

  // Convert purchase_price from string to decimal if provided
  if (sanitized.purchase_price !== undefined && sanitized.purchase_price !== null) {
    if (typeof sanitized.purchase_price === "string") {
      const priceNum = parseFloat(sanitized.purchase_price);
      sanitized.purchase_price = isNaN(priceNum) ? null : priceNum;
    }
  }

  // Convert date strings to Date objects for datetime fields
  const dateFields = [
    "registration_date",
    "next_inspection_date",
    "purchase_date",
    "insurance_expiry",
  ];

  dateFields.forEach(field => {
    if (sanitized[field] !== undefined && sanitized[field] !== null) {
      if (typeof sanitized[field] === "string") {
        const date = new Date(sanitized[field]);
        sanitized[field] = isNaN(date.getTime()) ? null : date;
      }
    }
  });

  return sanitized;
}

// Return all vehicles
async function getAllVehicles() {
  const record = await prisma.vehicle.findMany({
    where: { deleted_at: null },
    include: {
      classes: { where: { deleted_at: null } },
      appointments: { where: { deleted_at: null } },
      driving_instructors: {
        where: { deleted_at: null },
        include: { image: true },
      },
    },
    orderBy: { name: "asc" },
  });
  return record;
}

// Return single vehicle
async function getVehicle({ id }: { id?: string }): Promise<Vehicle> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("vehicle"));
  }

  const record = await prisma.vehicle.findUnique({
    where: { id: id, deleted_at: null },
    include: {
      classes: { where: { deleted_at: null } },
      appointments: { where: { deleted_at: null } },
      driving_instructors: {
        where: { deleted_at: null },
        include: { image: true },
      },
    },
  });

  if (!record) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Vehicle"));
  }

  return record;
}

// Update vehicle
async function updateVehicle({
  id,
  data,
}: {
  id: string;
  data: Omit<
    Vehicle & {
      classes?: string[];
      driving_instructors?: string[];
      appointments?: string[];
    },
    "id"
  >;
}) {
  const recordExist = await checkVehicleExist({ id: id });

  // Throw error if vehicle doesn't exist
  if (!recordExist) {
    throw new Error(serviceMessages.validation.recordNotFound("Vehicle"));
  }

  // Sanitize data to convert string numbers to proper types
  const sanitizedData = sanitizeVehicleData(data);

  // Validate class ids
  if (sanitizedData?.classes?.length) {
    const classes = (
      await prisma.class.findMany({
        where: { id: { in: sanitizedData.classes } },
        select: { id: true },
      })
    ).map(x => x.id);
    if (classes.length < sanitizedData.classes.length) {
      // Identify invalid ids
      const invalidIds = sanitizedData.classes.filter(id => !classes.includes(id));
      throw new NotFoundError(`Invalid class ids: ${invalidIds}`);
    }
  }

  // Validate instructor ids
  if (sanitizedData?.driving_instructors?.length) {
    const driving_instructors = (
      await prisma.drivingInstructor.findMany({
        where: { id: { in: sanitizedData.driving_instructors } },
        select: { id: true },
      })
    ).map(x => x.id);
    if (driving_instructors.length < sanitizedData.driving_instructors.length) {
      // Identify invalid ids
      const invalidIds = sanitizedData.driving_instructors.filter(
        id => !driving_instructors.includes(id)
      );
      throw new NotFoundError(`Invalid instructor ids: ${invalidIds}`);
    }
  }

  // Validate appointment ids
  if (sanitizedData?.appointments?.length) {
    const appointments = (
      await prisma.trainingAppointment.findMany({
        where: { id: { in: sanitizedData.appointments } },
        select: { id: true },
      })
    ).map(x => x.id);
    if (appointments.length < sanitizedData.appointments.length) {
      // Identify invalid ids
      const invalidIds = sanitizedData.appointments.filter(id => !appointments.includes(id));
      throw new NotFoundError(
        serviceMessages.validation.invalidIds("appointment", invalidIds.join(", "))
      );
    }
  }

  const record = await prisma.vehicle.update({
    where: { id: id },
    data: {
      ...sanitizedData,
      classes: {
        set: sanitizedData?.classes?.map((id: string) => ({ id: id })),
      },
      driving_instructors: {
        set: sanitizedData?.driving_instructors?.map((id: string) => ({
          id: id,
        })),
      },
      appointments: {
        set: sanitizedData?.appointments?.map((id: string) => ({
          id: id,
        })),
      },
    },
    include: {
      classes: { where: { deleted_at: null } },
      appointments: { where: { deleted_at: null } },
      driving_instructors: {
        where: { deleted_at: null },
        include: { image: true },
      },
    },
  });

  return record;
}

// Create new vehicle
async function createVehicle(data: any) {
  // Check if vehicle already exists
  const recordExist = await checkVehicleExist({ name: data.name });

  if (recordExist) {
    throw new BadRequestError(serviceMessages.validation.alreadyExists("Vehicle"));
  }

  // Sanitize data to convert string numbers to proper types
  const sanitizedData = sanitizeVehicleData(data);

  // Validate class ids
  if (sanitizedData?.classes?.length) {
    const classes = (
      await prisma.class.findMany({
        where: { id: { in: sanitizedData.classes } },
        select: { id: true },
      })
    ).map(x => x.id);
    if (classes.length < sanitizedData.classes.length) {
      // Identify invalid ids
      const invalidIds = sanitizedData.classes.filter(id => !classes.includes(id));
      throw new NotFoundError(`Invalid class ids: ${invalidIds}`);
    }
  }

  // Validate instructor ids
  if (sanitizedData?.driving_instructors?.length) {
    const driving_instructors = (
      await prisma.drivingInstructor.findMany({
        where: { id: { in: sanitizedData.driving_instructors } },
        select: { id: true },
      })
    ).map(x => x.id);
    if (driving_instructors.length < sanitizedData.driving_instructors.length) {
      // Identify invalid ids
      const invalidIds = sanitizedData.driving_instructors.filter(
        id => !driving_instructors.includes(id)
      );
      throw new NotFoundError(`Invalid instructor ids: ${invalidIds}`);
    }
  }

  // Validate appointment ids
  if (sanitizedData?.appointments?.length) {
    const appointments = (
      await prisma.trainingAppointment.findMany({
        where: { id: { in: sanitizedData.appointments } },
        select: { id: true },
      })
    ).map(x => x.id);
    if (appointments.length < sanitizedData.appointments.length) {
      // Identify invalid ids
      const invalidIds = sanitizedData.appointments.filter(id => !appointments.includes(id));
      throw new NotFoundError(
        serviceMessages.validation.invalidIds("appointment", invalidIds.join(", "))
      );
    }
  }

  // generate new id
  let vehicleID: string;
  let vehicleIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (vehicleIdExists) {
    vehicleID = generateUniqueNumericalID(5);
    vehicleIdExists = await checkVehicleExist({ id: vehicleID });
  }

  // Create new vehicle object to be saved in database
  const vehicle: Vehicle & {
    classes?: string[];
    driving_instructors?: string[];
    appointments?: string[];
  } = {
    ...sanitizedData,
    id: vehicleID,
  };
  const record = await prisma.vehicle.create({
    data: {
      ...vehicle,
      classes: {
        connect: vehicle?.classes?.map((classId: string) => ({
          id: classId,
        })),
      },
      driving_instructors: {
        connect: vehicle?.driving_instructors?.map((instructorID: string) => ({
          id: instructorID,
        })),
      },
      appointments: {
        connect: vehicle?.appointments?.map((id: string) => ({
          id: id,
        })),
      },
    },
    include: {
      classes: { where: { deleted_at: null } },
      appointments: { where: { deleted_at: null } },
      driving_instructors: {
        where: { deleted_at: null },
        include: { image: true },
      },
    },
  });

  return record;
}

// Delete vehicle
async function deleteVehicles(ids: string[], language?: string): Promise<Prisma.BatchPayload> {
  // Fix #17: Rename to avoid shadowing module-level `messages` import
  const localMessages = getMessages(language);

  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(localMessages.validation.idsRequired("vehicle"));
  }

  // Check that ids are valid
  const idsExist = (
    await prisma.vehicle.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    })
  ).map(x => x.id);

  // Compare
  if (idsExist.length < ids.length) {
    // Extract ids
    const invalidIds = ids.filter(id => !idsExist.includes(id));
    // Fix #18: Use i18n system instead of hardcoded English error
    throw new NotFoundError(
      localMessages.validation.notFound(`vehicle (${invalidIds.join(", ")})`)
    );
  }

  const now = new Date();

  // Fix #8: Parallelize independent count queries with Promise.all
  const [futureAppointmentsCount, pendingRequestsCount] = await Promise.all([
    // Protection Rule 1: Check for future appointments
    prisma.trainingAppointment.count({
      where: {
        vehicle_id: { in: ids },
        start: { gt: now },
        deleted_at: null,
        cancelled_at: null,
      },
    }),
    // Protection Rule 2: Check for pending booking requests
    prisma.bookingRequest.count({
      where: {
        vehicle_id: { in: ids },
        status: "PENDING",
      },
    }),
  ]);

  if (futureAppointmentsCount > 0) {
    throw new BadRequestError(
      localMessages.validation.cannotDeleteVehicleWithFutureAppointments(futureAppointmentsCount)
    );
  }

  if (pendingRequestsCount > 0) {
    throw new BadRequestError(
      localMessages.validation.cannotDeleteVehicleWithPendingRequests(pendingRequestsCount)
    );
  }

  const res = await prisma.vehicle.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });
  return res;
}

// Check vehicle exist (excludes soft-deleted vehicles)
async function checkVehicleExist({ name, id }: { name?: string; id?: string }): Promise<boolean> {
  try {
    const record = await prisma.vehicle.findFirst({
      where: {
        deleted_at: null,
        OR: [
          {
            name: name,
            id: id,
          },
        ],
      },
    });

    return record !== null;
  } catch {
    throw new Error(serviceMessages.general.prismaError());
  }
}

async function checkVehicleAvailabilityService(props: {
  vehicle_id: string;
  start_date: string;
  end_date: string;
}): Promise<boolean> {
  if (!props.vehicle_id) {
    throw new BadRequestError(messages.idIsRequired);
  }

  if (!props.start_date && !props.end_date) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("start_date, end_date"));
  }

  // First, check if the vehicle exists (non-deleted)
  const recordExist = await checkVehicleExist({ id: props.vehicle_id });
  if (!recordExist) {
    throw new NotFoundError(messages.notFound(props.vehicle_id));
  }

  // Get the vehicle and check its status
  const vehicle = await prisma.vehicle.findUnique({
    where: {
      id: props.vehicle_id,
      deleted_at: null,
      archived_at: null,
    },
    select: {
      id: true,
      status: true,
    },
  });

  // Vehicle must be ACTIVE to be available
  if (!vehicle || vehicle.status !== VehicleStatus.ACTIVE) {
    return false;
  }

  // Check for conflicting appointments
  // An appointment conflicts if:
  // 1. It starts before the requested end AND ends after the requested start (overlap)
  const conflictingAppointments = await prisma.trainingAppointment.findFirst({
    where: {
      vehicle_id: props.vehicle_id,
      deleted_at: null,
      archived_at: null,
      // Check for any overlap between existing appointment and requested time slot
      start: {
        lt: new Date(props.end_date),
      },
      end: {
        gt: new Date(props.start_date),
      },
    },
  });

  // Available if no conflicting appointments
  return conflictingAppointments === null;
}

async function getVehicleAppointmentsService(
  vehicle_id: string,
  query?: {
    start?: string;
    end?: string;
    instructor_id?: string;
    student_id?: string;
    class_id?: string;
    [key: string]: any;
  }
) {
  if (!vehicle_id) {
    throw new BadRequestError("Vehicle ID is required");
  }

  const vehicleExists = await checkVehicleExist({ id: vehicle_id });

  if (!vehicleExists) {
    throw new NotFoundError(`Vehicle with ID ${vehicle_id} not found`);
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
  if (query?.instructor_id) {
    appointmentWhere.instructor_id = query.instructor_id;
  }
  if (query?.student_id) {
    appointmentWhere.student_id = query.student_id;
  }
  if (query?.class_id) {
    appointmentWhere.class_id = query.class_id;
  }

  const appointments = await prisma.vehicle.findUnique({
    where: { id: vehicle_id },
    select: {
      appointments: {
        where: appointmentWhere,
        orderBy: { start: "asc" },
        include: {
          class: true,
          test_info: true,
          student: true,
          vehicle: true,
          instructor: true,
        },
      },
    },
  });

  return appointments?.appointments ?? [];
}

/**
 * Get minimal data needed for vehicle registration/edit form dropdowns.
 * Returns only id and name fields for instructors and classes.
 * This endpoint requires only vehicle management permissions, not instructor/class read permissions.
 */
async function getVehicleFormDependencies() {
  const [instructors, classes] = await Promise.all([
    prisma.drivingInstructor.findMany({
      where: { deleted_at: null },
      select: {
        id: true,
        first_name: true,
        last_name: true,
      },
      orderBy: [{ last_name: "asc" }, { first_name: "asc" }],
    }),
    prisma.class.findMany({
      where: { deleted_at: null },
      select: {
        id: true,
        name: true,
        category: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    instructors: instructors.map(i => ({
      id: i.id,
      name: `${i.first_name} ${i.last_name}`,
    })),
    classes: classes.map(c => ({
      id: c.id,
      name: c.name,
      category: c.category,
    })),
  };
}

export {
  getAllVehicles,
  getVehicle,
  createVehicle,
  updateVehicle,
  deleteVehicles,
  checkVehicleExist,
  checkVehicleAvailabilityService,
  getVehicleAppointmentsService,
  getVehicleFormDependencies,
};
