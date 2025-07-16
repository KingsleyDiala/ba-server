import asyncHandler from "express-async-handler";
import { getBucketAnalyticsService } from "../../services/db/fahrschule/file-analytics-service.js";
export const getFileAnalyticsController = asyncHandler(async (_, res, next) => {
    try {
        const analytics = await getBucketAnalyticsService();
        res.status(200).json(analytics);
    }
    catch (error) {
        next(error);
    }
});
//# sourceMappingURL=file-analytics-controller.js.map