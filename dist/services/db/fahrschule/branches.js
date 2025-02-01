import prisma from "../../../prismaClient.js";
// Return all branches
async function getAllBranches() {
    try {
        const record = await prisma.branch.findMany({
            where: { deleted_at: null },
            orderBy: { name: "asc" },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting records from database!");
    }
}
// Return single branch
async function getBranch({ id }) {
    try {
        const record = await prisma.branch.findUnique({
            where: { id: id, deleted_at: null },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting record from database!");
    }
}
// Update branch
async function updateBranch({ id, data }) {
    delete data.id;
    try {
        const record = await prisma.branch.update({
            where: { id: id },
            data: data,
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while updating record in database!");
    }
}
// Create new branch
async function createBranch(data) {
    try {
        const record = prisma.branch.create({
            data: { ...data },
        });
        return record;
    }
    catch (error) {
        throw new Error(error);
    }
}
// Delete branch
async function deleteBranches(ids) {
    try {
        for (const id of ids) {
            await prisma.branch.delete({
                where: { id: id },
            });
        }
        return true;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem deleting record/s from database");
    }
}
// Check branch exist
async function checkBranchExist({ id }) {
    try {
        const record = await prisma.branch.findUnique({
            where: {
                id: id,
            },
        });
        return record ? true : false;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem checking if user exists!");
    }
}
export { getAllBranches, getBranch, createBranch, updateBranch, deleteBranches, checkBranchExist, };
//# sourceMappingURL=branches.js.map