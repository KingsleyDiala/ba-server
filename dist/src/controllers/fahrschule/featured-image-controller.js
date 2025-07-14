import asyncHandler from "express-async-handler";
import { createFeaturedImageService, getFeaturedImageService, listFeaturedImagesService, updateFeaturedImageService, deleteFeaturedImageService, } from "../../services/db/fahrschule/featured-image-service.js";
import { NotFoundError } from "../../../src/middleware/appError.js";
export const createFeaturedImageController = asyncHandler(async (req, res, next) => {
    try {
        const { file_id } = req.body;
        const featuredImage = await createFeaturedImageService({ file_id });
        res.status(201).json(featuredImage);
    }
    catch (err) {
        next(err);
    }
});
export const getFeaturedImageController = asyncHandler(async (req, res, next) => {
    try {
        const { id } = req.params;
        const featuredImage = await getFeaturedImageService(id);
        if (!featuredImage)
            throw new NotFoundError("Featured image not found");
        res.status(200).json(featuredImage);
    }
    catch (err) {
        next(err);
    }
});
export const listFeaturedImagesController = asyncHandler(async (_, res, next) => {
    try {
        const featuredImages = await listFeaturedImagesService();
        res.status(200).json(featuredImages);
    }
    catch (err) {
        next(err);
    }
});
export const updateFeaturedImageController = asyncHandler(async (req, res, next) => {
    try {
        const { id } = req.params;
        const { file_id } = req.body;
        const featuredImage = await updateFeaturedImageService(id, file_id);
        res.status(200).json(featuredImage);
    }
    catch (err) {
        next(err);
    }
});
export const deleteFeaturedImageController = asyncHandler(async (req, res, next) => {
    try {
        const { id } = req.params;
        await deleteFeaturedImageService(id);
        res.status(204).end();
    }
    catch (err) {
        next(err);
    }
});
//# sourceMappingURL=featured-image-controller.js.map