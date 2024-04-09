import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all benefactors
async function getAllBenefactors() {
    try {
        const record = await prisma.benefactor.findMany({
            where: { deleted_at: null },
            include: { branch: true, students: true, payment_method: true },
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
// Return single benefactor
async function getBenefactor({ id }) {
    if (!id) {
        throw new Error("ID is required to get record!");
    }
    try {
        const record = await prisma.benefactor.findUnique({
            where: { id: id },
            include: { branch: true, students: true, payment_method: true },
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
// Update benefactor
async function updateBenefactor({ id, data, }) {
    delete data.id;
    try {
        const record = await prisma.benefactor.update({
            where: { id: id },
            data: {
                ...data,
                students: {
                    // @ts-ignore
                    connect: data?.classes?.map((classId) => ({ id: classId })),
                },
            },
            include: { branch: true, students: true, payment_method: true },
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
;
// Create new benefactor
async function createBenefactor(data) {
    try {
        const benefactor = {
            ...data,
            branch_id: data.branch,
            payment_method_id: data.payment_method,
        };
        const record = prisma.benefactor.create({
            data: {
                ...benefactor,
                students: {
                    // @ts-ignore
                    connect: benefactor?.students?.map((studentId) => ({ id: studentId })),
                },
            },
            include: { branch: true, students: true, payment_method: true },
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
;
// Delete benefactor
async function deleteBenefactors(ids) {
    try {
        for (const id of ids) {
            await prisma.benefactor.delete({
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
;
// Check benefactor exist
async function checkBenefactorExist({ id, email }) {
    if (!id || !email) {
        throw new Error("ID or email is required to check if record exists!");
    }
    try {
        const record = await prisma.benefactor.findFirst({
            where: {
                OR: [
                    { id: id },
                    { email: email },
                ],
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
export { getAllBenefactors, getBenefactor, createBenefactor, updateBenefactor, deleteBenefactors, checkBenefactorExist, };
//# sourceMappingURL=benefactors.js.map