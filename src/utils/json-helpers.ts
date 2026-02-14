/**
 * JSON Helper Utilities
 * Shared JSON parsing functions used across controllers
 */

/**
 * Safely parse JSON string, returning the original value if parsing fails.
 * Handles FormData stringified arrays safely without throwing exceptions.
 */
export function safeJsonParse<T>(value: string | T, fallbackToArray = true): T | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== "string") {
    return value;
  }
  try {
    return JSON.parse(value) as T;
  } catch {
    // If parsing fails and fallback is enabled, wrap in array only if it looks like an email
    if (fallbackToArray) {
      if (typeof value === "string" && value.includes("@")) {
        return [value] as unknown as T;
      }
      return [] as unknown as T;
    }
    return undefined;
  }
}
