import { checkInvoiceExist, createInvoiceService, deleteInvoicesService, getAllInvoicesService, getInvoicePDFService, updateInvoiceService, } from "../../../src/services/db/fahrschule/invoiceServcie.js";
import asyncHandler from "express-async-handler";
// GET /invoices
export const getAllInvoicesController = asyncHandler(async (_, res, next) => {
    try {
        const invoices = await getAllInvoicesService({});
        res.json(invoices);
    }
    catch (error) {
        next(error);
    }
});
// GET /invoices/:id/pdf
export const getInvoicePdfController = asyncHandler(async (req, res, next) => {
    try {
        const pdfInvoice = await getInvoicePDFService(req.params.id);
        // Set response headers for PDF
        res.set({
            "Content-Type": "application/pdf",
            "Content-Disposition": "attachment; filename=invoice.pdf",
            "Content-Length": pdfInvoice.length.toString(),
        });
        // Send PDF buffer
        res.send(pdfInvoice);
    }
    catch (error) {
        next(error);
    }
});
// GET /invoices/:id
export const getInvoiceController = asyncHandler(async (req, res, next) => {
    try {
        const invoice = await getAllInvoicesService({ id: req.params.id });
        res.json(invoice);
    }
    catch (error) {
        next(error);
    }
});
// POST /invoices
export const createInvoiceController = asyncHandler(async (req, res, next) => {
    try {
        const invoice = await createInvoiceService(req.body);
        res.status(201).json(invoice);
    }
    catch (error) {
        next(error);
    }
});
// PUT /invoices/:id
export const updateInvoiceController = asyncHandler(async (req, res, next) => {
    try {
        const invoice = await updateInvoiceService({
            id: req.params.id,
            data: req.body,
        });
        res.json(invoice);
    }
    catch (error) {
        next(error);
    }
});
// DELETE /invoices
export const deleteInvoicesController = asyncHandler(async (req, res, next) => {
    try {
        const { ids } = req.body;
        await deleteInvoicesService(ids);
        res.json({ success: true });
    }
    catch (error) {
        next(error);
    }
});
// GET /invoices/:id/exists
export const checkInvoiceExistController = asyncHandler(async (req, res, next) => {
    try {
        const exists = await checkInvoiceExist(req.params.id);
        res.json({ exists });
    }
    catch (error) {
        next(error);
    }
});
//# sourceMappingURL=invoice-controller.js.map