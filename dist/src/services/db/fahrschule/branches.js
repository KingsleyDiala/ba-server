import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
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
    finally {
        await prisma.$disconnect();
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
    finally {
        await prisma.$disconnect();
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
    finally {
        await prisma.$disconnect();
    }
}
// Create new branch
async function createBranch(data) {
    try {
        const record = prisma.branch.create({
            data: { ...data }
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
    finally {
        await prisma.$disconnect();
    }
    ;
}
;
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
        throw new Error('Prisma encountered a problem checking if user exists!');
    }
    finally {
        await prisma.$disconnect();
    }
    ;
}
;
export { getAllBranches, getBranch, createBranch, updateBranch, deleteBranches, checkBranchExist, };
//# sourceMappingURL=branches.js.map