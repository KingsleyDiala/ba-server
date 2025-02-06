import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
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
}
// Delete class
async function deleteClasses(ids) {
    try {
        for (const id of ids) {
            await prisma.class.delete({
                where: { id: id },
            });
        }
        return true;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem deleting record/s from database");
    }
}
// Check class exist
async function checkClassExist(id) {
    if (typeof id === "string") {
        const record = await prisma.class.findUnique({
            where: {
                id: id,
            },
        });
        if (!record)
            throw new NotFoundError(`Class not found: ${id}`);
        return true;
    }
    else {
        if (!id.length)
            throw new BadRequestError("No class id provided");
        const classes = (await prisma.class.findMany({
            where: { id: { in: id } },
            select: { id: true },
        })).map((x) => x.id);
        if (classes.length < id.length) {
            // Extract missing ids
            const invalidIds = id.filter((id) => !classes.includes(id));
            if (invalidIds.length) {
                throw new NotFoundError(`Invalid class ids: ${invalidIds}.`);
            }
        }
        return true;
    }
}
export { getAllClasses, getClass, createClass, updateClass, deleteClasses, checkClassExist, };
//# sourceMappingURL=classes.js.map