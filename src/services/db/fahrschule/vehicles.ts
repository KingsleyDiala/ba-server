import prisma from "../../../prismaClient.js";
import { Prisma, Vehicle, VehicleStatus } from "@prisma/client";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { messages } from "@/config/messages.js";
import { generateUniqueNumericalID } from "../auxFunctions.js";
import { serviceMessages, createServiceMessages } from "@/utils/service-translation-helper.js";
import { getVehicleBufferConfig } from "./companySettings.js";

function getMessages(language?: string) {
  return language ? createServiceMessages(language) : serviceMessages;
}

// Sanitize vehicle data - convert string numbers to proper types
function sanitizeVehicleData(data: any): any {
  const sanitized = { ...data };

  // Convert seats from string to integer if provided, ensure positive value
  if (sanitized.seats !== undefined && sanitized.seats !== null) {
    if (typeof sanitized.seats === "string") {
      const seatsNum = parseInt(sanitized.seats, 10);
      sanitized.seats = isNaN(seatsNum) || seatsNum < 1 ? null : seatsNum;
    } else if (typeof sanitized.seats === "number" && sanitized.seats < 1) {
      sanitized.seats = null;
    }
  }

  // Convert purchase_price from string to decimal if provided, ensure non-negative
  if (sanitized.purchase_price !== undefined && sanitized.purchase_price !== null) {
    if (typeof sanitized.purchase_price === "string") {
      const priceNum = parseFloat(sanitized.purchase_price);
      sanitized.purchase_price = isNaN(priceNum) || priceNum < 0 ? null : priceNum;
    } else if (typeof sanitized.purchase_price === "number" && sanitized.purchase_price < 0) {
      sanitized.purchase_price = null;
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

// Return all vehicles (list view — excludes full appointment data for performance)
async function getAllVehicles() {
  const record = await prisma.vehicle.findMany({
    where: { deleted_at: null },
    include: {
      classes: { where: { deleted_at: null } },
      driving_instructors: {
        where: { deleted_at: null },
        include: { image: true },
      },
      branches: { where: { deleted_at: null } },
      _count: {
        select: {
          appointments: { where: { deleted_at: null, cancelled_at: null } },
        },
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
      appointments: { where: { deleted_at: null, cancelled_at: null } },
      driving_instructors: {
        where: { deleted_at: null },
        include: { image: true },
      },
      branches: { where: { deleted_at: null } },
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

  // Check if license plate is already in use by another vehicle
  if (data.license_plate) {
    const plateExists = await checkLicensePlateExists(data.license_plate, id);
    if (plateExists) {
      throw new BadRequestError(serviceMessages.validation.licensePlateAlreadyExists());
    }
  }

  // Sanitize data to convert string numbers to proper types
  const sanitizedData = sanitizeVehicleData(data);

  // Validate status transitions — prevent moving to non-ACTIVE statuses if future appointments exist
  if (sanitizedData.status && sanitizedData.status !== VehicleStatus.ACTIVE) {
    const currentVehicle = await prisma.vehicle.findUnique({
      where: { id },
      select: { status: true },
    });

    // Only check if status is actually changing
    if (currentVehicle && currentVehicle.status !== sanitizedData.status) {
      const futureAppointmentsCount = await prisma.trainingAppointment.count({
        where: {
          vehicle_id: id,
          start: { gt: new Date() },
          deleted_at: null,
          cancelled_at: null,
        },
      });

      if (futureAppointmentsCount > 0) {
        throw new BadRequestError(
          `Cannot change vehicle status: ${futureAppointmentsCount} future appointment(s) exist. Cancel or reassign them first.`
        );
      }
    }
  }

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

  // Validate branch ids
  if (sanitizedData?.branches?.length) {
    const branches = (
      await prisma.branch.findMany({
        where: { id: { in: sanitizedData.branches }, deleted_at: null },
        select: { id: true },
      })
    ).map(x => x.id);
    if (branches.length < sanitizedData.branches.length) {
      const invalidIds = sanitizedData.branches.filter((bid: string) => !branches.includes(bid));
      throw new NotFoundError(`Invalid branch ids: ${invalidIds}`);
    }
  }

  // Build relation updates only for explicitly provided arrays
  // This prevents silently removing existing relations when they're not in the payload
  const relationUpdates: any = {};
  if (sanitizedData.classes !== undefined) {
    relationUpdates.classes = {
      set: sanitizedData.classes.map((classId: string) => ({ id: classId })),
    };
  }
  if (sanitizedData.driving_instructors !== undefined) {
    relationUpdates.driving_instructors = {
      set: sanitizedData.driving_instructors.map((instructorId: string) => ({ id: instructorId })),
    };
  }
  if (sanitizedData.appointments !== undefined) {
    relationUpdates.appointments = {
      set: sanitizedData.appointments.map((appointmentId: string) => ({ id: appointmentId })),
    };
  }
  if (sanitizedData.branches !== undefined) {
    relationUpdates.branches = {
      set: sanitizedData.branches.map((branchId: string) => ({ id: branchId })),
    };
  }

  // Remove relation arrays from scalar data to avoid Prisma conflicts
  const {
    classes: _c,
    driving_instructors: _di,
    appointments: _a,
    branches: _b,
    ...scalarData
  } = sanitizedData;

  const record = await prisma.vehicle.update({
    where: { id: id },
    data: {
      ...scalarData,
      ...relationUpdates,
    },
    include: {
      classes: { where: { deleted_at: null } },
      appointments: { where: { deleted_at: null, cancelled_at: null } },
      driving_instructors: {
        where: { deleted_at: null },
        include: { image: true },
      },
      branches: { where: { deleted_at: null } },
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

  // Check if license plate is already in use
  if (data.license_plate) {
    const plateExists = await checkLicensePlateExists(data.license_plate);
    if (plateExists) {
      throw new BadRequestError(serviceMessages.validation.licensePlateAlreadyExists());
    }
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

  // Validate branch ids
  if (sanitizedData?.branches?.length) {
    const branches = (
      await prisma.branch.findMany({
        where: { id: { in: sanitizedData.branches }, deleted_at: null },
        select: { id: true },
      })
    ).map(x => x.id);
    if (branches.length < sanitizedData.branches.length) {
      const invalidIds = sanitizedData.branches.filter((bid: string) => !branches.includes(bid));
      throw new NotFoundError(`Invalid branch ids: ${invalidIds}`);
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
    branches?: string[];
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
      branches: {
        connect: vehicle?.branches?.map((branchId: string) => ({
          id: branchId,
        })),
      },
    },
    include: {
      classes: { where: { deleted_at: null } },
      appointments: { where: { deleted_at: null, cancelled_at: null } },
      driving_instructors: {
        where: { deleted_at: null },
        include: { image: true },
      },
      branches: { where: { deleted_at: null } },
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

// Check if a license plate is already in use by another (non-deleted) vehicle
async function checkLicensePlateExists(
  licensePlate: string,
  excludeVehicleId?: string
): Promise<boolean> {
  if (!licensePlate) {
    return false;
  }

  const record = await prisma.vehicle.findFirst({
    where: {
      license_plate: licensePlate,
      deleted_at: null,
      ...(excludeVehicleId ? { id: { not: excludeVehicleId } } : {}),
    },
    select: { id: true },
  });

  return record !== null;
}

// Check vehicle exist (excludes soft-deleted vehicles)
async function checkVehicleExist({ name, id }: { name?: string; id?: string }): Promise<boolean> {
  try {
    // Build OR conditions only for provided parameters
    const conditions: Prisma.VehicleWhereInput[] = [];
    if (name !== undefined) {
      conditions.push({ name });
    }
    if (id !== undefined) {
      conditions.push({ id });
    }

    // Nothing to check if no parameters provided
    if (conditions.length === 0) {
      return false;
    }

    const record = await prisma.vehicle.findFirst({
      where: {
        deleted_at: null,
        OR: conditions,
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

  if (!props.start_date || !props.end_date) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("start_date, end_date"));
  }

  // Validate that dates are valid ISO strings
  const startDate = new Date(props.start_date);
  const endDate = new Date(props.end_date);

  if (isNaN(startDate.getTime())) {
    throw new BadRequestError("start_date is not a valid date");
  }
  if (isNaN(endDate.getTime())) {
    throw new BadRequestError("end_date is not a valid date");
  }
  if (startDate >= endDate) {
    throw new BadRequestError("start_date must be before end_date");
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

  // Check for conflicting appointments with configurable buffer time
  const bufferConfig = await getVehicleBufferConfig();
  let queryStart = startDate;
  let queryEnd = endDate;

  if (bufferConfig.enabled && bufferConfig.minutes > 0) {
    const bufferMs = bufferConfig.minutes * 60 * 1000;
    queryStart = new Date(startDate.getTime() - bufferMs);
    queryEnd = new Date(endDate.getTime() + bufferMs);
  }

  const conflictingAppointment = await prisma.trainingAppointment.findFirst({
    where: {
      vehicle_id: props.vehicle_id,
      deleted_at: null,
      archived_at: null,
      cancelled_at: null,
      start: {
        lt: queryEnd,
      },
      end: {
        gt: queryStart,
      },
    },
  });

  if (conflictingAppointment !== null) {
    return false;
  }

  // Check for overlapping availability exceptions (blocked periods)
  // Use queryStart/queryEnd to apply the same buffer as appointments
  const conflictingException = await prisma.vehicleAvailabilityException.findFirst({
    where: {
      vehicle_id: props.vehicle_id,
      deleted_at: null,
      start: {
        lt: queryEnd,
      },
      end: {
        gt: queryStart,
      },
    },
  });

  // Available if no conflicting appointments AND no conflicting exceptions
  return conflictingException === null;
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
  // Exclude cancelled by default; include them when explicitly requested (e.g. calendar "show cancelled" toggle)
  const appointmentWhere: any = {
    deleted_at: null,
    archived_at: null,
    ...(query?.include_cancelled !== "true" && { cancelled_at: null }),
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
  const [instructors, classes, branches] = await Promise.all([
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
    prisma.branch.findMany({
      where: { deleted_at: null, is_active: true },
      select: { id: true, name: true },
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
    branches: branches.map(b => ({
      id: b.id,
      name: b.name,
    })),
  };
}

// Bulk update vehicles (status changes)
async function bulkUpdateVehicles(
  ids: string[],
  updates: { status?: string },
  language?: string
): Promise<{ updated: number; failed: string[]; errors: string[] }> {
  const localMessages = getMessages(language);

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(localMessages.validation.idsRequired("vehicle"));
  }

  if (!updates.status) {
    throw new BadRequestError(localMessages.validation.fieldsRequired("status"));
  }

  // Validate all IDs exist and are not deleted
  const existingVehicles = await prisma.vehicle.findMany({
    where: { id: { in: ids }, deleted_at: null },
    select: { id: true, status: true, name: true },
  });

  const existingIds = existingVehicles.map(v => v.id);
  const notFoundIds = ids.filter(id => !existingIds.includes(id));

  if (notFoundIds.length === ids.length) {
    throw new NotFoundError(
      localMessages.validation.notFound(`vehicle (${notFoundIds.join(", ")})`)
    );
  }

  const failed: string[] = [...notFoundIds];
  const errors: string[] = notFoundIds.map(id =>
    localMessages.validation.notFound(`vehicle ${id}`)
  );
  const toUpdate: string[] = [];

  // For non-ACTIVE status changes, check each vehicle for future appointments
  if (updates.status !== VehicleStatus.ACTIVE) {
    // Separate vehicles into those with changing status and those without
    const unchangedStatusIds = existingVehicles
      .filter(v => v.status === updates.status)
      .map(v => v.id);
    toUpdate.push(...unchangedStatusIds);

    const changingVehicles = existingVehicles.filter(v => v.status !== updates.status);
    const changingIds = changingVehicles.map(v => v.id);

    if (changingIds.length > 0) {
      // Single batch query for all vehicles with future appointments
      const vehiclesWithAppointments = await prisma.trainingAppointment.groupBy({
        by: ["vehicle_id"],
        where: {
          vehicle_id: { in: changingIds },
          start: { gt: new Date() },
          deleted_at: null,
          cancelled_at: null,
        },
        _count: { id: true },
      });

      const blockedVehicleIds = new Set(
        vehiclesWithAppointments.filter(v => v._count.id > 0).map(v => v.vehicle_id)
      );

      for (const vehicle of changingVehicles) {
        if (blockedVehicleIds.has(vehicle.id)) {
          failed.push(vehicle.id);
          errors.push(
            localMessages.custom("vehicleBulk.hasAppointments", {
              vehicle: vehicle.name || vehicle.id,
            })
          );
        } else {
          toUpdate.push(vehicle.id);
        }
      }
    }
  } else {
    toUpdate.push(...existingIds);
  }

  // Perform the bulk update for eligible vehicles
  let updatedCount = 0;
  if (toUpdate.length > 0) {
    const result = await prisma.vehicle.updateMany({
      where: { id: { in: toUpdate } },
      data: { status: updates.status as VehicleStatus },
    });
    updatedCount = result.count;
  }

  return {
    updated: updatedCount,
    failed,
    errors,
  };
}

async function bulkAssignClassesToVehicles(
  ids: string[],
  classIds: string[],
  mode: "add" | "replace",
  language?: string
): Promise<{ updated: number; failed: string[]; errors: string[] }> {
  const localMessages = getMessages(language);

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(localMessages.validation.idsRequired("vehicle"));
  }
  if (!classIds || !Array.isArray(classIds) || classIds.length === 0) {
    throw new BadRequestError(localMessages.validation.fieldsRequired("class_ids"));
  }

  // Validate vehicles exist
  const existingVehicles = await prisma.vehicle.findMany({
    where: { id: { in: ids }, deleted_at: null },
    select: { id: true, name: true },
  });

  const existingIds = existingVehicles.map(v => v.id);
  const notFoundIds = ids.filter(id => !existingIds.includes(id));

  if (notFoundIds.length === ids.length) {
    throw new NotFoundError(
      localMessages.validation.notFound(`vehicle (${notFoundIds.join(", ")})`)
    );
  }

  // Validate classes exist
  const existingClasses = await prisma.class.findMany({
    where: { id: { in: classIds } },
    select: { id: true },
  });
  const validClassIds = existingClasses.map(c => c.id);
  const invalidClassIds = classIds.filter(id => !validClassIds.includes(id));

  if (validClassIds.length === 0) {
    throw new BadRequestError(
      localMessages.validation.notFound(`class (${invalidClassIds.join(", ")})`)
    );
  }

  const failed: string[] = [...notFoundIds];
  const errors: string[] = notFoundIds.map(id =>
    localMessages.validation.notFound(`vehicle ${id}`)
  );

  if (invalidClassIds.length > 0) {
    errors.push(localMessages.validation.notFound(`class (${invalidClassIds.join(", ")})`));
  }

  // Use transaction to assign classes to each vehicle
  const classConnect = validClassIds.map(id => ({ id }));

  await prisma.$transaction(
    existingIds.map(vehicleId =>
      prisma.vehicle.update({
        where: { id: vehicleId },
        data: {
          classes: mode === "replace" ? { set: classConnect } : { connect: classConnect },
        },
      })
    )
  );

  return {
    updated: existingIds.length,
    failed,
    errors,
  };
}

async function bulkAssignInstructorsToVehicles(
  ids: string[],
  instructorIds: string[],
  mode: "add" | "replace",
  language?: string
): Promise<{ updated: number; failed: string[]; errors: string[] }> {
  const localMessages = getMessages(language);

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(localMessages.validation.idsRequired("vehicle"));
  }
  if (!instructorIds || !Array.isArray(instructorIds) || instructorIds.length === 0) {
    throw new BadRequestError(localMessages.validation.fieldsRequired("instructor_ids"));
  }

  // Validate vehicles exist
  const existingVehicles = await prisma.vehicle.findMany({
    where: { id: { in: ids }, deleted_at: null },
    select: { id: true, name: true },
  });

  const existingIds = existingVehicles.map(v => v.id);
  const notFoundIds = ids.filter(id => !existingIds.includes(id));

  if (notFoundIds.length === ids.length) {
    throw new NotFoundError(
      localMessages.validation.notFound(`vehicle (${notFoundIds.join(", ")})`)
    );
  }

  // Validate instructors exist
  const existingInstructors = await prisma.drivingInstructor.findMany({
    where: { id: { in: instructorIds }, deleted_at: null },
    select: { id: true },
  });
  const validInstructorIds = existingInstructors.map(i => i.id);
  const invalidInstructorIds = instructorIds.filter(id => !validInstructorIds.includes(id));

  if (validInstructorIds.length === 0) {
    throw new BadRequestError(
      localMessages.validation.notFound(`instructor (${invalidInstructorIds.join(", ")})`)
    );
  }

  const failed: string[] = [...notFoundIds];
  const errors: string[] = notFoundIds.map(id =>
    localMessages.validation.notFound(`vehicle ${id}`)
  );

  if (invalidInstructorIds.length > 0) {
    errors.push(
      localMessages.validation.notFound(`instructor (${invalidInstructorIds.join(", ")})`)
    );
  }

  // Use transaction to assign instructors to each vehicle
  const instructorConnect = validInstructorIds.map(id => ({ id }));

  await prisma.$transaction(
    existingIds.map(vehicleId =>
      prisma.vehicle.update({
        where: { id: vehicleId },
        data: {
          driving_instructors:
            mode === "replace" ? { set: instructorConnect } : { connect: instructorConnect },
        },
      })
    )
  );

  return {
    updated: existingIds.length,
    failed,
    errors,
  };
}

export {
  getAllVehicles,
  getVehicle,
  createVehicle,
  updateVehicle,
  deleteVehicles,
  checkVehicleExist,
  checkLicensePlateExists,
  bulkUpdateVehicles,
  bulkAssignClassesToVehicles,
  bulkAssignInstructorsToVehicles,
  checkVehicleAvailabilityService,
  getVehicleAppointmentsService,
  getVehicleFormDependencies,
};
