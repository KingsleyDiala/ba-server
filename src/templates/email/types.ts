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
  /** App Store (iOS) download URL */
  appStoreUrl?: string | null;
  /** Google Play (Android) download URL */
  googlePlayUrl?: string | null;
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
  /** Header image height in pixels (default: 100) */
  headerImageHeight?: number;
  /** Skip mobile icon size reduction (default: false). Set to true for special templates like congratulations. */
  skipMobileIconReduction?: boolean;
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
 * User (admin/staff) welcome / email verification email data
 */
export interface UserWelcomeEmailData {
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

// ==========================================
// INVOICE & PAYMENT EMAIL TYPES
// ==========================================

/**
 * Invoice email data
 */
export interface InvoiceEmailData {
  /** Recipient's name */
  recipientName: string;
  /** Invoice number (formatted) */
  invoiceNumber: string;
  /** Total amount in euros */
  totalAmount: string;
  /** Due date (formatted) */
  dueDate: string;
  /** Branch/company name */
  branchName: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Payment reminder email data
 */
export interface PaymentReminderEmailData {
  /** Recipient's name */
  recipientName: string;
  /** Invoice number (formatted) */
  invoiceNumber: string;
  /** Outstanding balance in euros */
  balanceDue: string;
  /** Due date (formatted) */
  dueDate: string;
  /** Reminder level (1-4) */
  reminderLevel: 1 | 2 | 3 | 4;
  /** Branch/company name */
  branchName: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Invoice summary for consolidated reminder
 */
export interface InvoiceSummaryData {
  /** Invoice ID */
  invoiceId: string;
  /** Invoice number (formatted) */
  invoiceNumber: string;
  /** Issue date (formatted) */
  issueDate: string;
  /** Due date (formatted) */
  dueDate: string;
  /** Outstanding balance in euros (formatted) */
  balanceDue: string;
  /** Days overdue */
  daysOverdue: number;
}

/**
 * Student group for benefactor consolidated reminder
 */
export interface StudentInvoiceGroup {
  /** Student ID */
  studentId: string;
  /** Student full name */
  studentName: string;
  /** List of invoices for this student */
  invoices: InvoiceSummaryData[];
  /** Subtotal for this student (formatted) */
  subtotal: string;
}

/**
 * Consolidated payment reminder email data
 * Sends ONE email per recipient with ALL their overdue invoices
 */
export interface ConsolidatedReminderEmailData {
  /** Recipient type */
  recipientType: "student" | "benefactor";
  /** Recipient's name (individual or company) */
  recipientName: string;
  /** Total outstanding amount (formatted) */
  totalOutstanding: string;
  /** Number of overdue invoices */
  invoiceCount: number;
  /** Highest reminder level among all invoices (1-4) */
  reminderLevel: 1 | 2 | 3 | 4;
  /** Branch/company name */
  branchName: string;
  /** For direct students: flat list of invoices */
  invoices?: InvoiceSummaryData[];
  /** For benefactors: invoices grouped by student */
  studentGroups?: StudentInvoiceGroup[];
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Credit note email data
 */
export interface CreditNoteEmailData {
  /** Recipient's name */
  recipientName: string;
  /** Credit note number (formatted) */
  creditNoteNumber: string;
  /** Credit amount in euros */
  creditAmount: string;
  /** Original invoice number (if applicable) */
  originalInvoiceNumber?: string;
  /** Branch/company name */
  branchName: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Invoice void notification email data
 */
export interface InvoiceVoidEmailData {
  /** Recipient's name */
  recipientName: string;
  /** Invoice number (formatted) */
  invoiceNumber: string;
  /** Void reason */
  voidReason?: string;
  /** Branch/company name */
  branchName: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Receipt (Quittung) email data
 * Sent when a payment is received and a receipt is generated
 */
export interface ReceiptEmailData {
  /** Recipient's name */
  recipientName: string;
  /** Receipt number (e.g., "QU-2026-00001") */
  receiptNumber: string;
  /** Payment amount in euros (formatted, e.g., "150,00") */
  amount: string;
  /** Payment method (e.g., "Barzahlung", "Kartenzahlung") */
  paymentMethod: string;
  /** Payment date (formatted, e.g., "09.01.2026") */
  paymentDate: string;
  /** New account balance in euros (formatted, e.g., "150,00") */
  newBalance: string;
  /** Branch/company name */
  branchName: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Payment failed email data
 * Sent when a payment fails (e.g., SEPA insufficient funds, card declined)
 */
export interface PaymentFailedEmailData {
  /** Recipient's name */
  recipientName: string;
  /** Payment amount in euros (formatted, e.g., "150,00") */
  amount: string;
  /** Payment method (e.g., "SEPA-Lastschrift", "Kreditkarte") */
  paymentMethod: string;
  /** Attempt date (formatted, e.g., "09.01.2026") */
  paymentDate: string;
  /** Stripe error code (e.g., "insufficient_funds", "card_declined") */
  errorCode: string | null;
  /** Branch/company name */
  branchName: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Gutschrift (Credit Note / Refund) email data
 * Sent when a refund is processed and a credit note is generated
 */
export interface GutschriftEmailData {
  /** Recipient's name */
  recipientName: string;
  /** Credit note number (e.g., "GS-2026-00001") */
  creditNoteNumber: string;
  /** Refund amount in euros (formatted, e.g., "50,00") */
  amount: string;
  /** Refund reason */
  reason: string;
  /** Refund date (formatted, e.g., "09.01.2026") */
  refundDate: string;
  /** New account balance in euros (formatted, e.g., "100,00") */
  newBalance: string;
  /** Branch/company name */
  branchName: string;
  /** Language for localized content */
  language?: "de" | "en";
}

// ==========================================
// LESSON & BOOKING EMAIL TYPES
// ==========================================

/**
 * Lesson booking confirmation email data
 */
export interface LessonBookedEmailData {
  /** Student's first name */
  studentName: string;
  /** Lesson date (formatted) */
  lessonDate: string;
  /** Start time */
  startTime: string;
  /** End time */
  endTime: string;
  /** Lesson type (e.g., "Praktische Fahrstunde") */
  lessonType: string;
  /** Instructor name */
  instructorName: string;
  /** Vehicle info (optional) */
  vehicleInfo?: string;
  /** Meeting location (optional) */
  meetingLocation?: string;
  /** Cancellation deadline info */
  cancellationNote?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Lesson reminder email data
 */
export interface LessonReminderEmailData {
  /** Student's first name */
  studentName: string;
  /** Lesson date (formatted) */
  lessonDate: string;
  /** Start time */
  startTime: string;
  /** End time */
  endTime: string;
  /** Lesson type */
  lessonType: string;
  /** Instructor name */
  instructorName: string;
  /** Vehicle info (optional) */
  vehicleInfo?: string;
  /** Meeting location (optional) */
  meetingLocation?: string;
  /** Hours until lesson */
  hoursUntilLesson: number;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Lesson cancelled email data
 */
export interface LessonCancelledEmailData {
  /** Student's first name */
  studentName: string;
  /** Lesson date (formatted) */
  lessonDate: string;
  /** Start time */
  startTime: string;
  /** End time */
  endTime: string;
  /** Lesson type */
  lessonType: string;
  /** Instructor name */
  instructorName: string;
  /** Cancellation reason */
  cancellationReason?: string;
  /** Who cancelled (student, instructor, admin) */
  cancelledBy: "student" | "instructor" | "admin";
  /** Language for localized content */
  language?: "de" | "en";
}

// ==========================================
// EXAM EMAIL TYPES
// ==========================================

/**
 * Exam booking confirmation email data
 */
export interface ExamBookedEmailData {
  /** Student's first name */
  studentName: string;
  /** Exam type (theory/practical) */
  examType: "theory" | "practical";
  /** Exam date (formatted) */
  examDate: string;
  /** Exam time */
  examTime: string;
  /** Exam location/address */
  examLocation: string;
  /** What to bring list */
  whatToBring?: string[];
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Exam result email data
 */
export interface ExamResultEmailData {
  /** Student's first name */
  studentName: string;
  /** Exam type (theory/practical) */
  examType: "theory" | "practical";
  /** Exam date (formatted) */
  examDate: string;
  /** Whether the exam was passed */
  passed: boolean;
  /** Score (for theory exams) */
  score?: number;
  /** Error points (for theory exams) */
  errorPoints?: number;
  /** Next steps message */
  nextSteps?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

// ==========================================
// DOCUMENT EMAIL TYPES
// ==========================================

/**
 * Document approved email data
 */
export interface DocumentApprovedEmailData {
  /** Student's first name */
  studentName: string;
  /** Document type name */
  documentType: string;
  /** Approval date (formatted) */
  approvalDate: string;
  /** Next steps message */
  nextSteps?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Document rejected email data
 */
export interface DocumentRejectedEmailData {
  /** Student's first name */
  studentName: string;
  /** Document type name */
  documentType: string;
  /** Rejection reason */
  rejectionReason: string;
  /** Resubmission instructions */
  resubmitInstructions?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

// ==========================================
// APPOINTMENT CONFIRMATION EMAIL TYPES
// ==========================================

/**
 * Appointment confirmation/reminder email data
 */
export interface AppointmentConfirmationEmailData {
  /** Student's first name */
  studentFirstName: string;
  /** Appointment type (confirmation/reminder) */
  emailType: "confirmation" | "reminder";
  /** Reminder period for reminder emails (e.g., "in 24 Stunden") */
  reminderPeriod?: string;
  /** Day abbreviation (e.g., "Mo") */
  appointmentDay: string;
  /** Day number (e.g., "15") */
  appointmentDate: string;
  /** Month abbreviation (e.g., "Jan") */
  appointmentMonth: string;
  /** Full formatted date (e.g., "Montag, 15. Januar 2024") */
  appointmentFullDate: string;
  /** Start time (e.g., "10:00") */
  appointmentStartTime: string;
  /** End time (e.g., "11:30") */
  appointmentEndTime: string;
  /** Lesson/appointment type (e.g., "Praktische Fahrstunde") */
  appointmentType: string;
  /** Instructor first name */
  instructorFirstName: string;
  /** Instructor last name */
  instructorLastName: string;
  /** Class name (e.g., "Klasse B") */
  className?: string;
  /** Class category (e.g., "PKW") */
  classCategory?: string;
  /** Vehicle name (e.g., "VW Golf") */
  vehicleName?: string;
  /** Vehicle license plate (e.g., "HH-AB 123") */
  vehicleLicensePlate?: string;
  /** Meeting location/pickup point */
  appointmentLocation?: string;
  /** Additional notes */
  appointmentNotes?: string;
  /** Google Calendar link */
  googleCalendarLink?: string;
  /** Outlook Calendar link */
  outlookCalendarLink?: string;
  /** Apple Calendar link */
  appleCalendarLink?: string;
  /** Branch name */
  branchName?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

// ==========================================
// ADMIN EMAIL TYPES
// ==========================================

/**
 * Low rating entry for admin digest
 */
export interface LowRatingEntry {
  /** Rating value (1-2 stars) */
  rating: number;
  /** Lesson date */
  lessonDate: Date;
  /** Student name */
  studentName: string;
  /** Feedback text (optional) */
  feedback?: string | null;
}

/**
 * Instructor digest entry for admin rating digest
 */
export interface InstructorDigestEntry {
  /** Instructor name */
  instructorName: string;
  /** List of low ratings */
  lowRatings: LowRatingEntry[];
}

/**
 * Admin rating digest email data
 */
export interface AdminRatingDigestEmailData {
  /** Start date of the report period */
  weekStart: string;
  /** End date of the report period */
  weekEnd: string;
  /** Total number of low ratings */
  totalLowRatings: number;
  /** List of instructors with their low ratings */
  instructorDigests: InstructorDigestEntry[];
  /** Language for localized content */
  language?: "de" | "en";
}

// ==========================================
// COST ESTIMATE EMAIL TYPES
// ==========================================

/**
 * Cost estimate email data
 * Sent when a cost estimate (Kostenvoranschlag) is sent to a recipient
 */
export interface CostEstimateEmailData {
  /** Recipient's name */
  recipientName: string;
  /** Cost estimate number (formatted, e.g., "KV-2026-00001") */
  estimateNumber: string;
  /** Total amount in euros (formatted, e.g., "2.082,50") */
  totalAmount: string;
  /** Driver's license class name (e.g., "Klasse B") */
  className: string;
  /** Valid until date (formatted, e.g., "16.02.2026") */
  validUntil: string;
  /** Branch/company name */
  branchName: string;
  /** Optional custom message from the sender */
  customMessage?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

// ==========================================
// ACCOUNT DELETION REQUEST EMAIL TYPES
// ==========================================

/**
 * Account deletion request email data
 * Sent to admins when a user requests account deletion
 */
export interface AccountDeletionRequestEmailData {
  /** User's full name */
  userName: string;
  /** User's email address */
  userEmail: string;
  /** User type (student/instructor) */
  userType: "student" | "instructor";
  /** Request timestamp (formatted) */
  requestDate: string;
  /** Optional reason provided by user */
  reason?: string;
  /** Admin panel URL to manage the account */
  adminPanelUrl?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Account deletion resolved email data
 * Sent to the user when their deletion request has been approved or rejected
 */
export interface AccountDeletionResolvedEmailData {
  /** User's full name */
  userName: string;
  /** User's email address */
  userEmail: string;
  /** Request timestamp (formatted) */
  requestDate: string;
  /** Whether the request was approved or rejected */
  action: "approved" | "rejected";
  /** Admin's reason for rejection (only for rejected requests) */
  rejectionReason?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

// ==========================================
// WEBSITE CONTACT & REGISTRATION EMAIL TYPES
// ==========================================

/**
 * Contact form notification email data
 * Sent to the driving school admin when someone submits the contact form
 */
export interface ContactFormNotificationEmailData {
  /** Sender's name */
  name: string;
  /** Sender's email */
  email: string;
  /** Sender's phone (optional) */
  phone?: string | null;
  /** Contact subject (optional) */
  subject?: string | null;
  /** Contact message */
  message: string;
  /** Branch name (optional) */
  branchName?: string | null;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Registration lead confirmation email data
 * Sent to the applicant after they submit the registration form
 */
export interface RegistrationLeadConfirmationEmailData {
  /** Applicant's first name */
  firstName: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Registration lead admin notification email data
 * Sent to the admin when a new registration comes in
 */
export interface RegistrationLeadAdminNotificationEmailData {
  /** Applicant's first name */
  firstName: string;
  /** Applicant's last name */
  lastName: string;
  /** Applicant's email */
  email: string;
  /** Applicant's phone */
  phone: string;
  /** Applicant's birthday (formatted, optional) */
  birthday?: string | null;
  /** Applicant's full address (optional) */
  address?: string | null;
  /** Driver's license class name (optional) */
  className?: string | null;
  /** Branch name (optional) */
  branchName?: string | null;
  /** Applicant's message (optional) */
  message?: string | null;
  /** Admin dashboard URL for reviewing the lead */
  adminDashboardUrl?: string;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Registration payment link email data
 * Sent to the applicant after admin approves and provides a Stripe payment link
 */
export interface RegistrationPaymentLinkEmailData {
  /** Applicant's first name */
  firstName: string;
  /** Stripe payment link URL */
  paymentLinkUrl: string;
  /** Driver's license class name (optional) */
  className?: string | null;
  /** Branch name (optional) */
  branchName?: string | null;
  /** Language for localized content */
  language?: "de" | "en";
}

/**
 * Registration lead rejection email data
 * Sent to the applicant when admin rejects the registration
 */
export interface RegistrationLeadRejectionEmailData {
  /** Applicant's first name */
  firstName: string;
  /** Rejection reason (optional) */
  rejectionReason?: string | null;
  /** Language for localized content */
  language?: "de" | "en";
}
