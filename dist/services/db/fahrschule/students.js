import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import prisma from "../../../prismaClient.js";
// Return all students
async function getAllStudents() {
    const record = await prisma.student.findMany({
        where: { deleted_at: null },
        include: {
            tuvs: true,
            payment_methods: true,
            benefactors: true,
            driving_instructors: { include: { image: true } },
            classes: true,
            courses: true,
            tickets: true,
            orders: true,
            invoices: true,
            trainings_progress: true,
            appointments: {
                include: { instructor: true, class: true, test_info: true },
            },
            payments: true,
            branch: true,
            image: true,
        },
        orderBy: { first_name: "asc" },
    });
    return record.map((student) => ({
        ...student,
        class: student.classes[0].name,
    }));
}
// Return single student
async function getStudent({ id, email }) {
    const user = await checkStudentExist({ email: email, id: id });
    if (!user)
        throw new NotFoundError("Student not found");
    const record = await prisma.student.findFirst({
        where: { OR: [{ id: id }, { email: email }], deleted_at: null },
        include: {
            tuvs: true,
            payment_methods: true,
            benefactors: true,
            driving_instructors: { include: { image: true } },
            classes: true,
            courses: true,
            tickets: true,
            orders: true,
            invoices: true,
            trainings_progress: true,
            appointments: true,
            payments: true,
            branch: true,
            image: true,
        },
    });
    return record;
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
                trainings_progress: {
                    createMany: {
                        data: [
                            {
                                name: "Überlandfahrten",
                                mandatory_hours: 4,
                                completed_hours: 0,
                                class_id: "JYLgAKxmslaNXTKNhVlt",
                            },
                            {
                                name: "Autobahnfahrten",
                                mandatory_hours: 4,
                                completed_hours: 0,
                                class_id: "JYLgAKxmslaNXTKNhVlt",
                            },
                            {
                                name: "Nachtfahrten",
                                mandatory_hours: 2,
                                completed_hours: 0,
                                class_id: "JYLgAKxmslaNXTKNhVlt",
                            },
                            {
                                name: "Übungsfahrten",
                                mandatory_hours: 10,
                                completed_hours: 0,
                                class_id: "JYLgAKxmslaNXTKNhVlt",
                            },
                            {
                                name: "Schalterstunden",
                                mandatory_hours: 4,
                                completed_hours: 0,
                                class_id: "JYLgAKxmslaNXTKNhVlt",
                            },
                            {
                                name: "TestFahrt",
                                mandatory_hours: 0,
                                completed_hours: 0,
                                class_id: "JYLgAKxmslaNXTKNhVlt",
                            },
                            {
                                name: "Sonstige",
                                mandatory_hours: 0,
                                completed_hours: 0,
                                class_id: "JYLgAKxmslaNXTKNhVlt",
                            },
                            {
                                name: "Theorie",
                                mandatory_hours: 12,
                                completed_hours: 0,
                                class_id: "JYLgAKxmslaNXTKNhVlt",
                            },
                        ],
                    },
                },
            },
            include: {
                tuvs: true,
                payment_methods: true,
                benefactors: true,
                driving_instructors: { include: { image: true } },
                classes: true,
                courses: true,
                tickets: true,
                orders: true,
                invoices: true,
                trainings_progress: true,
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
                trainings_progress: {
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
                driving_instructors: { include: { image: true } },
                classes: true,
                courses: true,
                tickets: true,
                orders: true,
                invoices: true,
                trainings_progress: true,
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
    const record = await prisma.student.findMany({
        where: {
            OR: [{ id: id }, { email: email }],
        },
    });
    return record.length > 0 ? true : false;
}
async function validateStudents(ids) {
    if (!ids)
        throw new BadRequestError("Provide a student's id.");
    if (Array.isArray(ids)) {
        const records = await prisma.student.findMany({
            where: {
                id: { in: ids },
                deleted_at: null,
            },
            select: { id: true },
        });
        // Check that all ids are valid
        if (records.length < ids.length) {
            // Extract missing ids
            const student = records.map((x) => x.id);
            const invalidIds = ids.filter((id) => !student.includes(id));
            if (invalidIds.length > 0) {
                throw new NotFoundError(`Invalid student ids: ${invalidIds.join(", ")}`);
            }
        }
    }
    else {
        const record = await prisma.student.findUnique({
            where: { id: ids },
        });
        if (!record)
            throw new NotFoundError(`Invalid student id: ${record}`);
    }
}
async function getStudentInstructorsService(id, options) {
    // Validate student id
    validateStudents(id);
    // Convert start and end to Date objects if provided
    const startDate = options.start ? new Date(options.start) : undefined;
    const endDate = options.end ? new Date(options.end) : undefined;
    const student = await prisma.student.findUnique({
        where: { id: id },
        select: {
            driving_instructors: {
                where: {
                    deleted_at: null,
                    // Filter instructors based on availability if date range is provided
                    ...(startDate && endDate
                        ? {
                            // Ensure instructor has no conflicting training appointments in the range
                            training_appointments: {
                                none: {
                                    OR: [
                                        {
                                            deleted_at: null,
                                            start: { lt: endDate },
                                            end: { gt: startDate },
                                        },
                                    ],
                                },
                            },
                        }
                        : {}),
                },
                // Include relevant instructor fields
                include: {
                    classes: { where: { deleted_at: null } },
                    vehicles: { where: { deleted_at: null } },
                    image: true,
                },
            },
        },
    });
    return student.driving_instructors;
}
export { getAllStudents, getStudent, createStudent, updateStudent, deleteStudents, checkStudentExist, validateStudents, getStudentInstructorsService, };
//# sourceMappingURL=students.js.map