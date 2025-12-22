import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getInvoiceLineItemsService,
  getInvoiceLineItemService,
  createInvoiceLineItemService,
  updateInvoiceLineItemService,
  deleteInvoiceLineItemService,
} from "@/services/db/fahrschule/invoiceLineItemService.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateSuccess } from "@/utils/translate.js";

/**
 * @desc    Get all line items for an invoice
 * @route   GET /api/v1/fahrschule/invoices/:invoiceId/line-items
 * @access  Private
 */
export const getInvoiceLineItemsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { invoiceId } = req.params;
      const lineItems = await getInvoiceLineItemsService(invoiceId);

      res.json({
        success: true,
        data: lineItems,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Get single line item
 * @route   GET /api/v1/fahrschule/invoice-line-items/:id
 * @access  Private
 */
export const getInvoiceLineItemController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const lineItem = await getInvoiceLineItemService(id);

    res.json({
      success: true,
      data: lineItem,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Create a new line item for an invoice
 * @route   POST /api/v1/fahrschule/invoices/:invoiceId/line-items
 * @access  Private (Admin)
 */
export const createInvoiceLineItemController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { invoiceId } = req.params;

      const lineItem = await createInvoiceLineItemService({
        invoice_id: invoiceId,
        ...req.body,
      });

      res.status(201).json({
        success: true,
        message: translateSuccess("invoice.line_item_added", language),
        data: lineItem,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Update a line item
 * @route   PUT /api/v1/fahrschule/invoice-line-items/:id
 * @access  Private (Admin)
 */
export const updateInvoiceLineItemController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id } = req.params;

      const lineItem = await updateInvoiceLineItemService(id, req.body);

      res.json({
        success: true,
        message: translateSuccess("invoice.line_item_updated", language),
        data: lineItem,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Delete a line item
 * @route   DELETE /api/v1/fahrschule/invoice-line-items/:id
 * @access  Private (Admin)
 */
export const deleteInvoiceLineItemController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id } = req.params;

      await deleteInvoiceLineItemService(id);

      res.json({
        success: true,
        message: translateSuccess("invoice.line_item_deleted", language),
      });
    } catch (error) {
      next(error);
    }
  }
);
