import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all payment methods
async function getAllPaymentMethods() {
    try {
        // get all payment methods where is_active is true
        const record = await prisma.studentPaymentMethod.findMany({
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
// Return single payment method
async function getPaymentMethod({ id }) {
    try {
        const record = await prisma.studentPaymentMethod.findUnique({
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
// Update payment method
async function updatePaymentMethod({ id, data }) {
    delete data.id;
    try {
        const record = await prisma.studentPaymentMethod.update({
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
// Create new payment method
async function createPaymentMethod(data) {
    try {
        const record = prisma.studentPaymentMethod.create({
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
// Delete payment method
async function deletePaymentMethods(ids) {
    try {
        for (const id of ids) {
            const record = await prisma.studentPaymentMethod.delete({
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
// Check payment method exist
async function checkPaymentMethodExist({ id, email, }) {
    try {
        const record = await prisma.studentPaymentMethod.findUnique({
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
export { getAllPaymentMethods, getPaymentMethod, createPaymentMethod, updatePaymentMethod, deletePaymentMethods, checkPaymentMethodExist, };
//# sourceMappingURL=paymentMethods.js.map