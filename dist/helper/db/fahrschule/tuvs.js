import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all tuvs
async function getAllTuvs() {
    try {
        const record = await prisma.tuv.findMany({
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
// Return single tuv
async function getTuv({ id }) {
    try {
        const record = await prisma.tuv.findUnique({
            where: { id: id, deleted_at: null },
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
// Update tuv
async function updateTuv({ id, data }) {
    delete data.id;
    try {
        const record = await prisma.tuv.update({
            where: { id: id },
            data: data,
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
// Create new tuv
async function createTuv(data) {
    try {
        const record = prisma.tuv.create({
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
// Delete tuv
async function deleteTuvs(ids) {
    try {
        for (const id of ids) {
            const record = await prisma.tuv.delete({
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
// Check tuv exist
async function checkTuvExist({ id, }) {
    try {
        const record = await prisma.tuv.findUnique({
            where: {
                id: id,
            },
        });
        return record ? true : false;
    }
    catch (error) {
        console.log(error);
        throw new Error("Prisma encountered a problem checking if tuv exists!");
    }
    finally {
        await prisma.$disconnect();
    }
}
export { getAllTuvs, getTuv, createTuv, updateTuv, deleteTuvs, checkTuvExist, };
//# sourceMappingURL=tuvs.js.map