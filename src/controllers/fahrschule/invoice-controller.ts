import { TrainingInvoice } from "@prisma/client";
import {
  checkInvoiceExist,
  createInvoiceService,
  deleteInvoicesService,
  getAllInvoicesService,
  getInvoicePDFService,
  updateInvoiceService,
} from "../../../src/services/db/fahrschule/invoiceServcie.js";
import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";

// GET /invoices
export const getAllInvoicesController: RequestHandler = asyncHandler(
  async (_, res, next) => {
    try {
      const invoices = await getAllInvoicesService({});
      res.json(invoices);
    } catch (error) {
      next(error);
    }
  }
);

// GET /invoices/:id/pdf
export const getInvoicePdfController: RequestHandler = asyncHandler(
  async (req, res, next) => {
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
  }
);

// GET /invoices/:id
export const getInvoiceController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const invoice = await getAllInvoicesService({ id: req.params.id });
      res.json(invoice);
    } catch (error) {
      next(error);
    }
  }
);

// POST /invoices
export const createInvoiceController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const invoice = await createInvoiceService(req.body as TrainingInvoice);
      res.status(201).json(invoice);
    } catch (error) {
      next(error);
    }
  }
);

// PUT /invoices/:id
export const updateInvoiceController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const invoice = await updateInvoiceService({
        id: req.params.id,
        data: req.body as TrainingInvoice,
      });
      res.json(invoice);
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /invoices
export const deleteInvoicesController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { ids } = req.body as { ids: string[] };
      await deleteInvoicesService(ids);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  }
);

// GET /invoices/:id/exists
export const checkInvoiceExistController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const exists = await checkInvoiceExist(req.params.id);
      res.json({ exists });
    } catch (error) {
      next(error);
    }
  }
);
