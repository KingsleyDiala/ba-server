import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all courses
async function getAllCourses() {
    try {
        const record = await prisma.trainingCourse.findMany({
            where: { deleted_at: null },
            include: { classes: true, students: true },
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
// Return single course
async function getCourse({ id }) {
    if (!id) {
        throw new Error("ID is required to get record!");
    }
    try {
        const record = await prisma.trainingCourse.findUnique({
            where: { id: id },
            include: { classes: true, students: true },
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
;
// Update course
async function updateCourse({ id, data }) {
    delete data.id;
    try {
        const record = await prisma.trainingCourse.update({
            where: { id: id },
            data: data,
            include: { classes: true, students: true },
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
// Create new course
async function createCourse(data) {
    try {
        const record = prisma.trainingCourse.create({
            data: { ...data },
            include: { classes: true, students: true },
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
// Delete course
async function deleteCourses(ids) {
    try {
        for (const id of ids) {
            await prisma.trainingCourse.delete({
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
// Check course exist
async function checkCourseExist({ id }) {
    if (!id) {
        throw new Error("ID is required to check if record exists!");
    }
    ;
    try {
        const record = await prisma.trainingCourse.findUnique({
            where: {
                id: id,
                deleted_at: null,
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
export { getAllCourses, getCourse, createCourse, updateCourse, deleteCourses, checkCourseExist, };
//# sourceMappingURL=courses.js.map