import { InvoiceStatus, TrainingInvoice } from "@prisma/client";
import {
  checkInvoiceExist,
  deleteInvoicesService,
  getAllInvoicesService,
  getInvoicePDFService,
  updateInvoiceService,
  getInvoiceFilterDependencies,
  regenerateAllInvoicePDFs,
} from "@/services/db/fahrschule/invoiceService.js";
import { createInvoiceService, InvoiceInput } from "@/services/db/fahrschule/paymentService.js";
import { regenerateAllReceiptsPDFs } from "@/services/db/fahrschule/receiptService.js";
import { regenerateAllGutschriftPDFs } from "@/services/db/fahrschule/gutschriftService.js";
import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";

// GET /invoices
export const getAllInvoicesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { page, limit, status, studentId, benefactorId, search } = req.query;

    const result = await getAllInvoicesService({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status: status as InvoiceStatus | undefined,
      studentId: studentId as string | undefined,
      benefactorId: benefactorId as string | undefined,
      search: search as string | undefined,
    });

    res.json({
      success: true,
      message: "Invoices fetched successfully",
      data: result, // { invoices, total, page, limit }
    });
  } catch (error) {
    next(error);
  }
});

// GET /invoices/:id/pdf
export const getInvoicePdfController: RequestHandler = asyncHandler(async (req, res, next) => {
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
  } catch (error) {
    next(error);
  }
});

// GET /invoices/:id
export const getInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const result = await getAllInvoicesService({ id: req.params.id });
    const invoice = result.invoices[0] || null;

    res.json({
      success: true,
      message: invoice ? "Invoice fetched successfully" : "Invoice not found",
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
});

// POST /invoices
export const createInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const invoiceData = req.body as InvoiceInput;
    const auditContext = {
      userId: (req as any).account?.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    };
    const invoice = await createInvoiceService(invoiceData, auditContext);
    res.status(201).json({
      success: true,
      message: "Invoice created successfully",
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
});

// PUT /invoices/:id
export const updateInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const invoice = await updateInvoiceService({
      id: req.params.id,
      data: req.body as TrainingInvoice,
    });
    res.json({
      success: true,
      message: "Invoice updated successfully",
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /invoices
export const deleteInvoicesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { ids } = req.body as { ids: string[] };
    await deleteInvoicesService(ids);
    res.json({
      success: true,
      message: "Invoices deleted successfully",
    });
  } catch (error) {
    next(error);
  }
});

// GET /invoices/:id/exists
export const checkInvoiceExistController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const exists = await checkInvoiceExist(req.params.id);
    res.json({
      success: true,
      data: { exists },
    });
  } catch (error) {
    next(error);
  }
});

// POST /invoices/admin/regenerate-receipts - Regenerate all receipt PDFs with updated template
export const regenerateReceiptsController: RequestHandler = asyncHandler(
  async (_req, res, next) => {
    try {
      const results = await regenerateAllReceiptsPDFs();
      res.json({
        success: true,
        message: `Regenerated ${results.success} of ${results.total} receipts`,
        data: results,
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /invoices/filter-dependencies - Get students and benefactors for invoice filtering
export const getInvoiceFilterDependenciesController: RequestHandler = asyncHandler(
  async (_req, res, next) => {
    try {
      const dependencies = await getInvoiceFilterDependencies();
      res.json({
        success: true,
        data: dependencies,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /invoices/admin/regenerate-invoices - Regenerate all invoice PDFs with updated template
export const regenerateInvoicesController: RequestHandler = asyncHandler(
  async (_req, res, next) => {
    try {
      const results = await regenerateAllInvoicePDFs();
      res.json({
        success: true,
        message: `Regenerated ${results.success} of ${results.total} invoices`,
        data: results,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /invoices/admin/regenerate-credit-notes - Regenerate all credit note (Gutschrift) PDFs with updated template
export const regenerateCreditNotesController: RequestHandler = asyncHandler(
  async (_req, res, next) => {
    try {
      const results = await regenerateAllGutschriftPDFs();
      res.json({
        success: true,
        message: `Regenerated ${results.success} of ${results.total} credit notes`,
        data: results,
      });
    } catch (error) {
      next(error);
    }
  }
);
