/**
 * Device ID Generation Utility
 * Provides consistent device ID generation across the application
 */

import crypto from "crypto";

/**
 * Generate a consistent device ID based on user agent and IP address
 * Used for device tracking and session management
 *
 * When both values are known, generates a consistent hash for the same device.
 * When values are "unknown", adds entropy to prevent hash collisions
 * between different unknown devices.
 *
 * @param userAgent - The User-Agent header from the request
 * @param ipAddress - The IP address of the request
 * @returns A consistent SHA-256 hash (truncated to 32 chars) representing the device
 */
export function generateDeviceId(userAgent: string, ipAddress: string): string {
  const normalizedUserAgent = userAgent || "unknown";
  const normalizedIp = ipAddress || "unknown";

  // Add entropy for unknown values to prevent hash collisions
  // This ensures different "unknown" devices get different IDs
  const hasUnknownValue = normalizedUserAgent === "unknown" || normalizedIp === "unknown";
  const entropy = hasUnknownValue ? `-${Date.now()}-${crypto.randomBytes(4).toString("hex")}` : "";

  return crypto
    .createHash("sha256")
    .update(`${normalizedUserAgent}-${normalizedIp}${entropy}`)
    .digest("hex")
    .substring(0, 32); // Keep same length as previous MD5 for compatibility
}

/**
 * Extract IP address from Express request with fallback
 *
 * @param req - Express request object
 * @returns IP address string
 */
export function extractIpAddress(req: any): string {
  return req.ip || req.connection?.remoteAddress || req.socket?.remoteAddress || "unknown";
}

/**
 * Extract User-Agent from Express request with fallback
 *
 * @param req - Express request object
 * @returns User-Agent string
 */
export function extractUserAgent(req: any): string {
  return req.get("User-Agent") || "unknown";
}

/**
 * Generate device ID from Express request
 * Convenience wrapper that extracts IP and User-Agent automatically
 *
 * @param req - Express request object
 * @returns Device ID
 */
export function generateDeviceIdFromRequest(req: any): string {
  const ipAddress = extractIpAddress(req);
  const userAgent = extractUserAgent(req);
  return generateDeviceId(userAgent, ipAddress);
}
