import express from "express";
import { authenticateAccount, requireRoles } from "@/middleware/account-auth-middleware.js";
import { validateBody } from "@/middleware/validators/zod-validation.js";
import {
  upsertContentBlockSchema,
  createFaqSchema,
  updateFaqSchema,
  reorderFaqsSchema,
  createTestimonialSchema,
  updateTestimonialSchema,
  upsertLegalPageSchema,
  contactFormSchema,
  createRegistrationLeadSchema,
  reviewLeadSchema,
  sendPaymentLinkSchema,
  updateWebsiteSettingsSchema,
} from "@/middleware/validators/fahrschule/website-validators.js";
import {
  // Public
  getPublicContent,
  getPublicFaqs,
  getPublicTestimonials,
  getPublicLegalPage,
  getPublicCourses,
  getPublicInstructors,
  getPublicBranches,
  getPublicBranch,
  getPublicSettings,
  submitPublicContactForm,
  submitPublicRegistration,
  // Admin - Content
  getAdminContent,
  upsertAdminContent,
  publishAdminContent,
  unpublishAdminContent,
  deleteAdminContent,
  // Admin - FAQs
  getAdminFaqs,
  createAdminFaq,
  updateAdminFaq,
  deleteAdminFaq,
  reorderAdminFaqs,
  // Admin - Testimonials
  getAdminTestimonials,
  createAdminTestimonial,
  updateAdminTestimonial,
  deleteAdminTestimonial,
  // Admin - Legal
  getAdminLegalPages,
  upsertAdminLegalPage,
  publishAdminLegalPage,
  // Admin - Leads
  getAdminLeads,
  getAdminLead,
  reviewAdminLead,
  sendAdminPaymentLink,
  markAdminLeadPaid,
  createStudentFromAdminLead,
  // Admin - Contact
  getAdminContactSubmissions,
  markAdminSubmissionRead,
  // Admin - Settings
  getAdminWebsiteSettings,
  updateAdminWebsiteSettings,
} from "@/controllers/fahrschule/website-controller.js";

const router = express.Router();

const manageWebsiteRoles = ["ADMIN", "SUPER_ADMIN", "OWNER"];

// ============================================================
// PUBLIC ENDPOINTS (no auth, rate-limited at server.ts level)
// ============================================================

router.get("/public/content/:page/:language", getPublicContent);
router.get("/public/faqs/:language", getPublicFaqs);
router.get("/public/testimonials/:language", getPublicTestimonials);
router.get("/public/legal/:slug/:language", getPublicLegalPage);
router.get("/public/courses", getPublicCourses);
router.get("/public/instructors", getPublicInstructors);
router.get("/public/branches", getPublicBranches);
router.get("/public/branches/:slug", getPublicBranch);
router.get("/public/settings", getPublicSettings);

router.post("/public/contact", validateBody(contactFormSchema), submitPublicContactForm);

router.post(
  "/public/register",
  validateBody(createRegistrationLeadSchema),
  submitPublicRegistration
);

// ============================================================
// ADMIN ENDPOINTS (authenticated + role check)
// ============================================================

// --- Content Blocks ---
router.get(
  "/content/:page/:language",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  getAdminContent
);

router.put(
  "/content",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(upsertContentBlockSchema),
  upsertAdminContent
);

router.post(
  "/content/:id/publish",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  publishAdminContent
);

router.post(
  "/content/:id/unpublish",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  unpublishAdminContent
);

router.delete(
  "/content/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  deleteAdminContent
);

// --- FAQs ---
router.get("/faqs", authenticateAccount, requireRoles(manageWebsiteRoles), getAdminFaqs);

router.post(
  "/faqs",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(createFaqSchema),
  createAdminFaq
);

router.put(
  "/faqs/reorder",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(reorderFaqsSchema),
  reorderAdminFaqs
);

router.put(
  "/faqs/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(updateFaqSchema),
  updateAdminFaq
);

router.delete("/faqs/:id", authenticateAccount, requireRoles(manageWebsiteRoles), deleteAdminFaq);

// --- Testimonials ---
router.get(
  "/testimonials",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  getAdminTestimonials
);

router.post(
  "/testimonials",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(createTestimonialSchema),
  createAdminTestimonial
);

router.put(
  "/testimonials/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(updateTestimonialSchema),
  updateAdminTestimonial
);

router.delete(
  "/testimonials/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  deleteAdminTestimonial
);

// --- Legal Pages ---
router.get("/legal", authenticateAccount, requireRoles(manageWebsiteRoles), getAdminLegalPages);

router.put(
  "/legal",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(upsertLegalPageSchema),
  upsertAdminLegalPage
);

router.post(
  "/legal/:id/publish",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  publishAdminLegalPage
);

// --- Registration Leads ---
router.get("/leads", authenticateAccount, requireRoles(manageWebsiteRoles), getAdminLeads);

router.get("/leads/:id", authenticateAccount, requireRoles(manageWebsiteRoles), getAdminLead);

router.put(
  "/leads/:id/review",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(reviewLeadSchema),
  reviewAdminLead
);

router.post(
  "/leads/:id/payment-link",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(sendPaymentLinkSchema),
  sendAdminPaymentLink
);

router.post(
  "/leads/:id/mark-paid",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  markAdminLeadPaid
);

router.post(
  "/leads/:id/create-student",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  createStudentFromAdminLead
);

// --- Contact Submissions ---
router.get(
  "/contact-submissions",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  getAdminContactSubmissions
);

router.put(
  "/contact-submissions/:id/read",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  markAdminSubmissionRead
);

// --- Website Settings ---
router.get(
  "/settings",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  getAdminWebsiteSettings
);

router.put(
  "/settings",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(updateWebsiteSettingsSchema),
  updateAdminWebsiteSettings
);

export default router;
