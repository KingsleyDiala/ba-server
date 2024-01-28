import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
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
    finally {
        await prisma.$disconnect();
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
    finally {
        await prisma.$disconnect();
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
    finally {
        await prisma.$disconnect();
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
    finally {
        await prisma.$disconnect();
    }
}
// Delete ticket
async function deleteTickets(ids) {
    try {
        for (const id of ids) {
            const record = await prisma.ticket.delete({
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
// Check ticket exist
async function checkTicketExist(id) {
    try {
        const record = await prisma.ticket.findUnique({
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
export { getAllTickets, getTicket, createTicket, updateTicket, deleteTickets, checkTicketExist };
//# sourceMappingURL=tickets.js.map