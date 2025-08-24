import { Request } from "express";
import i18n from "../config/i18n.js";

/**
 * Translation utility functions
 */

/**
 * Get translation function for a specific language
 * @param language - Language code (e.g., 'en', 'de')
 * @returns Translation function
 */
export function getTranslationFunction(language: string = "en") {
  return i18n.getFixedT(language);
}

/**
 * Translate error message
 * @param key - Translation key
 * @param language - Language code
 * @param options - Translation options
 * @returns Translated error message
 */
export function translateError(key: string, language: string = "en", options?: any): string {
  const t = getTranslationFunction(language);
  return t(`errors:${key}`, options) as string;
}

/**
 * Translate validation message
 * @param key - Translation key
 * @param language - Language code
 * @param options - Translation options
 * @returns Translated validation message
 */
export function translateValidation(key: string, language: string = "en", options?: any): string {
  const t = getTranslationFunction(language);
  return t(`validation:${key}`, options) as string;
}

/**
 * Translate success message
 * @param key - Translation key
 * @param language - Language code
 * @param options - Translation options
 * @returns Translated success message
 */
export function translateSuccess(key: string, language: string = "en", options?: any): string {
  const t = getTranslationFunction(language);
  return t(`success:${key}`, options) as string;
}

/**
 * Translate common message
 * @param key - Translation key
 * @param language - Language code
 * @param options - Translation options
 * @returns Translated common message
 */
export function translateCommon(key: string, language: string = "en", options?: any): string {
  const t = getTranslationFunction(language);
  return t(`common:${key}`, options) as string;
}

/**
 * Extract language from request object
 * @param req - Express request object
 * @returns Language code
 */
export function getLanguageFromRequest(req: Request): string {
  if (req.getLanguage) {
    return req.getLanguage();
  }

  // Fallback language detection
  const cookieLanguage = req.cookies?.language;
  const headerLanguage = req.headers?.["accept-language"]?.split(",")[0]?.split("-")[0];

  return cookieLanguage || headerLanguage || "en";
}

/**
 * Create translation helpers for a specific request
 * @param req - Express request object
 * @returns Object with translation helper functions
 */
export function createTranslationHelpers(req: Request) {
  const language = getLanguageFromRequest(req);

  return {
    language,
    t: (key: string, options?: any) => {
      const t = getTranslationFunction(language);
      return t(key, options) as string;
    },
    tError: (key: string, options?: any) => translateError(key, language, options),
    tValidation: (key: string, options?: any) => translateValidation(key, language, options),
    tSuccess: (key: string, options?: any) => translateSuccess(key, language, options),
    tCommon: (key: string, options?: any) => translateCommon(key, language, options),
  };
}
