import { PrismaClient } from "@prisma/client";
import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import { messages } from "../../../config/messages.js";
const prisma = new PrismaClient();
// Return all vehicles
async function getAllVehicles() {
    try {
        const record = await prisma.vehicle.findMany({
            where: { deleted_at: null },
            include: { classes: true, appointments: true, driving_instructors: true },
            orderBy: { name: "asc" },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting records from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Return single vehicle
async function getVehicle({ id }) {
    if (!id) {
        throw new Error("ID is required to get record!");
    }
    try {
        const record = await prisma.vehicle.findUnique({
            where: { id: id },
            include: { classes: true, appointments: true, driving_instructors: true },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting record from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Update vehicle
async function updateVehicle({ id, data }) {
    delete data.id;
    try {
        const record = await prisma.vehicle.update({
            where: { id: id },
            data: {
                ...data,
                classes: {
                    // @ts-ignore
                    connect: data?.classes?.map((classId) => ({ id: classId })),
                },
                driving_instructors: {
                    // @ts-ignore
                    connect: data?.driving_instructors?.map((instructorID) => ({
                        id: instructorID,
                    })),
                },
                appointments: {
                    // @ts-ignore
                    connect: data?.appointments?.map((appointmentID) => ({
                        id: appointmentID,
                    })),
                },
            },
            include: { classes: true, appointments: true, driving_instructors: true },
        });
        return record;
    }
    catch (error) {
        console.log(error);
        throw new Error("Prisma encountered a problem while updating record in database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Create new vehicle
async function createVehicle(data) {
    try {
        const record = prisma.vehicle.create({
            data: {
                ...data,
                classes: {
                    // @ts-ignore
                    connect: data?.classes?.map((classId) => ({ id: classId })),
                },
                driving_instructors: {
                    // @ts-ignore
                    connect: data?.driving_instructors?.map((instructorID) => ({
                        id: instructorID,
                    })),
                },
                appointments: {
                    // @ts-ignore
                    connect: data?.appointments?.map((appointmentID) => ({
                        id: appointmentID,
                    })),
                },
            },
            include: { classes: true, appointments: true, driving_instructors: true },
        });
        return record;
    }
    catch (error) {
        throw new Error(error);
    }
    finally {
        await prisma.$disconnect();
    }
}
// Delete vehicle
async function deleteVehicles(ids) {
    try {
        for (const id of ids) {
            await prisma.vehicle.delete({
                where: { id: id },
            });
        }
        return true;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem deleting record/s from database");
    }
    finally {
        await prisma.$disconnect();
    }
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
    finally {
        await prisma.$disconnect();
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
export { getAllVehicles, getVehicle, createVehicle, updateVehicle, deleteVehicles, checkVehicleExist, checkVehicleAvailabilityService, };
//# sourceMappingURL=vehicles.js.map