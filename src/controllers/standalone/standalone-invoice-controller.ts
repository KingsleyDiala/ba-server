import { RequestHandler, Request, Response } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllInvoicesService,
  getInvoiceService,
  createInvoiceService,
  updateInvoiceService,
  sendInvoiceService,
  markInvoicePaidService,
  voidInvoiceService,
  deleteInvoicesService,
  getInvoiceStatsService,
} from "@/services/db/standalone/standaloneInvoiceService.js";
import { getStandaloneInvoicePDFService } from "@/services/db/standalone/standaloneInvoicePDFService.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "@/utils/response-translation-helper.js";
import { StandaloneInvoiceStatus } from "@prisma/client";

// ============================================================
// Helper Functions
// ============================================================

/**
 * Validate and extract business_id from query parameters
 * Throws BadRequestError if business_id is missing
 */
function validateBusinessIdFromQuery(req: Request, res: Response, language: string): string | null {
  const { business_id } = req.query;
  const { tError } = createTranslationHelpers(language);

  if (!business_id) {
    res.status(400).json({
      success: false,
      message: tError("validation.field_required", { field: "business_id" }),
    });
    return null;
  }

  return business_id as string;
}

/**
 * Validate and extract business_id from request body
 * Throws BadRequestError if business_id is missing
 */
function validateBusinessIdFromBody(req: Request, res: Response, language: string): string | null {
  const { business_id } = req.body;
  const { tError } = createTranslationHelpers(language);

  if (!business_id) {
    res.status(400).json({
      success: false,
      message: tError("validation.field_required", { field: "business_id" }),
    });
    return null;
  }

  return business_id as string;
}

/**
 * Get all invoices for a business
 */
export const getInvoicesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { search, status, customer_id, from_date, to_date, limit, offset } = req.query;

    const business_id = validateBusinessIdFromQuery(req, res, language);
    if (!business_id) {
      return;
    }

    const result = await getAllInvoicesService(
      {
        business_id,
        search: search as string | undefined,
        status: status as StandaloneInvoiceStatus | undefined,
        customer_id: customer_id as string | undefined,
        from_date: from_date as string | undefined,
        to_date: to_date as string | undefined,
        limit: limit ? parseInt(limit as string, 10) : undefined,
        offset: offset ? parseInt(offset as string, 10) : undefined,
      },
      language
    );

    res.status(200).json({
      success: true,
      data: result.data,
      total: result.total,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get a single invoice by ID
 */
export const getInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;

    const business_id = validateBusinessIdFromQuery(req, res, language);
    if (!business_id) {
      return;
    }

    const invoice = await getInvoiceService(id, business_id, language);

    res.status(200).json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Create a new invoice
 */
export const createInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);

    const invoice = await createInvoiceService(req.body, language);

    res.status(201).json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Update an invoice
 */
export const updateInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const { business_id: _bodyBusinessId, ...updateData } = req.body;

    const business_id = validateBusinessIdFromBody(req, res, language);
    if (!business_id) {
      return;
    }

    const invoice = await updateInvoiceService(id, business_id, updateData, language);

    res.status(200).json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Send an invoice
 * Supports optional custom email address
 */
export const sendInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { tSuccess } = createTranslationHelpers(language);
    const { id } = req.params;
    const { email } = req.body;

    const business_id = validateBusinessIdFromBody(req, res, language);
    if (!business_id) {
      return;
    }

    const invoice = await sendInvoiceService(id, business_id, language, email);

    res.status(200).json({
      success: true,
      data: invoice,
      message: tSuccess("invoice.sent"),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Mark invoice as paid
 */
export const markInvoicePaidController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const { payment_method, payment_reference, amount } = req.body;

    const business_id = validateBusinessIdFromBody(req, res, language);
    if (!business_id) {
      return;
    }

    const invoice = await markInvoicePaidService(
      id,
      business_id,
      { payment_method, payment_reference, amount },
      language
    );

    res.status(200).json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Void an invoice
 */
export const voidInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const { reason } = req.body;

    const business_id = validateBusinessIdFromBody(req, res, language);
    if (!business_id) {
      return;
    }

    const invoice = await voidInvoiceService(id, business_id, reason, language);

    res.status(200).json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Soft delete multiple invoices
 */
export const deleteInvoicesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { ids } = req.body;

    const business_id = validateBusinessIdFromBody(req, res, language);
    if (!business_id) {
      return;
    }

    const result = await deleteInvoicesService(ids, business_id, language);

    res.status(200).json({
      success: true,
      data: { count: result.count },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get invoice statistics
 */
export const getInvoiceStatsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);

    const business_id = validateBusinessIdFromQuery(req, res, language);
    if (!business_id) {
      return;
    }

    const stats = await getInvoiceStatsService(business_id, language);

    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get invoice PDF
 */
export const getInvoicePdfController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;

    const business_id = validateBusinessIdFromQuery(req, res, language);
    if (!business_id) {
      return;
    }

    // Verify invoice exists and belongs to the business using the service layer
    // This throws NotFoundError if invoice doesn't exist
    const invoice = await getInvoiceService(id, business_id, language);

    // Generate PDF
    const pdfBuffer = await getStandaloneInvoicePDFService(id);

    // Build filename
    const invoiceNumber =
      invoice.invoice_number_formatted ||
      `${invoice.invoice_prefix}-${invoice.invoice_year}-${String(invoice.invoice_sequence).padStart(5, "0")}`;
    const fileName = `Rechnung-${invoiceNumber}.pdf`;

    // Set response headers
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("Content-Length", pdfBuffer.length);

    // Send the PDF
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
});
