import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all instructors
async function getAllInstructors() {
    try {
        const record = await prisma.drivingInstructor.findMany({
            where: { deleted_at: null },
            include: {
                classes: true,
                vehicles: true,
                image: true,
            },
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
// Return single drivingInstructor
async function getInstructor({ id, email }) {
    try {
        const record = await prisma.drivingInstructor.findMany({
            where: { OR: [{ id: id }, { email: email }], deleted_at: null },
            include: {
                classes: true,
                vehicles: true,
                image: true,
            },
        });
        return record[0];
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting record from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Update drivingInstructor
async function updateInstructor(data) {
    try {
        const record = await prisma.drivingInstructor.update({
            where: { id: data.id },
            data: {
                ...data,
                ...{
                    ...(data.classes && {
                        classes: { connect: data.classes.map((x) => ({ id: x })) },
                    }),
                },
                ...{
                    ...(data.vehicles && {
                        vehicles: { connect: data.vehicles.map((x) => ({ id: x })) },
                    }),
                },
            },
            include: {
                classes: true,
                vehicles: true,
                image: true,
            },
        });
        return record;
    }
    catch (error) {
        throw new Error(error.message ||
            "Prisma encountered a problem while updating record in database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Create new drivingInstructor
async function createInstructor(data) {
    try {
        const record = prisma.drivingInstructor.create({
            data: {
                ...data,
                ...{
                    ...(data.classes && {
                        classes: { connect: data.classes.map((x) => ({ id: x })) },
                    }),
                },
                ...{
                    ...(data.vehicles && {
                        vehicles: { connect: data.vehicles.map((x) => ({ id: x })) },
                    }),
                },
                availability: {
                    createMany: {
                        data: [
                            {
                                day: "Montag",
                                from_time: "08:00",
                                till_time: "16:30",
                            },
                            {
                                day: "Dienstag",
                                from_time: "08:00",
                                till_time: "16:30",
                            },
                            {
                                day: "Mittwoch",
                                from_time: "08:00",
                                till_time: "16:30",
                            },
                            {
                                day: "Donnerstag",
                                from_time: "08:00",
                                till_time: "16:30",
                            },
                            {
                                day: "Freitag",
                                from_time: "08:00",
                                till_time: "16:30",
                            },
                            {
                                day: "Samstag",
                                from_time: "08:00",
                                till_time: "16:30",
                            },
                            {
                                day: "Sonntag",
                                from_time: "08:00",
                                till_time: "16:30",
                            },
                        ],
                    },
                },
            },
            include: {
                classes: true,
                vehicles: true,
                image: true,
            },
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
// Delete drivingInstructor
async function deleteInstructors(ids) {
    try {
        for (const id of ids) {
            await prisma.drivingInstructor.delete({
                where: { id: id },
            });
        }
        return true;
    }
    catch (error) {
        console.log(error);
        throw new Error(error.message || "Prisma encountered a problem deleting record!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Check drivingInstructor exist
async function checkInstructorExist({ id, email, }) {
    try {
        const record = await prisma.drivingInstructor.findMany({
            where: {
                OR: [{ id: id }, { email: email }],
            },
        });
        return record.length > 0 ? true : false;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem checking if user exists!");
    }
    finally {
        await prisma.$disconnect();
    }
}
export { getAllInstructors, getInstructor, createInstructor, updateInstructor, deleteInstructors, checkInstructorExist, };
//# sourceMappingURL=instructors.js.map