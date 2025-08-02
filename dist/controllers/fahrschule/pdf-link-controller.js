import { BadRequestError } from "../../middleware/appError.js";
import { getPdfUrlService } from "../../services/db/fahrschule/pdf-link-service.js";
import asyncHandler from "express-async-handler";
// Controller to get signed invoice PDF link
export const getPdfUrlController = asyncHandler(async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) {
            throw new BadRequestError("Invoice ID is required");
        }
        const link = await getPdfUrlService(id);
        res.status(200).json({ url: link });
    }
    catch (error) {
        next(error);
    }
});
//# sourceMappingURL=pdf-link-controller.js.map