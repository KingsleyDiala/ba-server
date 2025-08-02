import prisma from "../../../prismaClient.js";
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
}
// Delete order
async function deleteOrders(ids) {
    try {
        await prisma.order.updateMany({
            where: { id: { in: ids } },
            data: { deleted_at: new Date() },
        });
        return true;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem deleting record/s from database");
    }
}
// Check order exist
async function checkOrderExist(id) {
    try {
        const record = await prisma.order.findUnique({
            where: { id: id },
        });
        return record ? true : false;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem checking if user exists!");
    }
}
export { getAllOrders, getOrder, createOrder, updateOrder, deleteOrders, checkOrderExist, };
//# sourceMappingURL=orders.js.map