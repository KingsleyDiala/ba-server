import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all invoices
async function getAllInvoices() {
    try {
        const record = await prisma.invoice.findMany({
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
// Return single invoice
async function getInvoice(id) {
    try {
        const record = await prisma.invoice.findUnique({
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
// Update invoice
async function updateInvoice({ id, data }) {
    try {
        const record = await prisma.invoice.update({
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
// Create new invoice
async function createInvoice(data) {
    try {
        const record = prisma.invoice.create({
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
// Delete invoice
async function deleteInvoices(ids) {
    try {
        for (const id of ids) {
            const record = await prisma.invoice.delete({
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
// Check invoice exist
async function checkInvoiceExist(id) {
    try {
        const record = await prisma.student.findUnique({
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
export { getAllInvoices, getInvoice, createInvoice, updateInvoice, deleteInvoices, checkInvoiceExist };
//# sourceMappingURL=invoices.js.map