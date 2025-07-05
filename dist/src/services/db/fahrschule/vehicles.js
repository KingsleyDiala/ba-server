import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import { messages } from "../../../config/messages.js";
import { generateUniqueNumericalID } from "../auxFunctions.js";
// Return all vehicles
async function getAllVehicles() {
    const record = await prisma.vehicle.findMany({
        where: { deleted_at: null },
        include: {
            classes: { where: { deleted_at: null } },
            appointments: { where: { deleted_at: null } },
            driving_instructors: { where: { deleted_at: null } },
        },
        orderBy: { name: "asc" },
    });
    return record;
}
// Return single vehicle
async function getVehicle({ id }) {
    if (!id) {
        throw new BadRequestError("ID is required to get record!");
    }
    const vehicleExists = await checkVehicleExist({ id: id });
    if (!vehicleExists) {
        throw new NotFoundError("Vehicle not found");
    }
    const record = await prisma.vehicle.findUnique({
        where: { id: id, deleted_at: null },
        include: {
            classes: { where: { deleted_at: null } },
            appointments: { where: { deleted_at: null } },
            driving_instructors: { where: { deleted_at: null } },
        },
    });
    return record;
}
// Update vehicle
async function updateVehicle({ id, data, }) {
    const recordExist = await checkVehicleExist({ id: id });
    // Throw error if vehicle doesn't exist
    if (!recordExist) {
        throw new Error(`Vehicle not found!`);
    }
    // Validate class ids
    if (data?.classes?.length) {
        const classes = (await prisma.class.findMany({
            where: { id: { in: data.classes } },
            select: { id: true },
        })).map((x) => x.id);
        if (classes.length < data.classes.length) {
            // Identify invalid ids
            const invalidIds = data.classes.filter((id) => !classes.includes(id));
            throw new NotFoundError(`Invalid class ids: ${invalidIds}`);
        }
    }
    // Validate instructor ids
    if (data?.driving_instructors?.length) {
        const driving_instructors = (await prisma.drivingInstructor.findMany({
            where: { id: { in: data.driving_instructors } },
            select: { id: true },
        })).map((x) => x.id);
        if (driving_instructors.length < data.driving_instructors.length) {
            // Identify invalid ids
            const invalidIds = data.driving_instructors.filter((id) => !driving_instructors.includes(id));
            throw new NotFoundError(`Invalid instructor ids: ${invalidIds}`);
        }
    }
    // Validate appointment ids
    if (data?.appointments?.length) {
        const appointments = (await prisma.trainingAppointment.findMany({
            where: { id: { in: data.appointments } },
            select: { id: true },
        })).map((x) => x.id);
        if (appointments.length < data.appointments.length) {
            // Identify invalid ids
            const invalidIds = data.appointments.filter((id) => !appointments.includes(id));
            throw new NotFoundError(`Invalid instructor ids: ${invalidIds}`);
        }
    }
    const record = await prisma.vehicle.update({
        where: { id: id },
        data: {
            ...data,
            classes: {
                set: data?.classes?.map((id) => ({ id: id })),
            },
            driving_instructors: {
                set: data?.driving_instructors?.map((id) => ({
                    id: id,
                })),
            },
            appointments: {
                set: data?.appointments?.map((id) => ({
                    id: id,
                })),
            },
        },
        include: {
            classes: { where: { deleted_at: null } },
            appointments: { where: { deleted_at: null } },
            driving_instructors: { where: { deleted_at: null } },
        },
    });
    return record;
}
// Create new vehicle
async function createVehicle(data) {
    // Check if vehicle already exists
    const recordExist = await checkVehicleExist({ name: data.name });
    if (recordExist) {
        throw new BadRequestError("Vehicle already exists!");
    }
    // Validate class ids
    if (data?.classes?.length) {
        const classes = (await prisma.class.findMany({
            where: { id: { in: data.classes } },
            select: { id: true },
        })).map((x) => x.id);
        if (classes.length < data.classes.length) {
            // Identify invalid ids
            const invalidIds = data.classes.filter((id) => !classes.includes(id));
            throw new NotFoundError(`Invalid class ids: ${invalidIds}`);
        }
    }
    // Validate instructor ids
    if (data?.driving_instructors?.length) {
        const driving_instructors = (await prisma.drivingInstructor.findMany({
            where: { id: { in: data.driving_instructors } },
            select: { id: true },
        })).map((x) => x.id);
        if (driving_instructors.length < data.driving_instructors.length) {
            // Identify invalid ids
            const invalidIds = data.driving_instructors.filter((id) => !driving_instructors.includes(id));
            throw new NotFoundError(`Invalid instructor ids: ${invalidIds}`);
        }
    }
    // Validate appointment ids
    if (data?.appointments?.length) {
        const appointments = (await prisma.trainingAppointment.findMany({
            where: { id: { in: data.appointments } },
            select: { id: true },
        })).map((x) => x.id);
        if (appointments.length < data.appointments.length) {
            // Identify invalid ids
            const invalidIds = data.appointments.filter((id) => !appointments.includes(id));
            throw new NotFoundError(`Invalid instructor ids: ${invalidIds}`);
        }
    }
    // generate new id
    let vehicleID;
    let vehicleIdExists = true;
    // Generate new id if id already assigned to a user.
    while (vehicleIdExists) {
        vehicleID = generateUniqueNumericalID(5);
        vehicleIdExists = await checkVehicleExist({ id: vehicleID });
    }
    // Create new vehicle object to be saved in database
    const vehicle = {
        ...data,
        id: vehicleID,
    };
    const record = prisma.vehicle.create({
        data: {
            ...vehicle,
            classes: {
                connect: vehicle?.classes?.map((classId) => ({
                    id: classId,
                })),
            },
            driving_instructors: {
                connect: vehicle?.driving_instructors?.map((instructorID) => ({
                    id: instructorID,
                })),
            },
            appointments: {
                connect: vehicle?.appointments?.map((id) => ({
                    id: id,
                })),
            },
        },
        include: {
            classes: { where: { deleted_at: null } },
            appointments: { where: { deleted_at: null } },
            driving_instructors: { where: { deleted_at: null } },
        },
    });
    return record;
}
// Delete vehicle
async function deleteVehicles(ids) {
    // Check if 'ids' is provided and is an array
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        throw new BadRequestError("Missing vehicle IDs.");
    }
    // Check that ids are valid
    const idsExist = (await prisma.vehicle.findMany({
        where: { id: { in: ids } },
        select: { id: true },
    })).map((x) => x.id);
    // Compare
    if (idsExist.length < ids.length) {
        // Extract ids
        const invalidIds = ids.filter((id) => !idsExist.includes(id));
        // Throw error
        throw new NotFoundError(`Vehicles with ids: ${invalidIds} not found!`);
    }
    const res = await prisma.vehicle.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date() },
    });
    return res;
}
// Check vehicle exist
async function checkVehicleExist({ name, id, }) {
    try {
        const record = await prisma.vehicle.findFirst({
            where: {
                OR: [
                    {
                        name: name,
                        id: id,
                    },
                ],
            },
        });
        return record ? true : false;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem checking if user exists!");
    }
}
async function checkVehicleAvailabilityService(props) {
    if (!props.vehicle_id) {
        throw new BadRequestError(messages.idIsRequired);
    }
    if (!props.start_date && !props.end_date)
        throw new BadRequestError("start and end date is required");
    const recordExist = await checkVehicleExist({ id: props.vehicle_id });
    if (!recordExist)
        throw new NotFoundError(messages.notFound(props.vehicle_id));
    const vehicles = await prisma.vehicle.findUnique({
        where: {
            appointments: {
                none: {
                    OR: [
                        {
                            start: {
                                lte: props.end_date,
                            },
                            end: {
                                gte: props.start_date,
                            },
                        },
                        {
                            start: {
                                lte: props.start_date,
                            },
                            end: {
                                gte: props.end_date,
                            },
                        },
                    ],
                },
            },
            id: props.vehicle_id,
            status: { equals: "Aktiv" },
            deleted_at: null,
            archived_at: null,
        },
    });
    return !!vehicles;
}
async function getVehicleAppointmentsService(vehicle_id, query) {
    if (!vehicle_id) {
        throw new BadRequestError("Vehicle ID is required");
    }
    const vehicleExists = await checkVehicleExist({ id: vehicle_id });
    if (!vehicleExists) {
        throw new NotFoundError(`Vehicle with ID ${vehicle_id} not found`);
    }
    // Build dynamic where clause for appointments
    const appointmentWhere = {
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
export { getAllVehicles, getVehicle, createVehicle, updateVehicle, deleteVehicles, checkVehicleExist, checkVehicleAvailabilityService, getVehicleAppointmentsService, };
//# sourceMappingURL=vehicles.js.map