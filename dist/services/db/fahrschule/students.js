import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all students
async function getAllStudents() {
    try {
        const record = await prisma.student.findMany({
            where: { deleted_at: null },
            include: {
                tuvs: true,
                payment_methods: true,
                benefactors: true,
                driving_instructors: true,
                classes: true,
                courses: true,
                tickets: true,
                orders: true,
                invoices: true,
                trainings: true,
                appointments: {
                    include: { instructor: true, class: true, test_info: true },
                },
                payments: true,
                branch: true,
                image: true,
            },
            orderBy: { first_name: "asc" },
        });
        return record;
    }
    catch (error) {
        console.log(error);
        throw new Error("Prisma encountered a problem while getting records from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Return single student
async function getStudent({ id, email }) {
    try {
        const record = await prisma.student.findMany({
            where: { OR: [{ id: id }, { email: email }], deleted_at: null },
            include: {
                tuvs: true,
                payment_methods: true,
                benefactors: true,
                driving_instructors: true,
                classes: true,
                courses: true,
                tickets: true,
                orders: true,
                invoices: true,
                trainings: true,
                appointments: true,
                payments: true,
                branch: true,
                image: true,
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
// Update student
async function updateStudent({ id, data, }) {
    try {
        const record = await prisma.student.update({
            where: { id: id },
            data: {
                ...data,
                tuvs: {
                    ...{
                        ...(data.tuvs && {
                            connect: data?.tuvs?.map((tuvId) => ({ id: tuvId })),
                        }),
                    },
                    ...{
                        ...(data.delete_tuvs && {
                            disconnect: data?.delete_tuvs?.map((tuvId) => ({
                                id: tuvId,
                            })),
                        }),
                    },
                },
                payment_methods: {
                    ...{
                        ...(data.payment_methods && {
                            connect: data?.payment_methods?.map((paymentMethodId) => ({
                                id: paymentMethodId,
                            })),
                        }),
                    },
                    ...{
                        ...(data.delete_payment_methods && {
                            disconnect: data?.delete_payment_methods?.map((paymentMethodId) => ({ id: paymentMethodId })),
                        }),
                    },
                },
                benefactors: {
                    ...{
                        ...(data.benefactors && {
                            connect: data?.benefactors?.map((benefactorId) => ({
                                id: benefactorId,
                            })),
                        }),
                    },
                    ...{
                        ...(data.delete_benefactors && {
                            disconnect: data?.delete_benefactors?.map((benefactorId) => ({
                                id: benefactorId,
                            })),
                        }),
                    },
                },
                driving_instructors: {
                    connect: data?.driving_instructors?.map((instructorId) => ({
                        id: instructorId,
                    })),
                    ...{
                        ...(data.delete_instructors && {
                            disconnect: data?.delete_instructors?.map((instructorId) => ({
                                id: instructorId,
                            })),
                        }),
                    },
                },
                classes: {
                    connect: data?.classes?.map((classId) => ({ id: classId })),
                    // @ts-ignore
                    disconnect: data?.delete_classes?.map((classId) => ({
                        id: classId,
                    })),
                },
                courses: {
                    connect: data?.courses?.map((courseId) => ({ id: courseId })),
                    // @ts-ignore
                    disconnect: data?.delete_courses?.map((courseId) => ({
                        id: courseId,
                    })),
                },
                tickets: {
                    // @ts-ignore
                    connect: data?.tickets?.map((ticketId) => ({ id: ticketId })),
                    // @ts-ignore
                    disconnect: data?.delete_tickets?.map((ticketId) => ({
                        id: ticketId,
                    })),
                },
                orders: {
                    // @ts-ignore
                    connect: data?.orders?.map((orderId) => ({ id: orderId })),
                    // @ts-ignore
                    disconnect: data?.delete_orders?.map((orderId) => ({
                        id: orderId,
                    })),
                },
                invoices: {
                    // @ts-ignore
                    connect: data?.invoices?.map((invoiceId) => ({
                        id: invoiceId,
                    })),
                    // @ts-ignore
                    disconnect: data?.delete_invoices?.map((invoiceId) => ({
                        id: invoiceId,
                    })),
                },
                trainings: {
                    // @ts-ignore
                    connect: data?.trainings?.map((trainingId) => ({
                        id: trainingId,
                    })),
                    // @ts-ignore
                    disconnect: data?.delete_trainings?.map((trainingId) => ({
                        id: trainingId,
                    })),
                },
                appointments: {
                    // @ts-ignore
                    connect: data?.appointments?.map((appointmentId) => ({
                        id: appointmentId,
                    })),
                    // @ts-ignore
                    disconnect: data?.delete_appointments?.map((appointmentId) => ({ id: appointmentId })),
                },
                payments: {
                    // @ts-ignore
                    connect: data?.payments?.map((paymentId) => ({
                        id: paymentId,
                    })),
                    // @ts-ignore
                    disconnect: data?.delete_payments?.map((paymentId) => ({
                        id: paymentId,
                    })),
                },
            },
            include: {
                branch: true,
                tuvs: true,
                payment_methods: true,
                benefactors: true,
                driving_instructors: true,
                classes: true,
                courses: true,
                tickets: true,
                orders: true,
                invoices: true,
                trainings: true,
                appointments: true,
                payments: true,
                image: true,
            },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while updating record in database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Create new student
async function createStudent(data) {
    try {
        const record = prisma.student.create({
            data: {
                ...data,
                tuvs: {
                    connect: data?.tuvs?.map((tuvId) => ({ id: tuvId })),
                },
                payment_methods: {
                    connect: data?.payment_methods?.map((paymentMethodId) => ({
                        id: paymentMethodId,
                    })),
                },
                benefactors: {
                    connect: data?.benefactors?.map((benefactorId) => ({
                        id: benefactorId,
                    })),
                },
                driving_instructors: {
                    connect: data?.driving_instructors?.map((instructorId) => ({
                        id: instructorId,
                    })),
                },
                classes: {
                    connect: data?.classes?.map((classId) => ({ id: classId })),
                },
                courses: {
                    connect: data?.courses?.map((courseId) => ({ id: courseId })),
                },
                ...{
                    ...(data.instructors && {
                        connect: data?.instructors?.map((x) => ({
                            id: x,
                        })),
                    }),
                },
            },
            include: {
                tuvs: true,
                payment_methods: true,
                benefactors: true,
                driving_instructors: true,
                classes: true,
                courses: true,
                tickets: true,
                orders: true,
                invoices: true,
                trainings: true,
                appointments: true,
                payments: true,
                branch: true,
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
// Delete student
async function deleteStudents(ids) {
    try {
        for (const id of ids) {
            await prisma.student.delete({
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
// Check student exist
async function checkStudentExist({ id, email, }) {
    try {
        const record = await prisma.student.findMany({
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
export { getAllStudents, getStudent, createStudent, updateStudent, deleteStudents, checkStudentExist, };
//# sourceMappingURL=students.js.map