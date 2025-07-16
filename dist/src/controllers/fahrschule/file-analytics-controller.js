import asyncHandler from "express-async-handler";
import { getBucketAnalyticsService } from "../../services/db/fahrschule/file-analytics-service.js";
export const getFileAnalyticsController = asyncHandler(async (_, res, __) => {
    const analytics = await getBucketAnalyticsService();
    res.status(200).json(analytics);
});
//# sourceMappingURL=file-analytics-controller.js.map