import prisma from "../../../prismaClient.js";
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
}
// Delete tuv
async function deleteTuvs(ids) {
    try {
        for (const id of ids) {
            await prisma.tuv.delete({
                where: { id: id },
            });
        }
        return true;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem deleting record/s from database");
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
}
export { getAllTuvs, getTuv, createTuv, updateTuv, deleteTuvs, checkTuvExist };
//# sourceMappingURL=tuvs.js.map