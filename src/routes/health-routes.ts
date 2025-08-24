import { Router, Request, Response } from "express";

const router = Router();

/**
 * Health check endpoint
 * GET /api/v1/health
 */
router.get("/", (_req: Request, res: Response) => {
  res.json({
    success: true,
    message: "Service is healthy",
    data: {
      status: "healthy",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
    },
  });
});

export default router;
