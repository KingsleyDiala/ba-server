import axios from "axios";
import { env } from "../config/env.js";

export interface EmailValidationResult {
  is_valid_format: boolean;
  is_mx_found: boolean;
  is_smtp_valid: boolean;
  is_disposable: boolean;
  is_free_email: boolean;
  quality_score: number;
  deliverability: "DELIVERABLE" | "UNDELIVERABLE" | "RISKY" | "UNKNOWN";
}

/**
 * Validate email using Abstract API Email Validation service
 * Returns validation result or null if API fails/quota exceeded
 */
export async function validateEmailWithAbstractAPI(
  email: string
): Promise<EmailValidationResult | null> {
  // Skip if API key not configured
  if (!env.ABSTRACT_API_KEY) {
    console.warn("Abstract API key not configured. Skipping third-party email validation.");
    return null;
  }

  try {
    // Abstract API Email Reputation endpoint
    const url = `https://emailreputation.abstractapi.com/v1/?api_key=${env.ABSTRACT_API_KEY}&email=${encodeURIComponent(email)}`;

    const response = await axios.get(url, {
      timeout: 5000, // 5 second timeout
    });

    const data = response.data;

    return {
      is_valid_format: data.is_valid_format?.value || false,
      is_mx_found: data.is_mx_found?.value || false,
      is_smtp_valid: data.is_smtp_valid?.value || false,
      is_disposable: data.is_disposable_email?.value || false,
      is_free_email: data.is_free_email?.value || false,
      quality_score: data.quality_score || 0,
      deliverability: data.deliverability || "UNKNOWN",
    };
  } catch (error: any) {
    // Log the error but don't throw - we want validation to continue without third-party check
    if (error.response?.status === 429) {
      console.warn("Abstract API rate limit exceeded. Skipping third-party validation.");
    } else if (error.response?.status === 401) {
      console.warn("Abstract API authentication failed. Check API key.");
    } else if (error.code === "ECONNABORTED") {
      console.warn("Abstract API request timeout. Skipping third-party validation.");
    } else {
      console.warn("Abstract API validation failed:", error.message);
      if (error.response) {
        console.error("API Response:", error.response.data);
      }
    }
    return null;
  }
}

/**
 * Basic email format validation using regex
 */
export function isValidEmailFormat(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}
