/**
 * Web Push Routes
 * Routes for managing web push subscriptions (VAPID-based browser notifications)
 */

import express from "express";
import { authenticateAccount } from "../middleware/account-auth-middleware.js";
import { webPushLimiter } from "../middleware/rateLimiterMiddlware.js";
import { getVapidKey, subscribe, unsubscribe } from "../controllers/web-push-controller.js";

const router = express.Router();

// All web push routes require authentication
router.use(authenticateAccount);

// GET /api/v1/web-push/vapid-key - Get the VAPID public key for client subscription
router.get("/vapid-key", getVapidKey);

// POST /api/v1/web-push/subscribe - Register a web push subscription
router.post("/subscribe", webPushLimiter, subscribe);

// DELETE /api/v1/web-push/subscribe - Unsubscribe from web push
router.delete("/subscribe", webPushLimiter, unsubscribe);

export default router;
