import { Prisma, PrismaClient, } from "@prisma/client";
const prisma = new PrismaClient();
// Return all training appointments
async function getAllTrainingAppointments() {
    try {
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
    catch (error) {
        throw new Error("Prisma encountered a problem while getting records from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Return single training appointment
async function getTrainingAppointment(id) {
    try {
        const record = await prisma.trainingAppointment.findMany({
            where: { OR: [{ id: id }], deleted_at: null },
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
    catch (error) {
        throw new Error("Prisma encountered a problem while getting record from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Update training appointment
async function updateTrainingAppointment(id, data) {
    try {
        const record = await prisma.trainingAppointment.update({
            where: { id: id },
            data: {
                ...data,
                ...(data.student && {
                    student: { connect: { id: data.student } },
                }),
                ...(data.class && {
                    class: { connect: { id: data.class } },
                }),
                payments: { set: data?.payments.map((x) => ({ id: x })) },
                ...{
                    ...(data.instructor && {
                        instructor: { connect: { id: data.instructor } },
                    }),
                },
                ...{
                    ...(data.vehicle && {
                        vehicle: { connect: { id: data.vehicle } },
                    }),
                },
                ...{
                    ...(data.test_info && {
                        test_info: { connect: { id: data.test_info } },
                    }),
                },
            },
            include: {
                test_info: true,
                payments: true,
                instructor: true,
                student: true,
                vehicle: true,
                class: true,
            },
        });
        return record;
    }
    catch (error) {
        throw new Error(error.message ||
            "Prisma encountered a problem updating record in database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Create new training appointment
async function createTrainingAppointment(data) {
    try {
        const record = prisma.trainingAppointment.create({
            data: {
                ...data,
                ...(data.student && { student: { connect: { id: data.student } } }),
                ...(data.class && { class: { connect: { id: data.class } } }),
                ...{
                    ...(data.payments && {
                        payments: {
                            connect: data.payments.map((x) => ({ id: x })),
                        },
                    }),
                },
                ...{
                    ...(data.instructor && {
                        instructor: { connect: { id: data.instructor } },
                    }),
                },
                ...{
                    ...(data.vehicle && {
                        vehicle: { connect: { id: data.vehicle } },
                    }),
                },
                ...{
                    ...(data.test_info && {
                        test_info: { connect: { id: data.test_info } },
                    }),
                },
                ...{
                    ...(data.price && {
                        price: new Prisma.Decimal(data.price),
                    }),
                },
            },
            include: {
                test_info: true,
                payments: true,
                instructor: true,
                student: true,
                vehicle: true,
                class: true,
            },
        });
        return record;
    }
    catch (error) {
        throw new Error(error.message ||
            "Prisma encountered a problem creating record in database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Delete training appointment
async function deleteTrainingAppointments(ids) {
    try {
        await prisma.trainingAppointment.deleteMany({
            where: { id: { in: ids } },
        });
        return true;
    }
    catch (error) {
        throw new Error(error.message || "Prisma encountered a problem deleting record!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Check training appointment exist
async function checkTrainingAppointmentExist(id) {
    try {
        const record = await prisma.trainingAppointment.findMany({
            where: {
                OR: [{ id: id }],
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
export { getAllTrainingAppointments, getTrainingAppointment, createTrainingAppointment, updateTrainingAppointment, deleteTrainingAppointments, checkTrainingAppointmentExist, };
//# sourceMappingURL=trainingAppointment.js.map