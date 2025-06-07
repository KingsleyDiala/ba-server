import prisma from "../../../prismaClient.js";
// Return all Tickets
async function getAllTickets() {
    try {
        const record = await prisma.ticket.findMany({
            where: { deleted_at: null },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting records from database!");
    }
}
// Return single ticket
async function getTicket(id) {
    try {
        const record = await prisma.ticket.findMany({
            where: { OR: [{ id: id }], deleted_at: null },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting record from database!");
    }
}
// Update ticket
async function updateTicket(data) {
    const { id } = data;
    try {
        const record = await prisma.ticket.update({
            where: { id: id },
            data: data,
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while updating record in database!");
    }
}
// Create new ticket
async function createTicket(data) {
    try {
        const record = prisma.ticket.create({
            data: data,
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem creating new record on database!");
    }
}
// Delete ticket
async function deleteTickets(ids) {
    try {
        await prisma.ticket.updateMany({
            where: { id: { in: ids } },
            data: { deleted_at: new Date() },
        });
        return true;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem deleting record/s from database");
    }
}
// Check ticket exist
async function checkTicketExist(id) {
    try {
        const record = await prisma.ticket.findUnique({
            where: { id: id },
        });
        return record ? true : false;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem checking if user exists!");
    }
}
export { getAllTickets, getTicket, createTicket, updateTicket, deleteTickets, checkTicketExist, };
//# sourceMappingURL=tickets.js.map