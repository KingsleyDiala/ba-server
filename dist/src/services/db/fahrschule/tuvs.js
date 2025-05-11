import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import { generateUniqueAlphanumericID } from "../auxFunctions.js";
// Return all tuvs
async function getAllTuvs() {
    const record = await prisma.tuv.findMany({
        where: { deleted_at: null },
    });
    return record;
}
// Return single tuv
async function getTuv(id) {
    if (!id) {
        throw new BadRequestError("No id provided!");
    }
    await checkTuvExist(id);
    const record = await prisma.tuv.findUnique({
        where: { id: id, deleted_at: null },
    });
    return record;
}
// Create new tuv
async function createTuv(data) {
    // generate new id
    let tuvID;
    let tuvIdExists = true;
    // Generate new id if id already assigned to a user.
    while (tuvIdExists) {
        tuvID = generateUniqueAlphanumericID(20);
        tuvIdExists = !!(await prisma.tuv.findUnique({ where: { id: tuvID } }));
    }
    const updatedData = {
        ...data,
        id: tuvID,
    };
    const record = prisma.tuv.create({
        data: updatedData,
    });
    return record;
}
// Update tuv
async function updateTuv(id, data) {
    if (!id)
        throw new BadRequestError("No id to related record provided.");
    await checkTuvExist(id);
    const record = await prisma.tuv.update({
        where: { id: id },
        data: data,
    });
    return record;
}
// Delete tuv
async function deleteTuvs(ids) {
    // Check if 'ids' is provided and is an array
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        throw new BadRequestError("Missing tuv IDs.");
    }
    await checkTuvExist(ids);
    const res = await prisma.tuv.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date() },
    });
    return res;
}
// Check tuv exist
async function checkTuvExist(id) {
    if (typeof id === "string") {
        const record = await prisma.tuv.findUnique({
            where: {
                id: id,
            },
        });
        if (!record) {
            throw new NotFoundError(`Record not found! ${id}.`);
        }
        else {
            return true;
        }
    }
    else {
        const record = (await prisma.tuv.findMany({ where: { id: { in: id } } })).map((x) => x.id);
        if (record.length < id.length) {
            // Extract missing ids
            const invalidIds = id.filter((x) => !record.includes(x));
            if (invalidIds.length) {
                throw new NotFoundError(`Records not found! ${invalidIds.join(", ")}.`);
            }
        }
        else
            return true;
    }
}
export { getAllTuvs, getTuv, createTuv, updateTuv, deleteTuvs, checkTuvExist };
//# sourceMappingURL=tuvs.js.map