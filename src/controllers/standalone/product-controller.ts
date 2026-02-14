import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllProductsService,
  getProductService,
  createProductService,
  updateProductService,
  deleteProductsService,
  getAllCategoriesService,
  getCategoryService,
  createCategoryService,
  updateCategoryService,
  deleteCategoryService,
} from "@/services/db/standalone/productService.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { ProductStatus } from "@prisma/client";

// ============================================================
// Product Controllers
// ============================================================

/**
 * Get all products for a business
 */
export const getProductsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { business_id, search, status, category_id, limit, offset, page } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const parsedLimit = limit ? parseInt(limit as string, 10) : 50;
    const parsedPage = page ? parseInt(page as string, 10) : 1;
    const parsedOffset = offset ? parseInt(offset as string, 10) : (parsedPage - 1) * parsedLimit;

    const result = await getAllProductsService(
      {
        business_id: business_id as string,
        search: search as string | undefined,
        status: status as ProductStatus | undefined,
        category_id: category_id as string | undefined,
        limit: parsedLimit,
        offset: parsedOffset,
      },
      language
    );

    res.status(200).json({
      success: true,
      data: {
        products: result.data,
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
 * Get a single product by ID
 */
export const getProductController: RequestHandler = asyncHandler(async (req, res, next) => {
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

    const product = await getProductService(id, business_id as string, language);

    res.status(200).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Create a new product
 */
export const createProductController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);

    const product = await createProductService(req.body, language);

    res.status(201).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Update a product
 */
export const updateProductController: RequestHandler = asyncHandler(async (req, res, next) => {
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

    const product = await updateProductService(id, business_id, updateData, language);

    res.status(200).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Soft delete multiple products
 */
export const deleteProductsController: RequestHandler = asyncHandler(async (req, res, next) => {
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

    const result = await deleteProductsService(ids, business_id, language);

    res.status(200).json({
      success: true,
      data: { count: result.count },
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================
// Category Controllers
// ============================================================

/**
 * Get all categories for a business
 */
export const getCategoriesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { business_id, parent_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const categories = await getAllCategoriesService(
      {
        business_id: business_id as string,
        parent_id: parent_id as string | undefined,
      },
      language
    );

    res.status(200).json({
      success: true,
      data: {
        categories,
        total: categories.length,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get a single category by ID
 */
export const getCategoryController: RequestHandler = asyncHandler(async (req, res, next) => {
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

    const category = await getCategoryService(id, business_id as string, language);

    res.status(200).json({
      success: true,
      data: category,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Create a new category
 */
export const createCategoryController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);

    const category = await createCategoryService(req.body, language);

    res.status(201).json({
      success: true,
      data: category,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Update a category
 */
export const updateCategoryController: RequestHandler = asyncHandler(async (req, res, next) => {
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

    const category = await updateCategoryService(id, business_id, updateData, language);

    res.status(200).json({
      success: true,
      data: category,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Soft delete a category
 */
export const deleteCategoryController: RequestHandler = asyncHandler(async (req, res, next) => {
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

    await deleteCategoryService(id, business_id as string, language);

    res.status(200).json({
      success: true,
    });
  } catch (error) {
    next(error);
  }
});
