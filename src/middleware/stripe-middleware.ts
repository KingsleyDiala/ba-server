/**
 * Stripe Middleware
 * Middleware for checking Stripe payment feature availability
 */

import expressAsyncHandler from "express-async-handler";
import { Request, Response, NextFunction } from "express";
import { getStripeConfig } from "../services/stripe/stripe-client.js";
import { ForbiddenError } from "./appError.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "../utils/response-translation-helper.js";

/**
 * Middleware that checks if Stripe payments are enabled.
 * Returns 403 Forbidden if Stripe is disabled by admin.
 *
 * Use this middleware on all Stripe payment endpoints EXCEPT:
 * - GET /config (so admin can see current config)
 * - POST /config (so admin can enable/disable Stripe)
 *
 * @example
 * router.post("/payment-intents", authenticateAccount, requireStripeEnabled, createPaymentIntentEndpoint);
 */
export const requireStripeEnabled = expressAsyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const language = getLanguageFromReq(req);
    const { tError } = createTranslationHelpers(language);

    const config = await getStripeConfig();

    if (!config.enabled) {
      throw new ForbiddenError(tError("stripe.not_enabled"));
    }

    next();
  }
);
