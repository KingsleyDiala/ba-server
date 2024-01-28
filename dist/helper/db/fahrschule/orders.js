import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all orders
async function getAllOrders() {
    try {
        const record = await prisma.order.findMany({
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
// Return single order
async function getOrder(id) {
    try {
        const record = await prisma.order.findUnique({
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
// Update order
async function updateOrder({ id, data }) {
    try {
        const record = await prisma.order.update({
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
// Create new order
async function createOrder(data) {
    try {
        const record = prisma.order.create({
            data: data,
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem creating new record on database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Delete order
async function deleteOrders(ids) {
    try {
        for (const id of ids) {
            const record = await prisma.order.delete({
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
// Check order exist
async function checkOrderExist(id) {
    try {
        const record = await prisma.order.findUnique({
            where: { id: id }
        });
        return record ? true : false;
    }
    catch (error) {
        throw new Error('Prisma encountered a problem checking if user exists!');
    }
    finally {
        await prisma.$disconnect();
    }
}
;
export { getAllOrders, getOrder, createOrder, updateOrder, deleteOrders, checkOrderExist, };
//# sourceMappingURL=orders.js.map