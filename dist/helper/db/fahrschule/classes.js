import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all classes
async function getAllClasses() {
    try {
        const record = await prisma.class.findMany({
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
// Return single class
async function getClass({ id }) {
    try {
        const record = await prisma.class.findUnique({
            where: { id: id },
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
// Update class
async function updateClass({ id, data }) {
    delete data.id;
    try {
        const record = await prisma.class.update({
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
// Create new class
async function createClass(data) {
    try {
        const record = prisma.class.create({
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
// Delete class
async function deleteClasses(ids) {
    try {
        for (const id of ids) {
            const record = await prisma.class.delete({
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
// Check class exist
async function checkClassExist({ id, }) {
    try {
        const record = await prisma.class.findUnique({
            where: {
                id: id,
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
export { getAllClasses, getClass, createClass, updateClass, deleteClasses, checkClassExist, };
//# sourceMappingURL=classes.js.map