import i18next from "i18next";
import Backend from "i18next-fs-backend";
import * as middleware from "i18next-http-middleware";
import path from "path";
import { logger } from "../utils/logger.js";

// Configure and initialize i18next
i18next
  .use(Backend)
  .use(middleware.LanguageDetector)
  .init({
    // Default language
    fallbackLng: "en",

    // Supported languages
    supportedLngs: ["en", "de"],

    // Preload all supported languages
    preload: ["en", "de"],

    // Namespace configuration
    defaultNS: "common",
    ns: ["common", "errors", "validation", "success", "document-layout", "website"],

    // Backend configuration
    backend: {
      loadPath: path.join(process.cwd(), "src/locales/{{lng}}/{{ns}}.json"),
    },

    // Language detection options
    detection: {
      // Order of language detection methods
      order: ["cookie", "header", "querystring"],

      // Cookie settings
      caches: ["cookie"],
      cookieName: "i18next",
      cookieMaxAge: 365 * 24 * 60 * 60 * 1000, // 1 year
      cookieSameSite: "strict",

      // Look for language in these places
      lookupCookie: "language",
      lookupHeader: "accept-language",
      lookupQuerystring: "lng",

      // Only detect languages we support
      checkWhitelist: true,
    },

    // Interpolation settings
    interpolation: {
      escapeValue: false, // Not needed for server-side
    },

    // Additional options
    cleanCode: true,
    debug: process.env.NODE_ENV === "development",

    // Resource settings
    load: "languageOnly", // Load 'en' instead of 'en-US'

    // Missing key handling
    saveMissing: process.env.NODE_ENV === "development",
    missingKeyHandler: (lng, ns, key) => {
      if (process.env.NODE_ENV === "development") {
        logger.warn(`Missing translation key: ${lng}.${ns}.${key}`);
      }
    },
  });

export default i18next;
