import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError, } from "../../../middleware/appError.js";
import { generateUniqueNumericalID } from "../auxFunctions.js";
import { checkBranchExist } from "./branches.js";
// Return all benefactors
async function getAllBenefactors() {
    const record = await prisma.benefactor.findMany({
        where: { deleted_at: null },
        include: { branch: true, students: true, payment_method: true },
        orderBy: { name: "asc" },
    });
    return record;
}
// Return single benefactor
async function getBenefactor({ id }) {
    if (!id) {
        throw new BadRequestError("ID is required to get record!");
    }
    const benefactorExists = await checkBenefactorExist({ id: id });
    if (!benefactorExists) {
        throw new NotFoundError(`Benefactor not found: ${id}`);
    }
    const record = await prisma.benefactor.findUnique({
        where: { id: id },
        include: { branch: true, students: true, payment_method: true },
    });
    return record;
}
// Create new benefactor
async function createBenefactor(data) {
    // Check if benefactor already exists
    const recordExist = await checkBenefactorExist({ email: data.email });
    if (recordExist) {
        throw new ConflictError(`Benefactor with email: ${data.email} already exists!`);
    }
    if (data.branch_id) {
        const branchExists = await checkBranchExist(data.branch_id);
        if (!branchExists)
            throw new NotFoundError(`Branch id is invalid: ${data.branch_id}`);
    }
    // generate new id
    let benefactorID;
    let benefactorIdExists = true;
    // Generate new id if id already assigned to a user.
    while (benefactorIdExists) {
        benefactorID = generateUniqueNumericalID(10);
        benefactorIdExists = await checkBenefactorExist({ id: benefactorID });
    }
    // Create new benefactor object to be saved in database
    const benefactor = {
        ...data,
        id: benefactorID,
    };
    // Save to database
    const record = await prisma.benefactor.create({
        data: {
            ...benefactor,
            students: {
                connect: data?.students?.map((studentId) => ({
                    id: studentId,
                })),
            },
        },
        include: { branch: true, students: true, payment_method: true },
    });
    return record;
}
// Update benefactor
async function updateBenefactor(id, data) {
    const recordExist = await checkBenefactorExist({ id: id });
    // Throw error if benefactor doesn't exist
    if (!recordExist) {
        throw new NotFoundError(`Benefactor not found! Cannot update Benefactor with id ${id}.`);
    }
    if (data.students && data.students.length) {
        const students = (await prisma.student.findMany({
            where: { id: { in: data.students } },
            select: { id: true },
        })).map((x) => x.id);
        if (students.length < data.students.length) {
            // Extract invalid ids
            const invalidIds = data.students.filter((x) => !students.includes(x));
            if (invalidIds.length) {
                throw new NotFoundError(`Students with ids not found: ${invalidIds}.`);
            }
        }
    }
    if (data.branch_id) {
        const branchExists = await checkBranchExist(data.branch_id);
        if (!branchExists)
            throw new NotFoundError(`Branch id is invalid: ${data.branch_id}`);
    }
    const record = await prisma.benefactor.update({
        where: { id: id },
        data: {
            ...data,
            students: {
                set: data?.students?.map((classId) => ({ id: classId })),
            },
        },
        include: { branch: true, students: true, payment_method: true },
    });
    return record;
}
// Delete benefactor
async function deleteBenefactors(ids) {
    // Check if 'ids' is provided and is an array
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        throw new Error("Please provide and array of IDs.");
    }
    if (ids.length) {
        const benefactor = (await prisma.benefactor.findMany({
            where: { id: { in: ids } },
            select: { id: true },
        })).map((x) => x.id);
        if (benefactor.length < ids.length) {
            // Extract invalid ids
            const invalidIds = ids.filter((x) => !benefactor.includes(x));
            if (invalidIds.length) {
                throw new NotFoundError(`Benefactors with ids not found: ${invalidIds}.`);
            }
        }
    }
    const benefactor = await prisma.benefactor.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date() },
    });
    return benefactor;
}
// Check benefactor exist
async function checkBenefactorExist({ id, email, }) {
    const record = await prisma.benefactor.findFirst({
        where: {
            OR: [{ id: id }, { email: email }],
        },
    });
    return record ? true : false;
}
export { getAllBenefactors, getBenefactor, createBenefactor, updateBenefactor, deleteBenefactors, checkBenefactorExist, };
//# sourceMappingURL=benefactors.js.map