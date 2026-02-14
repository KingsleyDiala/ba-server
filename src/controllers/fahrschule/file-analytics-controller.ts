import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import { getBucketAnalyticsService } from "@/services/db/fahrschule/file-analytics-service.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

export const getFileAnalyticsController = asyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const analytics = await getBucketAnalyticsService();
  res.status(200).json({
    success: true,
    message: rm.file.analyticsRetrieved(),
    data: analytics,
  });
});
