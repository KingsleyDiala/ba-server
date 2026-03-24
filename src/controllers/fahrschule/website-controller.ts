import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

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
  getAllLeads,
  getLead,
  reviewLead,
  sendPaymentLink,
  markPaymentCompleted,
  createStudentFromLead,
} from "@/services/db/fahrschule/registration-lead-service.js";

// Website Settings
import {
  getWebsiteSettings,
  updateWebsiteSettings,
} from "@/services/db/fahrschule/website-settings-service.js";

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
      where: { deleted_at: null },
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

// GET /website/public/instructors
export const getPublicInstructors: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const instructors = await prisma.drivingInstructor.findMany({
      where: {
        website_visible: true,
        deleted_at: null,
        status: "ACTIVE",
      },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        website_bio: true,
        website_languages: true,
        training_classes: true,
        image: {
          select: { url: true },
        },
        branches: {
          select: { id: true, name: true },
        },
      },
      orderBy: { first_name: "asc" },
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
      },
      orderBy: { name: "asc" },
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
        instructors: {
          where: { website_visible: true, deleted_at: null, status: "ACTIVE" },
          select: {
            id: true,
            first_name: true,
            last_name: true,
            website_bio: true,
            website_languages: true,
            image: { select: { url: true } },
          },
        },
      },
    });

    res.status(200).json({ data: branch });
  } catch (error) {
    next(error);
  }
});

// GET /website/public/settings
export const getPublicSettings: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const settings = await getWebsiteSettings();
    // Only return public-safe fields
    res.status(200).json({
      data: {
        whatsapp_number: settings.whatsapp_number,
        whatsapp_message: settings.whatsapp_message,
        whatsapp_enabled: settings.whatsapp_enabled,
        ga4_measurement_id: settings.ga4_measurement_id,
        default_contact_phone: settings.default_contact_phone,
        meta_title_suffix: settings.meta_title_suffix,
      },
    });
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
          subject: req.body.subject ?? null,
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

// POST /website/public/register
export const submitPublicRegistration: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const lead = await createRegistrationLead({
      ...req.body,
      ip_address: req.ip,
    });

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
        subject: `Ihre Anmeldung bei ${companyData.companyName}`,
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
    const filters = {
      status: req.query.status as string | undefined,
      search: req.query.search as string | undefined,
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
          subject: `Ihre Anmeldung bei ${companyData.companyName}`,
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
        subject: "Ihre Anmeldung wurde genehmigt — Zahlungslink",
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

    // TODO: Send welcome/verification email to the new student

    res.status(201).json({
      data: {
        student_id: result.student.id,
        account_id: result.account.id,
      },
      message: rm.general.dataSaved(),
    });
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
