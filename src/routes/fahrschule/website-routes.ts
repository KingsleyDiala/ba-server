import express from "express";
import fileUpload from "express-fileupload";
import { authenticateAccount, requireRoles } from "@/middleware/account-auth-middleware.js";
import { validateBody } from "@/middleware/validators/zod-validation.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import {
  registrationUploadLimiter,
  contactFormLimiter,
  publicRegistrationLimiter,
  publicReadLimiter,
} from "@/middleware/rateLimiterMiddlware.js";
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
  createTeamMemberSchema,
  updateTeamMemberSchema,
  createSuccessStorySchema,
  updateSuccessStorySchema,
  createTheoryCourseSchema,
  updateTheoryCourseSchema,
  createKompaktkursSchema,
  updateKompaktkursSchema,
  createCarouselSlideSchema,
  updateCarouselSlideSchema,
  reorderCarouselSlidesSchema,
} from "@/middleware/validators/fahrschule/website-validators.js";
import {
  // Public
  getPublicContent,
  getPublicFaqs,
  getPublicTestimonials,
  getPublicLegalPage,
  getPublicCourses,
  getPublicCourseDetail,
  getPublicInstructors,
  getPublicBranches,
  getPublicBranch,
  getPublicSettings,
  submitPublicContactForm,
  submitPublicRegistration,
  uploadRegistrationDocument,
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
  // Public - Team Members
  getPublicTeamMembers,
  // Admin - Team Members
  getAdminTeamMembers,
  createAdminTeamMember,
  updateAdminTeamMember,
  deleteAdminTeamMember,
  // Public - Success Stories
  getPublicSuccessStories,
  // Admin - Success Stories
  getAdminSuccessStories,
  createAdminSuccessStory,
  updateAdminSuccessStory,
  deleteAdminSuccessStory,
  // Public - Theory Calendar
  getPublicTheoryCalendar,
  getPublicTheoryCourses,
  getPublicTheoryCourseSchedule,
  getPublicTheoryTopics,
  // Admin - Theory Courses
  getAdminTheoryCourses,
  createAdminTheoryCourse,
  updateAdminTheoryCourse,
  deleteAdminTheoryCourse,
  // Admin - Kompaktkurse
  getAdminKompaktkurse,
  createAdminKompaktkurs,
  updateAdminKompaktkurs,
  deleteAdminKompaktkurs,
  // Public - Carousel
  getPublicCarouselSlides,
  // Admin - Carousel
  getAdminCarouselSlides,
  getAdminCarouselSlide,
  createAdminCarouselSlide,
  updateAdminCarouselSlide,
  deleteAdminCarouselSlide,
  reorderAdminCarouselSlides,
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
router.get("/public/courses/:name", publicReadLimiter, getPublicCourseDetail);
router.get("/public/instructors", getPublicInstructors);
router.get("/public/branches", getPublicBranches);
router.get("/public/branches/:slug", getPublicBranch);
router.get("/public/team-members", getPublicTeamMembers);
router.get("/public/success-stories", getPublicSuccessStories);
router.get("/public/theory-calendar", getPublicTheoryCalendar);
router.get("/public/theory-courses", getPublicTheoryCourses);
router.get("/public/theory-courses/:id/schedule", getPublicTheoryCourseSchedule);
router.get("/public/theory-topics", getPublicTheoryTopics);
router.get("/public/carousel-slides/:language", getPublicCarouselSlides);
router.get("/public/settings", getPublicSettings);

router.post(
  "/public/contact",
  contactFormLimiter,
  validateBody(contactFormSchema),
  submitPublicContactForm
);

router.post(
  "/public/register/upload",
  registrationUploadLimiter,
  fileUpload({ limits: { fileSize: 10 * 1024 * 1024 } }),
  uploadRegistrationDocument
);

router.post(
  "/public/register",
  publicRegistrationLimiter,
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
  auditLogMiddleware("WebsiteContentBlock"),
  upsertAdminContent
);

// POST alias for content upsert (proxy compatibility)
router.post(
  "/content/upsert",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(upsertContentBlockSchema),
  auditLogMiddleware("WebsiteContentBlock"),
  upsertAdminContent
);

router.post(
  "/content/:id/publish",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteContentBlock"),
  publishAdminContent
);

router.post(
  "/content/:id/unpublish",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteContentBlock"),
  unpublishAdminContent
);

router.delete(
  "/content/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteContentBlock"),
  deleteAdminContent
);

// --- FAQs ---
router.get("/faqs", authenticateAccount, requireRoles(manageWebsiteRoles), getAdminFaqs);

router.post(
  "/faqs",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(createFaqSchema),
  auditLogMiddleware("WebsiteFaq"),
  createAdminFaq
);

router.put(
  "/faqs/reorder",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(reorderFaqsSchema),
  auditLogMiddleware("WebsiteFaq"),
  reorderAdminFaqs
);

router.put(
  "/faqs/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(updateFaqSchema),
  auditLogMiddleware("WebsiteFaq"),
  updateAdminFaq
);

router.delete(
  "/faqs/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteFaq"),
  deleteAdminFaq
);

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
  auditLogMiddleware("WebsiteTestimonial"),
  createAdminTestimonial
);

router.put(
  "/testimonials/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(updateTestimonialSchema),
  auditLogMiddleware("WebsiteTestimonial"),
  updateAdminTestimonial
);

router.delete(
  "/testimonials/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteTestimonial"),
  deleteAdminTestimonial
);

// --- Legal Pages ---
router.get("/legal", authenticateAccount, requireRoles(manageWebsiteRoles), getAdminLegalPages);

router.put(
  "/legal",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(upsertLegalPageSchema),
  auditLogMiddleware("WebsiteLegalPage"),
  upsertAdminLegalPage
);

// Also accept POST for upsert (proxy compatibility)
router.post(
  "/legal",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(upsertLegalPageSchema),
  auditLogMiddleware("WebsiteLegalPage"),
  upsertAdminLegalPage
);

router.post(
  "/legal/:id/publish",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteLegalPage"),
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
  auditLogMiddleware("RegistrationLead"),
  reviewAdminLead
);

router.post(
  "/leads/:id/payment-link",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(sendPaymentLinkSchema),
  auditLogMiddleware("RegistrationLead"),
  sendAdminPaymentLink
);

router.post(
  "/leads/:id/mark-paid",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("RegistrationLead"),
  markAdminLeadPaid
);

router.post(
  "/leads/:id/create-student",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("RegistrationLead"),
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
  auditLogMiddleware("ContactFormSubmission"),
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
  auditLogMiddleware("WebsiteSettings"),
  updateAdminWebsiteSettings
);

// --- Team Members ---
router.get(
  "/team-members",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  getAdminTeamMembers
);

router.post(
  "/team-members",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(createTeamMemberSchema),
  auditLogMiddleware("WebsiteTeamMember"),
  createAdminTeamMember
);

router.put(
  "/team-members/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(updateTeamMemberSchema),
  auditLogMiddleware("WebsiteTeamMember"),
  updateAdminTeamMember
);

router.delete(
  "/team-members/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteTeamMember"),
  deleteAdminTeamMember
);

// --- Success Stories ---
router.get(
  "/success-stories",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  getAdminSuccessStories
);

router.post(
  "/success-stories",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(createSuccessStorySchema),
  auditLogMiddleware("WebsiteSuccessStory"),
  createAdminSuccessStory
);

router.put(
  "/success-stories/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(updateSuccessStorySchema),
  auditLogMiddleware("WebsiteSuccessStory"),
  updateAdminSuccessStory
);

router.delete(
  "/success-stories/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteSuccessStory"),
  deleteAdminSuccessStory
);

// --- Theory Courses (Regular) ---
router.get(
  "/theory-courses",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  getAdminTheoryCourses
);

router.post(
  "/theory-courses",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(createTheoryCourseSchema),
  auditLogMiddleware("WebsiteTheoryCourse"),
  createAdminTheoryCourse
);

router.put(
  "/theory-courses/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(updateTheoryCourseSchema),
  auditLogMiddleware("WebsiteTheoryCourse"),
  updateAdminTheoryCourse
);

router.delete(
  "/theory-courses/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteTheoryCourse"),
  deleteAdminTheoryCourse
);

// --- Kompaktkurse ---
router.get(
  "/kompaktkurse",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  getAdminKompaktkurse
);

router.post(
  "/kompaktkurse",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(createKompaktkursSchema),
  auditLogMiddleware("WebsiteTheoryKompaktkurs"),
  createAdminKompaktkurs
);

router.put(
  "/kompaktkurse/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(updateKompaktkursSchema),
  auditLogMiddleware("WebsiteTheoryKompaktkurs"),
  updateAdminKompaktkurs
);

router.delete(
  "/kompaktkurse/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteTheoryKompaktkurs"),
  deleteAdminKompaktkurs
);

// ============================================================
// Carousel Slides — Admin CRUD
// ============================================================

router.get(
  "/carousel-slides",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  getAdminCarouselSlides
);

router.get(
  "/carousel-slides/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  getAdminCarouselSlide
);

router.post(
  "/carousel-slides",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(createCarouselSlideSchema),
  auditLogMiddleware("WebsiteCarouselSlide"),
  createAdminCarouselSlide
);

router.put(
  "/carousel-slides/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(updateCarouselSlideSchema),
  auditLogMiddleware("WebsiteCarouselSlide"),
  updateAdminCarouselSlide
);

router.delete(
  "/carousel-slides/:id",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  auditLogMiddleware("WebsiteCarouselSlide"),
  deleteAdminCarouselSlide
);

router.put(
  "/carousel-slides-reorder",
  authenticateAccount,
  requireRoles(manageWebsiteRoles),
  validateBody(reorderCarouselSlidesSchema),
  auditLogMiddleware("WebsiteCarouselSlide"),
  reorderAdminCarouselSlides
);

export default router;
