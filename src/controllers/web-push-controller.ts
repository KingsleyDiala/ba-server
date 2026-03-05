/**
 * Web Push Controller
 * Handles web push subscription management (subscribe, unsubscribe, VAPID key)
 */

import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { z } from "zod";
import { logger } from "../utils/logger.js";
import { getVapidPublicKey } from "../services/web-push-service.js";
import {
  createOrUpdateWebPushSubscription,
  deactivateWebPushSubscription,
} from "../services/db/auth/web-push-subscription-service.js";
import {
  createResponseMessages,
  createTranslationHelpers,
  getLanguageFromReq,
} from "../utils/response-translation-helper.js";
import { BadRequestError } from "../middleware/appError.js";
import { createAuditLogService } from "../services/db/auth/session-service.js";

const webPushSubscribeSchema = z.object({
  endpoint: z.string().url().max(500),
  keys: z.object({
    p256dh: z.string().min(10).max(200),
    auth: z.string().min(5).max(100),
  }),
});

const webPushUnsubscribeSchema = z.object({
  endpoint: z.string().url().max(500),
});

/**
 * GET /api/v1/web-push/vapid-key
 * Returns the VAPID public key for client-side push subscription
 */
const getVapidKeyHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tError } = createTranslationHelpers(language);
  const publicKey = getVapidPublicKey();

  if (!publicKey) {
    throw new BadRequestError(tError("web_push.vapid_not_configured"));
  }

  res.status(200).json({
    success: true,
    data: { publicKey },
  });
});

interface SubscribeBody {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

/**
 * POST /api/v1/web-push/subscribe
 * Register a web push subscription for the authenticated user
 */
const subscribe = expressAsyncHandler(
  async (req: Request<{}, {}, SubscribeBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tError } = createTranslationHelpers(language);
    const account = req.account;

    const parsed = webPushSubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(tError("web_push.invalid_subscription_data"));
    }

    const { endpoint, keys } = parsed.data;

    await createOrUpdateWebPushSubscription({
      accountId: account.id,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent: req.get("User-Agent"),
    });

    // Audit log — truncate endpoint only if it exceeds 80 chars
    const endpointPreview = endpoint.length > 80 ? `${endpoint.substring(0, 80)}...` : endpoint;
    await createAuditLogService({
      account_id: account.id,
      action: "WEB_PUSH_SUBSCRIBED",
      entity: "Account",
      entity_id: account.id,
      new_values: { endpoint: endpointPreview },
      ip_address: req.ip,
      user_agent: req.get("User-Agent"),
    });

    logger.info("Web push subscription created", {
      accountId: account.id,
    });

    res.status(200).json({
      success: true,
      message: rm.auth.webPushSubscribed(),
    });
  }
);

interface UnsubscribeBody {
  endpoint: string;
}

/**
 * DELETE /api/v1/web-push/subscribe
 * Unsubscribe a web push subscription
 */
const unsubscribe = expressAsyncHandler(
  async (req: Request<{}, {}, UnsubscribeBody>, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { tError } = createTranslationHelpers(language);
    const account = req.account;

    const parsed = webPushUnsubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(tError("web_push.missing_endpoint"));
    }

    const { endpoint } = parsed.data;

    await deactivateWebPushSubscription(account.id, endpoint);

    // Audit log — truncate endpoint only if it exceeds 80 chars
    const endpointPreview = endpoint.length > 80 ? `${endpoint.substring(0, 80)}...` : endpoint;
    await createAuditLogService({
      account_id: account.id,
      action: "WEB_PUSH_UNSUBSCRIBED",
      entity: "Account",
      entity_id: account.id,
      new_values: { endpoint: endpointPreview },
      ip_address: req.ip,
      user_agent: req.get("User-Agent"),
    });

    logger.info("Web push subscription deactivated", {
      accountId: account.id,
    });

    res.status(200).json({
      success: true,
      message: rm.auth.webPushUnsubscribed(),
    });
  }
);

export { getVapidKeyHandler as getVapidKey, subscribe, unsubscribe };
