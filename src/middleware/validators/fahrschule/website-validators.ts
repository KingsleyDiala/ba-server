import { z } from "zod";

// ============================================================
// Content Block Validators
// ============================================================

export const upsertContentBlockSchema = z.object({
  page: z.string().min(1).max(50),
  section: z.string().min(1).max(50),
  language: z.string().min(2).max(5),
  content: z.record(z.unknown()),
  image_id: z.string().uuid().nullable().optional(),
  sort_order: z.number().int().min(0).optional(),
});

// ============================================================
// FAQ Validators
// ============================================================

export const createFaqSchema = z.object({
  category: z.string().min(1).max(50),
  language: z.string().min(2).max(5),
  question: z.string().min(1).max(2000),
  answer: z.string().min(1).max(5000),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
});

export const updateFaqSchema = createFaqSchema.partial();

export const reorderFaqsSchema = z.object({
  ids: z.array(z.string().uuid()).min(1),
});

// ============================================================
// Testimonial Validators
// ============================================================

export const createTestimonialSchema = z.object({
  name: z.string().min(1).max(100),
  language: z.string().min(2).max(5),
  content: z.string().min(1).max(2000),
  rating: z.number().int().min(1).max(5).optional(),
  image_id: z.string().uuid().nullable().optional(),
  course_name: z.string().max(100).nullable().optional(),
  is_active: z.boolean().optional(),
  sort_order: z.number().int().min(0).optional(),
});

export const updateTestimonialSchema = createTestimonialSchema.partial();

// ============================================================
// Legal Page Validators
// ============================================================

export const upsertLegalPageSchema = z.object({
  slug: z.string().min(1).max(50),
  language: z.string().min(2).max(5),
  title: z.string().min(1).max(200),
  content: z.string().min(1),
});

// ============================================================
// Contact Form Validators
// ============================================================

export const contactFormSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email().max(100),
  phone: z.string().max(20).nullable().optional(),
  subject: z.string().max(200).nullable().optional(),
  message: z.string().min(1).max(5000),
  branch_id: z.string().uuid().nullable().optional(),
  language: z.string().min(2).max(5).optional(),
});

// ============================================================
// Registration Lead Validators
// ============================================================

export const createRegistrationLeadSchema = z.object({
  first_name: z.string().min(1).max(50),
  last_name: z.string().min(1).max(50),
  email: z.string().email().max(100),
  phone: z.string().min(1).max(20),
  birthday: z.string().max(10).nullable().optional(),
  address: z.string().max(100).nullable().optional(),
  city: z.string().max(50).nullable().optional(),
  postcode: z.string().max(10).nullable().optional(),
  class_id: z.string().uuid().nullable().optional(),
  branch_id: z.string().uuid().nullable().optional(),
  message: z.string().max(2000).nullable().optional(),
  language: z.string().min(2).max(5).optional(),
});

export const reviewLeadSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  rejection_reason: z.string().max(2000).nullable().optional(),
});

export const sendPaymentLinkSchema = z.object({
  payment_link_url: z.string().url().max(500),
});

// ============================================================
// Website Settings Validators
// ============================================================

export const updateWebsiteSettingsSchema = z.object({
  whatsapp_number: z.string().max(20).nullable().optional(),
  whatsapp_message: z.string().max(500).nullable().optional(),
  whatsapp_enabled: z.boolean().optional(),
  ga4_measurement_id: z.string().max(20).nullable().optional(),
  default_contact_email: z.string().email().max(100).nullable().optional(),
  default_contact_phone: z.string().max(20).nullable().optional(),
  meta_title_suffix: z.string().max(100).nullable().optional(),
});
