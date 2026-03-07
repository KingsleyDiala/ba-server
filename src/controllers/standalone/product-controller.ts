import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getBusinessId } from "@/middleware/resolve-business-middleware.js";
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
import { ProductStatus, ProductType } from "@prisma/client";

// ============================================================
// Product Controllers
// ============================================================

/**
 * Get all products for a business
 */
export const getProductsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const businessId = getBusinessId(req);
    const { search, status, product_type, category_id, limit, offset, page } = req.query;

    const parsedLimit = limit ? parseInt(limit as string, 10) : 50;
    const parsedPage = page ? parseInt(page as string, 10) : 1;
    const parsedOffset = offset ? parseInt(offset as string, 10) : (parsedPage - 1) * parsedLimit;

    const result = await getAllProductsService(
      {
        business_id: businessId,
        search: search as string | undefined,
        status: status as ProductStatus | undefined,
        product_type: product_type as ProductType | undefined,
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
    const businessId = getBusinessId(req);

    const product = await getProductService(id, businessId, language);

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
    const businessId = getBusinessId(req);

    const product = await createProductService({ ...req.body, business_id: businessId }, language);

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
    const businessId = getBusinessId(req);
    const { business_id: _ignored, ...updateData } = req.body;

    const product = await updateProductService(id, businessId, updateData, language);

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
    const businessId = getBusinessId(req);
    const { ids } = req.body;

    const result = await deleteProductsService(ids, businessId, language);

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
    const businessId = getBusinessId(req);
    const { parent_id } = req.query;

    const categories = await getAllCategoriesService(
      {
        business_id: businessId,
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
    const businessId = getBusinessId(req);

    const category = await getCategoryService(id, businessId, language);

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
    const businessId = getBusinessId(req);

    const category = await createCategoryService(
      { ...req.body, business_id: businessId },
      language
    );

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
    const businessId = getBusinessId(req);
    const { business_id: _ignored, ...updateData } = req.body;

    const category = await updateCategoryService(id, businessId, updateData, language);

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
    const businessId = getBusinessId(req);

    await deleteCategoryService(id, businessId, language);

    res.status(200).json({
      success: true,
    });
  } catch (error) {
    next(error);
  }
});
