import { transactionInvoiceFooterTemplate, transactionInvoiceBodyTemplate, } from "../../../../src/templates/invoice/credit-transaction.js";
import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import prisma from "../../../prismaClient.js";
import puppeteer from "puppeteer";
import ejs from "ejs";
import { format } from "date-fns";
import { de } from "date-fns/locale";
// Return all invoices
async function getAllInvoicesService() {
    const record = await prisma.trainingInvoice.findMany({
        where: { deleted_at: null },
    });
    return record;
}
// Return single invoice
async function getInvoicePDFService(id) {
    await validateInvoice(id);
    const invoice = await prisma.trainingInvoice.findUnique({
        where: { id },
        include: { student: true, benefactor: true, credit_transactions: true },
    });
    if (!invoice.student_id && !invoice.benefactor_id)
        throw new BadRequestError("Die Rechnung muss entweder einen Studenten oder einen Kostenträger haben.");
    let data = {
        company: {
            logo: "https://www.ba-bildungsakademie.de/1medien/logos/ba/BABa-tsp-breit.svg",
            name: "BA Bildungsakademie GmbH",
            address: "Mittelhäuser Str. 70",
            cityStateZip: "99089 Erfurt",
            email: "service@ba-bildungsakademie.de",
            phone: "0361 71014601",
        },
        client: {
            name: "Keine Angaben",
            address: "Keine Angaben",
            cityStateZip: "Keine Angaben",
            salutation: "Keine Angaben",
        },
        invoice: {
            number: `BA-${invoice.invoice_number}`,
            date: invoice.issue_date
                ? format(invoice.issue_date, "PPP", { locale: de })
                : "Keine Angabe",
            dueDate: invoice.due_date
                ? format(invoice.due_date, "PPP", { locale: de })
                : "Keine Angabe",
            paymentTerms: "14",
        },
        items: invoice.credit_transactions.map((transaction) => {
            return {
                description: transaction.description || invoice.note,
                quantity: 1,
                unitPrice: Number(invoice.credit_transactions[0].amount),
                total: Number(invoice.credit_transactions[0].amount),
            };
        }),
    };
    if (invoice.student_id) {
        data.client = {
            name: `${invoice.student?.first_name ?? ""} ${invoice.student.middle_name ?? ""} ${invoice.student?.last_name ?? ""}`.trim(),
            address: `${invoice.student?.address ?? ""}`,
            cityStateZip: `${invoice.student?.postcode ?? ""} ${invoice.student?.city ?? ""}`.trim(),
            salutation: invoice.student?.gender === "Männlich" ? "Herrn" : "Frau",
        };
    }
    else {
        data.client = {
            name: invoice.benefactor.name ?? "",
            address: `${invoice.benefactor.address ?? ""},`,
            cityStateZip: `${invoice.benefactor.postcode ?? ""} ${invoice.benefactor.city ?? ""}`.trim(),
        };
    }
    const renderBody = ejs.render(transactionInvoiceBodyTemplate, data);
    const renderedFooter = ejs.render(transactionInvoiceFooterTemplate, data);
    // Launch Puppeteer to generate PDF
    const browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    await page.setContent(renderBody, { waitUntil: "networkidle0" });
    const pdfUint8Array = await page.pdf({
        footerTemplate: renderedFooter,
        format: "A4",
        displayHeaderFooter: true,
        path: "output.pdf",
        printBackground: true,
        margin: { top: "20px", right: "20px", bottom: "20px", left: "20px" },
    });
    const pdfBuffer = Buffer.from(pdfUint8Array);
    await browser.close();
    return pdfBuffer;
}
// Update invoice
async function updateInvoiceService({ id, data, }) {
    const record = await prisma.trainingInvoice.update({
        where: { id: id },
        data: data,
    });
    return record;
}
// Create new invoice
async function createInvoiceService(data) {
    const record = prisma.trainingInvoice.create({
        data: data,
    });
    return record;
}
// Delete invoice
async function deleteInvoicesService(ids) {
    await prisma.trainingInvoice.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date() },
    });
    return true;
}
// Check invoice exist
async function checkInvoiceExist(id) {
    const record = await prisma.student.findUnique({
        where: { id: id },
    });
    return record ? true : false;
}
async function validateInvoice(ids) {
    if (!ids)
        throw new BadRequestError("Provide an invoice id.");
    if (Array.isArray(ids)) {
        const records = await prisma.trainingInvoice.findMany({
            where: {
                id: { in: ids },
                deleted_at: null,
            },
            select: { id: true },
        });
        // Check that all ids are valid
        if (records.length < ids.length) {
            // Extract missing ids
            const invoice = records.map((x) => x.id);
            const invalidIds = ids.filter((id) => !invoice.includes(id));
            if (invalidIds.length > 0) {
                throw new NotFoundError(`Invalid invoices ids: ${invalidIds.join(", ")}`);
            }
        }
    }
    else {
        const record = await prisma.trainingInvoice.findUnique({
            where: { id: ids },
        });
        if (!record)
            throw new NotFoundError(`Invalid invoice id: ${ids}`);
    }
}
export { getAllInvoicesService, getInvoicePDFService, createInvoiceService, updateInvoiceService, deleteInvoicesService, checkInvoiceExist, validateInvoice, };
//# sourceMappingURL=invoiceServcie.js.map