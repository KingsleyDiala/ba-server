/**
 * Email Template Types
 * Shared types for email template data
 */

/**
 * Company branding data from CompanySettings
 */
export interface EmailCompanyData {
  companyName: string;
  companyLogo?: string | null;
  companyWebsite?: string | null;
  companyEmail?: string | null;
  companyAddress?: string | null;
  companyPhoneOne?: string | null;
  companyPhoneTwo?: string | null;
  facebookUrl?: string | null;
  instagramUrl?: string | null;
  twitterUrl?: string | null;
  linkedinUrl?: string | null;
}

/**
 * Base email template options
 */
export interface BaseEmailOptions {
  /** Email title for the <title> tag */
  title: string;
  /** Main heading text */
  heading: string;
  /** Header image URL (optional, defaults to a generic icon) */
  headerImage?: string;
  /** Header image alt text */
  headerImageAlt?: string;
  /** Content HTML to render in the main section */
  content: string;
  /** Footer note text (optional) */
  footerNote?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * 2FA verification email data
 */
export interface TwoFactorEmailData {
  /** Recipient's first name for personalization */
  firstName?: string;
  /** The 6-digit OTP code */
  code: string;
  /** Code expiry time in minutes */
  expiryMinutes: number;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Password reset email data
 */
export interface PasswordResetEmailData {
  /** Recipient's first name for personalization */
  firstName?: string;
  /** Reset URL */
  resetUrl: string;
  /** Link expiry time */
  expiryTime?: string;
  /** Language for localized content */
  language?: "de" | "en";
}
