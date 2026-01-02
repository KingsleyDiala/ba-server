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

/**
 * Student welcome / email verification email data
 */
export interface StudentWelcomeEmailData {
  /** Recipient's first name for personalization */
  firstName?: string;
  /** Email verification URL */
  verificationUrl: string;
  /** Token expiry time in hours (default 48) */
  expiryHours?: number;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Set password email data (sent after email verification)
 */
export interface SetPasswordEmailData {
  /** Recipient's first name for personalization */
  firstName?: string;
  /** Set password URL */
  setPasswordUrl: string;
  /** Token expiry time in hours (default 24) */
  expiryHours?: number;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Email verified confirmation email data
 */
export interface EmailVerifiedEmailData {
  /** Recipient's first name for personalization */
  firstName?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Datenschutz (privacy policy) email data
 */
export interface DatenschutzEmailData {
  /** Recipient's first name for personalization */
  firstName?: string;
  /** Privacy policy URL */
  privacyPolicyUrl: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Password changed confirmation email data
 */
export interface PasswordChangedEmailData {
  /** Recipient's first name for personalization */
  firstName?: string;
  /** Language for localized content */
  language?: "de" | "en";
}
