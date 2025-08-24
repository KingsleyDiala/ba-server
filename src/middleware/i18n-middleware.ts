import { Request, Response, NextFunction } from "express";
import * as middleware from "i18next-http-middleware";
import i18n from "../config/i18n.js";

// Initialize i18n middleware
export const i18nMiddleware = middleware.handle(i18n);

// Custom middleware to add translation helpers to request object
export const addTranslationHelpers = (req: Request, _res: Response, next: NextFunction): void => {
  // Add translation function to request object
  req.t = req.t || i18n.t.bind(i18n);

  // Add language detection helper
  req.getLanguage = () => {
    return req.language || req.lng || "en";
  };

  // Add helper to translate error messages
  req.translateError = (key: string, options?: any) => {
    return req.t(`errors:${key}`, options) as string;
  };

  // Add helper to translate validation messages
  req.translateValidation = (key: string, options?: any) => {
    return req.t(`validation:${key}`, options) as string;
  };

  // Add helper to translate success messages
  req.translateSuccess = (key: string, options?: any) => {
    return req.t(`success:${key}`, options) as string;
  };

  next();
};

// Export a combined middleware function
export const setupI18n = [i18nMiddleware, addTranslationHelpers];
