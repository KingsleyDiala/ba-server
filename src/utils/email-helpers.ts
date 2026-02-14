/**
 * Email Helper Utilities
 * Functions for generating email-related values
 */

import { v4 as uuidv4 } from "uuid";

/**
 * Generate a unique message ID for sent emails
 * @param domain - Email domain to use in message ID
 * @returns Message ID in the format <uuid.timestamp@domain>
 */
export function generateMessageId(domain: string): string {
  const uniqueId = uuidv4();
  const timestamp = Date.now();
  return `<${uniqueId}.${timestamp}@${domain}>`;
}

/**
 * Extract domain from email address
 * @param email - Email address to extract domain from
 * @returns Domain part of the email address, or "localhost" if invalid
 */
export function extractDomain(email: string): string {
  const atIndex = email.indexOf("@");
  if (atIndex === -1) {
    return "localhost";
  }
  return email.substring(atIndex + 1);
}
