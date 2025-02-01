import prisma from "../../../prismaClient.js";
// Return all test plans
async function getAllTestPlans() {
    try {
        const record = await prisma.testPlanner.findMany({
            where: { deleted_at: null },
            include: {
                test_center: true,
                students: true,
                appointment_info: true,
                class: true,
            },
            orderBy: { date: "asc" },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting records from database!");
    }
}
// Return single test plan
async function getTestPlan({ id }) {
    try {
        const record = await prisma.testPlanner.findMany({
            where: { OR: [{ id: id }], deleted_at: null },
            include: {
                test_center: true,
                students: true,
                appointment_info: true,
                class: true,
            },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting record from database!");
    }
}
// Update test plan
async function updateTestPlan(data) {
    try {
        const record = await prisma.testPlanner.update({
            where: { id: data.id },
            data: {
                ...data,
                ...(data.students && {
                    students: { connect: data.students.map((x) => ({ id: x })) },
                }),
                ...(data.appointment_info && {
                    appointment_info: {
                        connect: data.appointment_info.map((x) => ({ id: x })),
                    },
                }),
                ...(data.test_center && {
                    test_center: { connect: { id: data.test_center } },
                }),
                ...(data.class && {
                    class: { connect: { id: data.class } },
                }),
            },
            include: {
                students: true,
                appointment_info: true,
                test_center: true,
                class: true,
            },
        });
        return record;
    }
    catch (error) {
        throw new Error(error.message ||
            "Prisma encountered a problem updating record in database!");
    }
}
// Create new test plan
async function createTestPlan(data) {
    try {
        const record = prisma.testPlanner.create({
            data: {
                ...data,
                ...(data.test_center && {
                    test_center: { connect: { id: data.test_center } },
                }),
                ...(data.class && {
                    class: { connect: { id: data.class } },
                }),
            },
            include: {
                students: true,
                appointment_info: true,
                test_center: true,
                class: true,
            },
        });
        return record;
    }
    catch (error) {
        throw new Error(error.message ||
            "Prisma encountered a problem creating record in database!");
    }
}
// Delete test plan
async function deleteTestPlans(ids) {
    try {
        await prisma.testPlanner.deleteMany({
            where: { id: { in: ids } },
        });
        return true;
    }
    catch (error) {
        throw new Error(error.message || "Prisma encountered a problem deleting record!");
    }
}
// Check test plan exist
async function checkTestPlanExist(id) {
    try {
        const record = await prisma.testPlanner.findMany({
            where: {
                OR: [{ id: id }],
            },
        });
        return record.length > 0 ? true : false;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem checking if user exists!");
    }
}
export { getAllTestPlans, getTestPlan, createTestPlan, updateTestPlan, deleteTestPlans, checkTestPlanExist, };
//# sourceMappingURL=testPlanner.js.map