import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getBusinessId } from "@/middleware/resolve-business-middleware.js";
import {
  getAllCustomersService,
  getCustomerService,
  createCustomerService,
  updateCustomerService,
  deleteCustomersService,
  importCustomerFromFSManagerService,
  getAvailableImportSourcesService,
  linkCustomerToContactService,
  unlinkCustomerFromContactService,
  getCustomerContactService,
  CreateCustomerInput,
  UpdateCustomerInput,
  CustomerListParams,
} from "@/services/db/standalone/customerService.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { CustomerStatus, CustomerType, CustomerImportSource } from "@prisma/client";

/**
 * Get all customers for a business
 */
export const getCustomersController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const businessId = getBusinessId(req);
    const { search, status, customer_type, limit, page } = req.query;

    const parsedLimit = limit ? parseInt(limit as string, 10) : 10;
    const parsedPage = page ? parseInt(page as string, 10) : 1;
    const offset = (parsedPage - 1) * parsedLimit;

    // Parse status - supports comma-separated values for multi-select filtering
    let parsedStatus: CustomerStatus | CustomerStatus[] | undefined;
    if (status) {
      const statusStr = status as string;
      if (statusStr.includes(",")) {
        parsedStatus = statusStr.split(",").map(s => s.trim()) as CustomerStatus[];
      } else {
        parsedStatus = statusStr as CustomerStatus;
      }
    }

    // Parse customer_type - supports comma-separated values for multi-select filtering
    let parsedCustomerType: CustomerType | CustomerType[] | undefined;
    if (customer_type) {
      const typeStr = customer_type as string;
      if (typeStr.includes(",")) {
        parsedCustomerType = typeStr.split(",").map(t => t.trim()) as CustomerType[];
      } else {
        parsedCustomerType = typeStr as CustomerType;
      }
    }

    const params: CustomerListParams = {
      business_id: businessId,
      search: search as string | undefined,
      status: parsedStatus,
      customer_type: parsedCustomerType,
      limit: parsedLimit,
      offset: offset,
    };

    const result = await getAllCustomersService(params, language);

    res.status(200).json({
      success: true,
      data: {
        customers: result.data,
        total: result.total,
        page: parsedPage,
        limit: parsedLimit,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get a single customer by ID
 */
export const getCustomerController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;

    const customer = await getCustomerService(id, language);

    res.status(200).json({
      success: true,
      data: customer,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Create a new customer
 */
export const createCustomerController: RequestHandler<{}, {}, CreateCustomerInput> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const businessId = getBusinessId(req);

      const customer = await createCustomerService(
        { ...req.body, business_id: businessId },
        language
      );

      res.status(201).json({
        success: true,
        message: rm.general.dataSaved(),
        data: customer,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Update a customer
 */
export const updateCustomerController: RequestHandler<{ id: string }, {}, UpdateCustomerInput> =
  asyncHandler(async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { id } = req.params;

      const customer = await updateCustomerService(id, req.body, language);

      res.status(200).json({
        success: true,
        message: rm.general.dataSaved(),
        data: customer,
      });
    } catch (error) {
      next(error);
    }
  });

/**
 * Delete customers (soft delete)
 */
export const deleteCustomersController: RequestHandler<{}, {}, { ids: string[] }> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { ids } = req.body;

      const result = await deleteCustomersService(ids, language);

      res.status(200).json({
        success: true,
        message: rm.general.recordsDeleted(),
        deleted: result.count,
        records: ids,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Import customer from FS Manager
 */
export const importCustomerController: RequestHandler<
  {},
  {},
  { source: CustomerImportSource; source_entity_id: string }
> = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const businessId = getBusinessId(req);

    const customer = await importCustomerFromFSManagerService(
      { ...req.body, business_id: businessId },
      language
    );

    res.status(201).json({
      success: true,
      message: rm.general.dataSaved(),
      data: customer,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get available import sources (students/benefactors not yet imported)
 */
export const getAvailableImportSourcesController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const businessId = getBusinessId(req);
      const { source, search } = req.query;

      if (!source) {
        res.status(400).json({
          success: false,
          message: "source is required",
        });
        return;
      }

      const sources = await getAvailableImportSourcesService(
        businessId,
        source as CustomerImportSource,
        search as string | undefined
      );

      res.status(200).json({
        success: true,
        data: sources,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get the contact linked to a customer
 */
export const getCustomerContactController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;

    const contact = await getCustomerContactService(id, language);

    res.status(200).json({
      success: true,
      data: contact,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Link a customer to a contact
 */
export const linkCustomerContactController: RequestHandler<
  { id: string },
  {},
  { contact_id: string }
> = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { id } = req.params;
    const { contact_id } = req.body;

    const customer = await linkCustomerToContactService(id, contact_id, language);

    res.status(200).json({
      success: true,
      message: rm.general.dataSaved(),
      data: customer,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Unlink a customer from its contact
 */
export const unlinkCustomerContactController: RequestHandler<{ id: string }> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { id } = req.params;

      const customer = await unlinkCustomerFromContactService(id, language);

      res.status(200).json({
        success: true,
        message: rm.general.dataSaved(),
        data: customer,
      });
    } catch (error) {
      next(error);
    }
  }
);
