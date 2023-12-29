import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all students
async function getAllStudents() {
    try {
        const record = await prisma.student.findMany();
        return record;
    }
    catch (error) {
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
            where: { OR: [{ id: id }, { email: email }] },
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
async function updateStudent({ id, data }) {
    try {
        const record = await prisma.student.update({
            where: { id: id },
            data: data,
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
    console.log(data);
    try {
        const record = prisma.student.create({
            data: { ...data, class: [JSON.parse(JSON.stringify(data.class))] }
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
            const record = await prisma.student.delete({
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
    ;
}
;
// Check student exist
async function checkStudentExist({ id, email }) {
    try {
        const record = await prisma.student.findMany({
            where: {
                OR: [{ id: id }, { email: email }]
            }
        });
        return record.length > 0 ? true : false;
    }
    catch (error) {
        throw new Error('Prisma encountered a problem checking if user exists!');
    }
    finally {
        await prisma.$disconnect();
    }
    ;
}
;
export { getAllStudents, getStudent, createStudent, updateStudent, deleteStudents, checkStudentExist, };
//# sourceMappingURL=students.js.map