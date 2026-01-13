/**
 * SVG to PNG Converter for Email Compatibility
 * Most email clients don't support SVG images, so we convert them to PNG.
 */

import sharp from "sharp";
import { logger } from "./logger.js";

// Cache converted images to avoid repeated conversions
const imageCache = new Map<string, string>();

// Cache expiry time (1 hour)
const CACHE_EXPIRY_MS = 60 * 60 * 1000;

interface CacheEntry {
  dataUri: string;
  timestamp: number;
}

const cacheWithExpiry = new Map<string, CacheEntry>();

/**
 * Check if a URL points to an SVG file
 */
export function isSvgUrl(url: string): boolean {
  if (!url) {
    return false;
  }
  const lowercaseUrl = url.toLowerCase();
  return lowercaseUrl.endsWith(".svg") || lowercaseUrl.includes(".svg?");
}

/**
 * Convert an SVG URL to a PNG base64 data URI
 * Returns the original URL if conversion fails or if it's not an SVG
 */
export async function convertSvgToPngDataUri(
  svgUrl: string,
  options: {
    width?: number;
    height?: number;
    background?: string;
  } = {}
): Promise<string> {
  if (!svgUrl) {
    return "";
  }

  // If not an SVG, return the original URL
  if (!isSvgUrl(svgUrl)) {
    return svgUrl;
  }

  // Check cache
  const cached = cacheWithExpiry.get(svgUrl);
  if (cached && Date.now() - cached.timestamp < CACHE_EXPIRY_MS) {
    return cached.dataUri;
  }

  const { width = 400, height } = options;

  try {
    // Fetch the SVG
    const response = await fetch(svgUrl);
    if (!response.ok) {
      logger.warn(`Failed to fetch SVG: ${response.status} ${response.statusText}`, {
        url: svgUrl,
      });
      return svgUrl; // Return original URL as fallback
    }

    const svgBuffer = Buffer.from(await response.arrayBuffer());

    // Convert SVG to PNG using Sharp
    const pngBuffer = await sharp(svgBuffer)
      .resize({
        width,
        height,
        fit: "contain",
        background: { r: 255, g: 255, b: 255, alpha: 0 }, // Transparent background
      })
      .png()
      .toBuffer();

    // Convert to base64 data URI
    const base64 = pngBuffer.toString("base64");
    const dataUri = `data:image/png;base64,${base64}`;

    // Cache the result
    cacheWithExpiry.set(svgUrl, {
      dataUri,
      timestamp: Date.now(),
    });

    logger.info("SVG converted to PNG for email compatibility", {
      originalUrl: svgUrl,
      pngSize: pngBuffer.length,
    });

    return dataUri;
  } catch (error) {
    logger.error("Failed to convert SVG to PNG", {
      url: svgUrl,
      error: error instanceof Error ? error.message : String(error),
    });

    // Return original URL as fallback
    return svgUrl;
  }
}

/**
 * Process a logo URL for email compatibility
 * Converts SVG to PNG, returns original URL for other formats
 */
export async function getEmailCompatibleLogoUrl(logoUrl: string | null): Promise<string | null> {
  if (!logoUrl) {
    return null;
  }

  // If it's an SVG, convert to PNG data URI
  if (isSvgUrl(logoUrl)) {
    const converted = await convertSvgToPngDataUri(logoUrl, {
      width: 400, // Good size for email logos
    });
    return converted;
  }

  // Return original URL for non-SVG images
  return logoUrl;
}

/**
 * Clear the image cache
 */
export function clearImageCache(): void {
  cacheWithExpiry.clear();
  imageCache.clear();
}
