import asyncHandler from "express-async-handler";
import {
  createFeaturedImageService,
  getFeaturedImageService,
  listFeaturedImagesService,
  updateFeaturedImageService,
  deleteFeaturedImageService,
} from "@/services/db/fahrschule/featured-image-service.js";
import { NotFoundError } from "@/middleware/appError.js";

export const createFeaturedImageController = asyncHandler(async (req, res, next) => {
  try {
    const { file_id } = req.body;
    const featuredImage = await createFeaturedImageService({ file_id });
    res.status(201).json({
      success: true,
      data: featuredImage,
      message: "Featured image created successfully",
    });
  } catch (err) {
    next(err);
  }
});

export const getFeaturedImageController = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const featuredImage = await getFeaturedImageService(id);
    if (!featuredImage) {
      throw new NotFoundError("Featured image not found");
    }
    res.status(200).json({
      success: true,
      data: featuredImage,
      message: "Featured image retrieved successfully",
    });
  } catch (err) {
    next(err);
  }
});

export const listFeaturedImagesController = asyncHandler(async (_, res, next) => {
  try {
    const featuredImages = await listFeaturedImagesService();
    res.status(200).json({
      success: true,
      data: featuredImages,
      message: "Featured images retrieved successfully",
    });
  } catch (err) {
    next(err);
  }
});

export const updateFeaturedImageController = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const { file_id } = req.body;
    const featuredImage = await updateFeaturedImageService(id, file_id);
    res.status(200).json({
      success: true,
      data: featuredImage,
      message: "Featured image updated successfully",
    });
  } catch (err) {
    next(err);
  }
});

export const deleteFeaturedImageController = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    await deleteFeaturedImageService(id);
    res.status(200).json({
      success: true,
      data: null,
      message: "Featured image deleted successfully",
    });
  } catch (err) {
    next(err);
  }
});
