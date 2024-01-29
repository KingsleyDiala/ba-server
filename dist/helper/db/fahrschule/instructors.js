import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all instructors
async function getAllInstructors() {
    try {
        const record = await prisma.instructor.findMany({
            where: { deleted_at: null },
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
// Return single instructor
async function getInstructor({ id, email }) {
    try {
        const record = await prisma.instructor.findMany({
            where: { OR: [{ id: id }, { email: email }], deleted_at: null },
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
// Update instructor
async function updateInstructor({ id, data }) {
    try {
        const record = await prisma.instructor.update({
            where: { id: id },
            data: data,
        });
        return record;
    }
    catch (error) {
        throw new Error(error.message || "Prisma encountered a problem while updating record in database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Create new instructor
async function createInstructor(data) {
    try {
        const record = prisma.instructor.create({
            data: { ...data },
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
// Delete instructor
async function deleteInstructors(ids) {
    try {
        for (const id of ids) {
            await prisma.instructor.delete({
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
;
// Check instructor exist
async function checkInstructorExist({ id, email, }) {
    try {
        const record = await prisma.instructor.findMany({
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