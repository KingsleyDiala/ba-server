import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import { generateUniqueAlphanumericID } from "../auxFunctions.js";
// Return all classes
async function getAllClasses() {
    const record = await prisma.class.findMany({
        where: { deleted_at: null },
        orderBy: { name: "asc" },
        include: {
            training_details: { where: { deleted_at: null } },
        },
    });
    return record;
}
// Return single class
async function getClass(id) {
    await checkClassExist(id);
    const record = await prisma.class.findUnique({
        where: { id: id },
        include: {
            training_details: { where: { deleted_at: null } },
        },
    });
    return record;
}
// Create new class
async function createClass(data) {
    // generate new id
    let classID;
    let classIdExists = true;
    // Generate new id if id already assigned to a user.
    while (classIdExists) {
        classID = generateUniqueAlphanumericID(20);
        classIdExists = !!(await prisma.class.findUnique({
            where: { id: classID },
        }));
    }
    const classData = {
        ...data,
        id: classID,
    };
    const record = prisma.class.create({
        data: { ...classData },
        include: {
            training_details: { where: { deleted_at: null } },
        },
    });
    return record;
}
// Update class
async function updateClass(id, data) {
    await checkClassExist(id);
    const record = await prisma.class.update({
        where: { id: id },
        data: data,
        include: {
            training_details: { where: { deleted_at: null } },
        },
    });
    return record;
}
// Delete class
async function deleteClasses(ids) {
    // Check if 'ids' is provided and is an array
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        throw new BadRequestError("Missing class IDs.");
    }
    await checkClassExist(ids);
    const res = await prisma.class.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date() },
    });
    return res;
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
// Validate Instructor
async function validateClasses(ids) {
    if (!ids)
        throw new BadRequestError("Provide class id.");
    if (Array.isArray(ids)) {
        const records = await prisma.class.findMany({
            where: {
                id: { in: ids },
                deleted_at: null,
            },
            select: { id: true },
        });
        // Check that all ids are valid
        if (records.length < ids.length) {
            // Extract missing ids
            const classId = records.map((x) => x.id);
            const invalidIds = ids.filter((id) => !classId.includes(id));
            if (invalidIds.length > 0) {
                throw new NotFoundError(`Invalid class ids: ${invalidIds.join(", ")}`);
            }
        }
    }
    else {
        const record = await prisma.class.findUnique({
            where: { id: ids },
        });
        if (!record)
            throw new NotFoundError(`Invalid class id: ${record}`);
    }
}
export { getAllClasses, validateClasses, getClass, createClass, updateClass, deleteClasses, checkClassExist, };
//# sourceMappingURL=classes.js.map