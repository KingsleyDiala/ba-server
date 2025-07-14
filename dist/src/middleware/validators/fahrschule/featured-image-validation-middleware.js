import { z } from "zod";
import { BadRequestError } from "../../../../src/middleware/appError.js";
const createFeaturedImageSchema = z.object({
    file_id: z.string().uuid({ message: "file_id must be a valid UUID" }),
});
const updateFeaturedImageSchema = z.object({
    file_id: z.string().uuid({ message: "file_id must be a valid UUID" }),
});
const idParamSchema = z.object({
    id: z.string().uuid({ message: "id must be a valid UUID" }),
});
export function validateCreateFeaturedImage(req, _, next) {
    try {
        createFeaturedImageSchema.parse(req.body);
        next();
    }
    catch (err) {
        throw new BadRequestError(err.errors || err.message);
    }
}
export function validateUpdateFeaturedImage(req, _, next) {
    try {
        updateFeaturedImageSchema.parse(req.body);
        next();
    }
    catch (err) {
        throw new BadRequestError(err.errors || err.message);
    }
}
export function validateFeaturedImageIdParam(req, _, next) {
    try {
        idParamSchema.parse(req.params);
        next();
    }
    catch (err) {
        throw new BadRequestError(err.errors || err.message);
    }
}
//# sourceMappingURL=featured-image-validation-middleware.js.map