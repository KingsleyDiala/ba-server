import { Request, Response, NextFunction } from "express";
import asyncHandler from "express-async-handler";
import { getBucketAnalyticsService } from "../../services/db/fahrschule/file-analytics-service.js";

export const getFileAnalyticsController = asyncHandler(
  async (_: Request, res: Response, next: NextFunction) => {
    try {
      const analytics = await getBucketAnalyticsService();
      res.status(200).json(analytics);
    } catch (error) {
      next(error);
    }
  }
);
