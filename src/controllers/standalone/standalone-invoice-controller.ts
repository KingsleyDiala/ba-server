import { RequestHandler } from "express";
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
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { StandaloneInvoiceStatus } from "@prisma/client";

/**
 * Get all invoices for a business
 */
export const getInvoicesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { business_id, search, status, customer_id, from_date, to_date, limit, offset } =
      req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const result = await getAllInvoicesService(
      {
        business_id: business_id as string,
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
    const { business_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const invoice = await getInvoiceService(id, business_id as string, language);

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
    const { business_id, ...updateData } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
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
 */
export const sendInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const { business_id } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const invoice = await sendInvoiceService(id, business_id, language);

    res.status(200).json({
      success: true,
      data: invoice,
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
    const { business_id, payment_method, payment_reference, amount } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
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
    const { business_id, reason } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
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
    const { ids, business_id } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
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
    const { business_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const stats = await getInvoiceStatsService(business_id as string, language);

    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
});
