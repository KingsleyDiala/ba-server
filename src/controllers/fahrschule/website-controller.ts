import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import path from "path";
import { UploadedFile } from "express-fileupload";
import { v4 as uuidv4 } from "uuid";
import {
  getLanguageFromReq,
  createResponseMessages,
  createTranslationHelpers,
} from "@/utils/response-translation-helper.js";

// Content
import {
  getPublishedContentBlocks,
  getAllContentBlocks,
  upsertContentBlock,
  publishContentBlock,
  unpublishContentBlock,
  deleteContentBlock,
} from "@/services/db/fahrschule/website-content-service.js";

// FAQs
import {
  getPublishedFaqs,
  getAllFaqs,
  createFaq,
  updateFaq,
  deleteFaq,
  reorderFaqs,
} from "@/services/db/fahrschule/website-faq-service.js";

// Testimonials
import {
  getActiveTestimonials,
  getAllTestimonials,
  createTestimonial,
  updateTestimonial,
  deleteTestimonial,
} from "@/services/db/fahrschule/website-testimonial-service.js";

// Team Members
import {
  getActiveTeamMembers,
  getAllTeamMembers,
  createTeamMember,
  updateTeamMember,
  deleteTeamMember,
} from "@/services/db/fahrschule/website-team-member-service.js";

// Legal Pages
import {
  getPublishedLegalPage,
  getAllLegalPages,
  upsertLegalPage,
  publishLegalPage,
} from "@/services/db/fahrschule/website-legal-service.js";

// Contact Form
import {
  submitContactForm,
  getContactRecipientEmail,
  getAllSubmissions,
  markSubmissionAsRead,
} from "@/services/db/fahrschule/contact-form-service.js";

// Registration Leads
import {
  createRegistrationLead,
  addDocumentToLead,
  getAllLeads,
  getLead,
  reviewLead,
  sendPaymentLink,
  markPaymentCompleted,
  createStudentFromLead,
} from "@/services/db/fahrschule/registration-lead-service.js";
import { uploadFileService } from "@/services/db/fahrschule/file-upload-service.js";
import i18next from "@/config/i18n.js";

// Success Stories
import {
  getActiveSuccessStories,
  getAllSuccessStories,
  createSuccessStory,
  updateSuccessStory,
  deleteSuccessStory,
} from "@/services/db/fahrschule/website-success-story-service.js";

// Theory Courses
import {
  getAllCourses,
  createCourse,
  updateCourse,
  deleteCourse,
  getAllKompaktkurse,
  createKompaktkurs,
  updateKompaktkurs,
  deleteKompaktkurs,
  generatePublicCalendar,
  getPublicCourseList,
  generateCourseSchedule,
} from "@/services/db/fahrschule/website-theory-course-service.js";

// Theory Topics (law-fixed constants)
import { CLASS_B_CYCLE, CLASS_REQUIREMENTS } from "@/utils/theory-topics.js";

// Carousel Slides
import {
  getActiveSlides,
  getAllSlides,
  getSlide,
  createSlide,
  updateSlide,
  deleteSlide,
  reorderSlides,
} from "@/services/db/fahrschule/website-carousel-service.js";

// Website Settings
import {
  getWebsiteSettings,
  updateWebsiteSettings,
} from "@/services/db/fahrschule/website-settings-service.js";

// Company Settings (for social media links)
import { getCompanySettings } from "@/services/db/fahrschule/companySettings.js";

// Prisma for public data queries
import prisma from "@/prismaClient.js";

// Email templates & service
import { getEmailCompanyData, sendEmail } from "@/templates/email/email-service.js";
import {
  contactFormNotificationEmail,
  contactFormNotificationEmailPlainText,
} from "@/templates/email/contact-form-notification.js";
import {
  registrationLeadConfirmationEmail,
  registrationLeadConfirmationEmailPlainText,
} from "@/templates/email/registration-lead-confirmation.js";
import {
  registrationLeadAdminNotificationEmail,
  registrationLeadAdminNotificationEmailPlainText,
} from "@/templates/email/registration-lead-admin-notification.js";
import {
  registrationPaymentLinkEmail,
  registrationPaymentLinkEmailPlainText,
} from "@/templates/email/registration-payment-link.js";
import {
  registrationLeadRejectionEmail,
  registrationLeadRejectionEmailPlainText,
} from "@/templates/email/registration-lead-rejection.js";
import { env } from "@/config/env.js";
import { logger } from "@/utils/logger.js";

// ============================================================
// PUBLIC ENDPOINTS (no auth)
// ============================================================

// GET /website/public/content/:page/:language
export const getPublicContent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { page, language } = req.params;
    const blocks = await getPublishedContentBlocks(page, language);
    res.status(200).json({ data: blocks });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/faqs/:language
export const getPublicFaqs: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { language } = req.params;
    const category = req.query.category as string | undefined;
    const faqs = await getPublishedFaqs(language, category);
    res.status(200).json({ data: faqs });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/testimonials/:language
export const getPublicTestimonials: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { language } = req.params;
    const testimonials = await getActiveTestimonials(language);
    res.status(200).json({ data: testimonials });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/legal/:slug/:language
export const getPublicLegalPage: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { slug, language } = req.params;
    const page = await getPublishedLegalPage(slug, language);
    res.status(200).json({ data: page });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/courses
export const getPublicCourses: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const classes = await prisma.class.findMany({
      where: { deleted_at: null, is_active: true },
      include: {
        price_list_item: {
          where: { deleted_at: null },
          include: {
            price_list: {
              select: { id: true, name: true, is_standard: true },
            },
          },
        },
      },
      orderBy: { name: "asc" },
      take: 100,
    });

    // Group by category and only include standard price list items
    const coursesWithPricing = classes.map(cls => ({
      id: cls.id,
      name: cls.name,
      description: cls.description,
      category: cls.category,
      price_items: cls.price_list_item.filter(item => item.price_list?.is_standard),
    }));

    res.status(200).json({ data: coursesWithPricing });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/courses/:name
export const getPublicCourseDetail: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { name } = req.params;

    const cls = await prisma.class.findFirst({
      where: { name, deleted_at: null, is_active: true },
      include: {
        price_list_item: {
          where: { deleted_at: null },
          include: {
            price_list: {
              select: { id: true, name: true, is_standard: true },
            },
            entry_type: {
              select: { id: true, name: true, name_en: true, description: true, category: true },
            },
          },
        },
        training_details: {
          where: { deleted_at: null },
          select: {
            type: true,
            mandatory_hours: true,
            mins_per_hour: true,
            grundstoff_hours: true,
            zusatzstoff_hours: true,
          },
        },
      },
    });

    if (!cls) {
      const language = getLanguageFromReq(req);
      const { tError } = createTranslationHelpers(language);
      res.status(404).json({ message: tError("general.resource_not_found") });
      return;
    }

    const result = {
      id: cls.id,
      name: cls.name,
      description: cls.description,
      category: cls.category,
      price_items: cls.price_list_item.filter(item => item.price_list?.is_standard),
      training_hours: cls.training_details,
    };

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/instructors
export const getPublicInstructors: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const instructors = await prisma.drivingInstructor.findMany({
      where: {
        deleted_at: null,
        status: "ACTIVE",
        website_visible: true,
      },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        website_visible: true,
        website_bio: true,
        website_languages: true,
        languages: true,
        training_classes: true,
        image: {
          select: { id: true, url: true },
        },
        branches: {
          select: { id: true, name: true },
        },
      },
      orderBy: { first_name: "asc" },
      take: 50,
    });

    res.status(200).json({ data: instructors });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/branches
export const getPublicBranches: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const branches = await prisma.branch.findMany({
      where: {
        is_active: true,
        deleted_at: null,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        address: true,
        city: true,
        postcode: true,
        country: true,
        email: true,
        phone: true,

        opening_hours_weekday: true,
        opening_hours_saturday: true,
        opening_hours_sunday: true,
        opening_hours: true,
        latitude: true,
        longitude: true,
        is_main: true,
      },
      orderBy: [{ is_main: "desc" }, { name: "asc" }],
      take: 50,
    });

    res.status(200).json({ data: branches });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/branches/:slug
export const getPublicBranch: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { slug } = req.params;
    const branch = await prisma.branch.findFirst({
      where: {
        slug,
        is_active: true,
        deleted_at: null,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        address: true,
        city: true,
        postcode: true,
        country: true,
        email: true,
        phone: true,

        opening_hours_weekday: true,
        opening_hours_saturday: true,
        opening_hours_sunday: true,
        opening_hours: true,
        latitude: true,
        longitude: true,
        is_main: true,
        instructors: {
          where: { deleted_at: null, status: "ACTIVE" },
          select: {
            id: true,
            first_name: true,
            last_name: true,
            website_bio: true,
            website_languages: true,
            languages: true,
            training_classes: true,
            image: { select: { id: true, url: true } },
          },
        },
      },
    });

    res.status(200).json({ data: branch });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/team-members
export const getPublicTeamMembers: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const section = req.query.section as string | undefined;
    const members = await getActiveTeamMembers(section);
    res.status(200).json({ data: members });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/success-stories
export const getPublicSuccessStories: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const stories = await getActiveSuccessStories();
    res.status(200).json({ data: stories });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/theory-calendar
export const getPublicTheoryCalendar: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const weeks = Math.min(Math.max(Number(req.query.weeks) || 4, 1), 12);
    const calendar = await generatePublicCalendar(weeks);
    res.status(200).json({ data: calendar });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/theory-courses — list active courses with next session info
export const getPublicTheoryCourses: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const courses = await getPublicCourseList();
    res.status(200).json({ data: courses });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/theory-courses/:id/schedule — full schedule for one course
export const getPublicTheoryCourseSchedule: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const includeNextCycle = req.query.next === "true";
      const schedule = await generateCourseSchedule(id, includeNextCycle);
      res.status(200).json({ data: schedule });
    } catch (error) {
      next(error);
    }
  }
);

// GET /website/public/theory-topics
export const getPublicTheoryTopics: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    res.status(200).json({
      data: {
        topics: CLASS_B_CYCLE,
        requirements: CLASS_REQUIREMENTS,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/settings
export const getPublicSettings: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const [settings, companySettings] = await Promise.all([
      getWebsiteSettings(),
      getCompanySettings(),
    ]);

    // Only return public-safe fields
    res.status(200).json({
      data: {
        whatsapp_number: settings.whatsapp_number,
        whatsapp_message: settings.whatsapp_message,
        whatsapp_enabled: settings.whatsapp_enabled,
        ga4_measurement_id: settings.ga4_measurement_id,
        default_contact_phone: settings.default_contact_phone,
        default_contact_email: settings.default_contact_email,
        meta_title_suffix: settings.meta_title_suffix,
        // Office hours
        office_hours_weekday: settings.office_hours_weekday,
        office_hours_saturday: settings.office_hours_saturday,
        office_hours_sunday: settings.office_hours_sunday,
        // Department contact details
        registration_phone: settings.registration_phone,
        registration_email: settings.registration_email,
        billing_phone: settings.billing_phone,
        billing_email: settings.billing_email,
        general_phone: settings.general_phone,
        general_email: settings.general_email,
        // Social media links from company settings
        facebook_url: companySettings.facebook_url,
        instagram_url: companySettings.instagram_url,
        twitter_url: companySettings.twitter_url,
        linkedin_url: companySettings.linkedin_url,
        youtube_url: companySettings.youtube_url,
        tiktok_url: companySettings.tiktok_url,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/carousel-slides/:language
export const getPublicCarouselSlides: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { language } = req.params;
    const slides = await getActiveSlides(language || "de");
    res.status(200).json({ data: slides });
  } catch (error) {
    next(error);
  }
});

// POST /website/public/contact
export const submitPublicContactForm: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const submission = await submitContactForm({
      ...req.body,
      ip_address: req.ip,
    });

    // Send contact form notification email to admin
    try {
      const recipientEmail = await getContactRecipientEmail(req.body.branch_id);
      if (recipientEmail) {
        const companyData = await getEmailCompanyData();

        // Resolve branch name if branch_id is provided
        let branchName: string | null = null;
        if (req.body.branch_id) {
          const branch = await prisma.branch.findUnique({
            where: { id: req.body.branch_id },
            select: { name: true },
          });
          branchName = branch?.name ?? null;
        }

        const emailData = {
          name: req.body.name,
          email: req.body.email,
          phone: req.body.phone ?? null,
          subject: req.body.subject
            ? i18next.t(`website:contact_subjects.${req.body.subject}`, {
                lng: "de",
                defaultValue: req.body.subject,
              })
            : null,
          message: req.body.message,
          branchName,
        };

        const html = contactFormNotificationEmail(emailData, companyData);
        const text = contactFormNotificationEmailPlainText(emailData, companyData);

        await sendEmail({
          to: recipientEmail,
          subject: `Neue Kontaktanfrage von ${req.body.name}`,
          html,
          text,
        });
      }
    } catch (emailError) {
      logger.error("Failed to send contact form notification email", emailError as Error);
    }

    res.status(201).json({
      data: { id: submission.id },
      message: rm.general.dataSaved(),
    });
  } catch (error) {
    next(error);
  }
});

// POST /website/public/register/upload
export const uploadRegistrationDocument: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { tError } = createTranslationHelpers(language);

    if (!req.files || !req.files.file) {
      res.status(400).json({ message: tError("file.no_file_uploaded") });
      return;
    }

    const file = req.files.file as UploadedFile;

    // Validate file type
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "image/heif",
      "application/pdf",
    ];
    if (!allowedTypes.includes(file.mimetype)) {
      res.status(400).json({ message: tError("file.invalid_file_type") });
      return;
    }

    // Validate file size (10MB max)
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      res.status(400).json({ message: tError("file.file_too_large") });
      return;
    }

    // Use UUID-based filename to prevent path traversal
    const safeFileName = `registration-leads/${uuidv4()}${path.extname(file.name)}`;

    const { fileRecord } = await uploadFileService({
      file: {
        name: safeFileName,
        data: file.data,
        mimetype: file.mimetype,
        size: file.size,
      },
    });

    res.status(201).json({
      data: {
        file_id: fileRecord.id,
        url: fileRecord.url,
        original_name: file.name,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /website/public/register
export const submitPublicRegistration: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { document_ids, ...leadData } = req.body;

    const lead = await createRegistrationLead({
      ...leadData,
      ip_address: req.ip,
    });

    // Link uploaded documents to the lead
    if (document_ids) {
      const docLabels: Record<string, string> = {
        id_card: "Personalausweis / Reisepass",
        eye_test: "Sehtest",
        first_aid: "Erste-Hilfe-Bescheinigung",
        biometric_photo: "Biometrisches Passfoto",
        current_license: "Aktueller Führerschein",
        medical_exam: "Ärztliche Untersuchung",
        group2_eye_test: "Augenärztliches Gutachten (Gruppe 2)",
        training_record: "Ausbildungsnachweis",
      };

      await Promise.all(
        Object.entries(document_ids)
          .filter(([, fileId]) => fileId !== null && fileId !== undefined && fileId !== "")
          .map(([key, fileId]) =>
            addDocumentToLead(lead.id, fileId as string, docLabels[key] || key)
          )
      );
    }

    // Send emails asynchronously (don't block the response)
    try {
      const companyData = await getEmailCompanyData();

      // Resolve class and branch names if IDs are provided
      let className: string | null = null;
      let branchName: string | null = null;

      if (req.body.class_id) {
        const cls = await prisma.class.findUnique({
          where: { id: req.body.class_id },
          select: { name: true },
        });
        className = cls?.name ?? null;
      }
      if (req.body.branch_id) {
        const branch = await prisma.branch.findUnique({
          where: { id: req.body.branch_id },
          select: { name: true },
        });
        branchName = branch?.name ?? null;
      }

      // 1. Send confirmation email to applicant
      const confirmationHtml = registrationLeadConfirmationEmail(
        { firstName: req.body.first_name },
        companyData
      );
      const confirmationText = registrationLeadConfirmationEmailPlainText(
        { firstName: req.body.first_name },
        companyData
      );

      await sendEmail({
        to: req.body.email,
        subject: `Deine Anmeldung bei ${companyData.companyName}`,
        html: confirmationHtml,
        text: confirmationText,
      });

      // 2. Send notification email to admin
      const adminEmail = companyData.companyEmail;
      if (adminEmail) {
        // Build the full address if available
        const addressParts = [req.body.address, req.body.postcode, req.body.city]
          .filter(Boolean)
          .join(", ");

        const adminDashboardUrl = `${env.CLIENT_URL}/website/leads`;

        const adminHtml = registrationLeadAdminNotificationEmail(
          {
            firstName: req.body.first_name,
            lastName: req.body.last_name,
            email: req.body.email,
            phone: req.body.phone,
            birthday: req.body.birthday ?? null,
            address: addressParts || null,
            className,
            branchName,
            message: req.body.message ?? null,
            adminDashboardUrl,
          },
          companyData
        );
        const adminText = registrationLeadAdminNotificationEmailPlainText(
          {
            firstName: req.body.first_name,
            lastName: req.body.last_name,
            email: req.body.email,
            phone: req.body.phone,
            birthday: req.body.birthday ?? null,
            address: addressParts || null,
            className,
            branchName,
            message: req.body.message ?? null,
            adminDashboardUrl,
          },
          companyData
        );

        await sendEmail({
          to: adminEmail,
          subject: `Neue Online-Anmeldung: ${req.body.first_name} ${req.body.last_name}`,
          html: adminHtml,
          text: adminText,
        });
      }
    } catch (emailError) {
      logger.error("Failed to send registration emails", emailError as Error);
    }

    res.status(201).json({
      data: { id: lead.id },
      message: rm.general.dataSaved(),
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================
// ADMIN ENDPOINTS (authenticated, MANAGE_WEBSITE permission)
// ============================================================

// --- Content Blocks ---

// GET /website/content/:page/:language
export const getAdminContent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { page, language } = req.params;
    const blocks = await getAllContentBlocks(page, language);
    res.status(200).json({ data: blocks });
  } catch (error) {
    next(error);
  }
});

// PUT /website/content
export const upsertAdminContent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const block = await upsertContentBlock(req.body);
    res.status(200).json({ data: block, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// POST /website/content/:id/publish
export const publishAdminContent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const block = await publishContentBlock(req.params.id);
    res.status(200).json({ data: block, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// POST /website/content/:id/unpublish
export const unpublishAdminContent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const block = await unpublishContentBlock(req.params.id);
    res.status(200).json({ data: block, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// DELETE /website/content/:id
export const deleteAdminContent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    await deleteContentBlock(req.params.id);
    res.status(200).json({ message: rm.general.dataDeleted() });
  } catch (error) {
    next(error);
  }
});

// --- FAQs ---

// GET /website/faqs
export const getAdminFaqs: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const filters = {
      language: req.query.language as string | undefined,
      category: req.query.category as string | undefined,
    };
    const faqs = await getAllFaqs(filters);
    res.status(200).json({ data: faqs });
  } catch (error) {
    next(error);
  }
});

// POST /website/faqs
export const createAdminFaq: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const faq = await createFaq(req.body);
    res.status(201).json({ data: faq, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// PUT /website/faqs/:id
export const updateAdminFaq: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const faq = await updateFaq(req.params.id, req.body);
    res.status(200).json({ data: faq, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// DELETE /website/faqs/:id
export const deleteAdminFaq: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    await deleteFaq(req.params.id);
    res.status(200).json({ message: rm.general.dataDeleted() });
  } catch (error) {
    next(error);
  }
});

// PUT /website/faqs/reorder
export const reorderAdminFaqs: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    await reorderFaqs(req.body.ids);
    res.status(200).json({ message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// --- Testimonials ---

// GET /website/testimonials
export const getAdminTestimonials: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const filters = { language: req.query.language as string | undefined };
    const testimonials = await getAllTestimonials(filters);
    res.status(200).json({ data: testimonials });
  } catch (error) {
    next(error);
  }
});

// POST /website/testimonials
export const createAdminTestimonial: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const testimonial = await createTestimonial(req.body);
    res.status(201).json({ data: testimonial, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// PUT /website/testimonials/:id
export const updateAdminTestimonial: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const testimonial = await updateTestimonial(req.params.id, req.body);
    res.status(200).json({ data: testimonial, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// DELETE /website/testimonials/:id
export const deleteAdminTestimonial: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    await deleteTestimonial(req.params.id);
    res.status(200).json({ message: rm.general.dataDeleted() });
  } catch (error) {
    next(error);
  }
});

// --- Legal Pages ---

// GET /website/legal
export const getAdminLegalPages: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const pages = await getAllLegalPages();
    res.status(200).json({ data: pages });
  } catch (error) {
    next(error);
  }
});

// PUT /website/legal
export const upsertAdminLegalPage: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const page = await upsertLegalPage(req.body);
    res.status(200).json({ data: page, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// POST /website/legal/:id/publish
export const publishAdminLegalPage: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const page = await publishLegalPage(req.params.id);
    res.status(200).json({ data: page, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// --- Registration Leads ---

// GET /website/leads
export const getAdminLeads: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const toArray = (val: unknown): string[] | undefined => {
      if (!val) return undefined;
      if (Array.isArray(val)) return val as string[];
      return [val as string];
    };

    // Validate date params — only pass valid ISO dates to the service
    const rawFrom = req.query.created_at_from as string | undefined;
    const rawTo = req.query.created_at_to as string | undefined;
    const created_at_from = rawFrom && !isNaN(Date.parse(rawFrom)) ? rawFrom : undefined;
    const created_at_to = rawTo && !isNaN(Date.parse(rawTo)) ? rawTo : undefined;

    const filters = {
      status: req.query.status as string | undefined,
      search: req.query.search as string | undefined,
      branch_id: toArray(req.query.branch_id),
      class_id: toArray(req.query.class_id),
      issue_type: toArray(req.query.issue_type),
      created_at_from,
      created_at_to,
      has_documents:
        req.query.has_documents === "true"
          ? true
          : req.query.has_documents === "false"
            ? false
            : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
    };
    const result = await getAllLeads(filters);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
});

// GET /website/leads/:id
export const getAdminLead: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const lead = await getLead(req.params.id);
    res.status(200).json({ data: lead });
  } catch (error) {
    next(error);
  }
});

// PUT /website/leads/:id/review
export const reviewAdminLead: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const accountId = (req as any).account?.id;

    const lead = await reviewLead(req.params.id, {
      status: req.body.status,
      reviewed_by: accountId,
      rejection_reason: req.body.rejection_reason,
    });

    // Send rejection email if status is REJECTED
    if (req.body.status === "REJECTED") {
      try {
        const companyData = await getEmailCompanyData();

        const emailData = {
          firstName: lead.first_name,
          rejectionReason: req.body.rejection_reason ?? null,
        };

        const html = registrationLeadRejectionEmail(emailData, companyData);
        const text = registrationLeadRejectionEmailPlainText(emailData, companyData);

        await sendEmail({
          to: lead.email,
          subject: `Deine Anmeldung bei ${companyData.companyName}`,
          html,
          text,
        });
      } catch (emailError) {
        logger.error("Failed to send rejection email", emailError as Error);
      }
    }

    res.status(200).json({ data: lead, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// POST /website/leads/:id/payment-link
export const sendAdminPaymentLink: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const lead = await sendPaymentLink(req.params.id, req.body.payment_link_url);

    // Send payment link email to the applicant
    try {
      const companyData = await getEmailCompanyData();

      // Resolve class and branch names
      let className: string | null = null;
      let branchName: string | null = null;

      if (lead.class_id) {
        const cls = await prisma.class.findUnique({
          where: { id: lead.class_id },
          select: { name: true },
        });
        className = cls?.name ?? null;
      }
      if (lead.branch_id) {
        const branch = await prisma.branch.findUnique({
          where: { id: lead.branch_id },
          select: { name: true },
        });
        branchName = branch?.name ?? null;
      }

      const emailData = {
        firstName: lead.first_name,
        paymentLinkUrl: req.body.payment_link_url,
        className,
        branchName,
      };

      const html = registrationPaymentLinkEmail(emailData, companyData);
      const text = registrationPaymentLinkEmailPlainText(emailData, companyData);

      await sendEmail({
        to: lead.email,
        subject: "Deine Anmeldung wurde genehmigt — Zahlungslink",
        html,
        text,
      });
    } catch (emailError) {
      logger.error("Failed to send payment link email", emailError as Error);
    }

    res.status(200).json({ data: lead, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// POST /website/leads/:id/mark-paid
export const markAdminLeadPaid: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const lead = await markPaymentCompleted(req.params.id);
    res.status(200).json({ data: lead, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// POST /website/leads/:id/create-student
export const createStudentFromAdminLead: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const accountId = (req as any).account?.id;

    const result = await createStudentFromLead(req.params.id, accountId);

    if (result.existingStudent) {
      const { tSuccess } = createTranslationHelpers(language);
      res.status(200).json({
        data: {
          student_id: result.student.id,
          existing_student: true,
        },
        message: tSuccess("registration.existing_student_class_added"),
      });
    } else {
      res.status(201).json({
        data: {
          student_id: result.student.id,
          account_id: result.account?.id,
        },
        message: rm.general.dataSaved(),
      });
    }
  } catch (error) {
    next(error);
  }
});

// --- Contact Submissions ---

// GET /website/contact-submissions
export const getAdminContactSubmissions: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const filters = {
      is_read:
        req.query.is_read === "true" ? true : req.query.is_read === "false" ? false : undefined,
      branch_id: req.query.branch_id as string | undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
    };
    const result = await getAllSubmissions(filters);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
});

// PUT /website/contact-submissions/:id/read
export const markAdminSubmissionRead: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const submission = await markSubmissionAsRead(req.params.id);
    res.status(200).json({ data: submission, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// --- Website Settings ---

// GET /website/settings
export const getAdminWebsiteSettings: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const settings = await getWebsiteSettings();
    res.status(200).json({ data: settings });
  } catch (error) {
    next(error);
  }
});

// PUT /website/settings
export const updateAdminWebsiteSettings: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const settings = await updateWebsiteSettings(req.body);
    res.status(200).json({ data: settings, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// --- Team Members ---

// GET /website/team-members
export const getAdminTeamMembers: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const members = await getAllTeamMembers();
    res.status(200).json({ data: members });
  } catch (error) {
    next(error);
  }
});

// POST /website/team-members
export const createAdminTeamMember: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const member = await createTeamMember(req.body);
    res.status(201).json({ data: member, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// PUT /website/team-members/:id
export const updateAdminTeamMember: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const member = await updateTeamMember(req.params.id, req.body);
    res.status(200).json({ data: member, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// DELETE /website/team-members/:id
export const deleteAdminTeamMember: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    await deleteTeamMember(req.params.id);
    res.status(200).json({ message: rm.general.dataDeleted() });
  } catch (error) {
    next(error);
  }
});

// --- Success Stories ---

// GET /website/success-stories
export const getAdminSuccessStories: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const stories = await getAllSuccessStories();
    res.status(200).json({ data: stories });
  } catch (error) {
    next(error);
  }
});

// POST /website/success-stories
export const createAdminSuccessStory: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const story = await createSuccessStory(req.body);
    res.status(201).json({ data: story, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// PUT /website/success-stories/:id
export const updateAdminSuccessStory: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const story = await updateSuccessStory(req.params.id, req.body);
    res.status(200).json({ data: story, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// DELETE /website/success-stories/:id
export const deleteAdminSuccessStory: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    await deleteSuccessStory(req.params.id);
    res.status(200).json({ message: rm.general.dataDeleted() });
  } catch (error) {
    next(error);
  }
});

// --- Theory Courses ---

// GET /website/theory-courses
export const getAdminTheoryCourses: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const courses = await getAllCourses();
    res.status(200).json({ data: courses });
  } catch (error) {
    next(error);
  }
});

// POST /website/theory-courses
export const createAdminTheoryCourse: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const course = await createCourse(req.body);
    res.status(201).json({ data: course, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// PUT /website/theory-courses/:id
export const updateAdminTheoryCourse: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const course = await updateCourse(req.params.id, req.body);
    res.status(200).json({ data: course, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// DELETE /website/theory-courses/:id
export const deleteAdminTheoryCourse: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    await deleteCourse(req.params.id);
    res.status(200).json({ message: rm.general.dataDeleted() });
  } catch (error) {
    next(error);
  }
});

// --- Kompaktkurse ---

// GET /website/kompaktkurse
export const getAdminKompaktkurse: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const kurse = await getAllKompaktkurse();
    res.status(200).json({ data: kurse });
  } catch (error) {
    next(error);
  }
});

// POST /website/kompaktkurse
export const createAdminKompaktkurs: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const kurs = await createKompaktkurs(req.body);
    res.status(201).json({ data: kurs, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// PUT /website/kompaktkurse/:id
export const updateAdminKompaktkurs: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const kurs = await updateKompaktkurs(req.params.id, req.body);
    res.status(200).json({ data: kurs, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// DELETE /website/kompaktkurse/:id
export const deleteAdminKompaktkurs: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    await deleteKompaktkurs(req.params.id);
    res.status(200).json({ message: rm.general.dataDeleted() });
  } catch (error) {
    next(error);
  }
});

// ============================================================
// Carousel Slides — Admin CRUD
// ============================================================

// GET /website/carousel-slides
export const getAdminCarouselSlides: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = req.query.language as string | undefined;
    const slides = await getAllSlides(language);
    res.status(200).json({ data: slides });
  } catch (error) {
    next(error);
  }
});

// GET /website/carousel-slides/:id
export const getAdminCarouselSlide: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const slide = await getSlide(req.params.id);
    res.status(200).json({ data: slide });
  } catch (error) {
    next(error);
  }
});

// POST /website/carousel-slides
export const createAdminCarouselSlide: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const slide = await createSlide(req.body);
    res.status(201).json({ data: slide, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// PUT /website/carousel-slides/:id
export const updateAdminCarouselSlide: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const slide = await updateSlide(req.params.id, req.body);
    res.status(200).json({ data: slide, message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});

// DELETE /website/carousel-slides/:id
export const deleteAdminCarouselSlide: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    await deleteSlide(req.params.id);
    res.status(200).json({ message: rm.general.dataDeleted() });
  } catch (error) {
    next(error);
  }
});

// PUT /website/carousel-slides/reorder
export const reorderAdminCarouselSlides: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    await reorderSlides(req.body.ids);
    res.status(200).json({ message: rm.general.dataSaved() });
  } catch (error) {
    next(error);
  }
});
