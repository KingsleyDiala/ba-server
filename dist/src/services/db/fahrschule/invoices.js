import prisma from "../../../prismaClient.js";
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
}
// Delete invoice
async function deleteInvoices(ids) {
    try {
        for (const id of ids) {
            await prisma.invoice.delete({
                where: { id: id },
            });
        }
        return true;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem deleting record/s from database");
    }
}
// Check invoice exist
async function checkInvoiceExist(id) {
    try {
        const record = await prisma.student.findUnique({
            where: { id: id },
        });
        return record ? true : false;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem checking if user exists!");
    }
}
export { getAllInvoices, getInvoice, createInvoice, updateInvoice, deleteInvoices, checkInvoiceExist, };
//# sourceMappingURL=invoices.js.map