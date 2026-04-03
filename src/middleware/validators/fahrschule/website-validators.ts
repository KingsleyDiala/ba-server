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
  branch_id: z.string().max(100).nullable().optional(),
  language: z.string().min(2).max(5).optional(),
});

// ============================================================
// Registration Lead Validators
// ============================================================

export const createRegistrationLeadSchema = z.object({
  // Required personal fields
  salutation: z.enum(["Herr", "Frau"]),
  first_name: z.string().min(1).max(50),
  last_name: z.string().min(1).max(50),
  middle_name: z.string().max(50).nullable().optional(),
  email: z.string().email().max(100),
  phone: z.string().min(1).max(20),
  birthday: z.string().min(1).max(10),
  place_of_birth: z.string().min(1).max(50),

  // Required address fields
  address: z.string().min(1).max(100),
  city: z.string().min(1).max(50),
  postcode: z.string().min(1).max(10),
  country: z.string().min(1).max(100),

  // Required languages
  languages: z.array(z.string().max(5)).min(1).max(20),

  // Optional document file IDs (school will request missing docs later)
  document_ids: z
    .object({
      id_card: z.string().uuid().nullable().optional(),
      eye_test: z.string().uuid().nullable().optional(),
      first_aid: z.string().uuid().nullable().optional(),
      biometric_photo: z.string().uuid().nullable().optional(),
      current_license: z.string().uuid().nullable().optional(),
      medical_exam: z.string().uuid().nullable().optional(),
      group2_eye_test: z.string().uuid().nullable().optional(),
      training_record: z.string().uuid().nullable().optional(),
    })
    .optional(),

  // Course selection
  class_id: z.string().max(100).nullable().optional(),
  branch_id: z.string().max(100).nullable().optional(),
  issue_type: z
    .enum(["FIRST_ISSUE", "EXTENSION", "SCHOOL_TRANSFER", "OTHER"])
    .nullable()
    .optional(),

  // Guardian fields (optional at backend; frontend enforces for minors)
  guardian_name: z.string().max(200).nullable().optional(),
  guardian_phone: z.string().max(50).nullable().optional(),
  guardian_email: z.string().email().max(255).nullable().optional().or(z.literal("")).or(z.null()),
  guardian_relationship: z.string().max(100).nullable().optional(),

  // Other
  privacy_accepted: z.literal(true, {
    errorMap: () => ({ message: "Privacy policy must be accepted" }),
  }),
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
// Team Member Validators
// ============================================================

export const createTeamMemberSchema = z.object({
  name: z.string().min(1).max(100),
  role: z.string().min(1).max(100),
  section: z.enum(["ceo", "director", "admin"]),
  bio_de: z.string().nullable().optional(),
  bio_en: z.string().nullable().optional(),
  email: z.string().email().max(100).nullable().optional(),
  phone: z.string().max(20).nullable().optional(),
  image_id: z.string().uuid().nullable().optional(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
});

export const updateTeamMemberSchema = createTeamMemberSchema.partial();

// ============================================================
// Theory Course Validators
// ============================================================

export const VALID_CLASS_CATEGORIES = ["B", "A", "C/CE", "D/D1", "Mofa", "L", "T"] as const;

export const createTheoryCourseSchema = z.object({
  branch_id: z.string().min(1),
  class_category: z.enum(VALID_CLASS_CATEGORIES),
  days_of_week: z.array(z.number().int().min(0).max(6)).min(1),
  start_time: z.string().regex(/^\d{2}:\d{2}$/, "Format: HH:MM"),
  end_time: z.string().regex(/^\d{2}:\d{2}$/, "Format: HH:MM"),
  repeat_interval_weeks: z.number().int().min(0).max(12).optional(),
  cycle_start_date: z.string().min(1),
  cycle_start_topic: z.number().int().min(1).max(22).optional(),
  sessions_per_cycle: z.number().int().min(1).max(30).optional(),
  topics_per_session: z.number().int().min(1).max(6).optional(),
  instructor: z.string().max(100).nullable().optional(),
  is_active: z.boolean().optional(),
});

export const updateTheoryCourseSchema = createTheoryCourseSchema.partial();

export const createKompaktkursSchema = z
  .object({
    branch_id: z.string().min(1),
    class_category: z.enum(VALID_CLASS_CATEGORIES).optional(),
    name: z.string().min(1).max(200),
    start_date: z.string().min(1),
    end_date: z.string().min(1),
    session1_start: z.string().regex(/^\d{2}:\d{2}$/, "Format: HH:MM"),
    session1_end: z.string().regex(/^\d{2}:\d{2}$/, "Format: HH:MM"),
    session2_start: z.string().regex(/^\d{2}:\d{2}$/, "Format: HH:MM"),
    session2_end: z.string().regex(/^\d{2}:\d{2}$/, "Format: HH:MM"),
    instructor: z.string().max(100).nullable().optional(),
    notes: z.string().max(500).nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .refine(
    data => !data.session1_start || !data.session1_end || data.session1_start < data.session1_end,
    { path: ["session1_end"], message: "Block 1 end must be after Block 1 start" }
  )
  .refine(
    data => !data.session2_start || !data.session2_end || data.session2_start < data.session2_end,
    { path: ["session2_end"], message: "Block 2 end must be after Block 2 start" }
  )
  .refine(
    data => !data.session1_end || !data.session2_start || data.session1_end <= data.session2_start,
    { path: ["session2_start"], message: "Block 2 must start after Block 1 ends" }
  );

export const updateKompaktkursSchema = createKompaktkursSchema;

// ============================================================
// Success Story Validators
// ============================================================

export const createSuccessStorySchema = z.object({
  quote: z.string().min(1).max(2000),
  class_name: z.string().max(20).nullable().optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  image_id: z.string().uuid(),
  sort_order: z.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
});

export const updateSuccessStorySchema = createSuccessStorySchema.partial();

// ============================================================
// Carousel Slide Validators
// ============================================================

export const createCarouselSlideSchema = z.object({
  language: z.string().min(2).max(5),
  title: z.string().min(1).max(200),
  subtitle: z.string().max(500).nullable().optional(),
  image_id: z.string().uuid(),
  sort_order: z.number().int().optional(),
  is_active: z.boolean().optional(),
});

export const updateCarouselSlideSchema = createCarouselSlideSchema.partial();

export const reorderCarouselSlidesSchema = z.object({
  ids: z.array(z.string().uuid()).min(1),
});

// ============================================================
// Website Settings Validators
// ============================================================

const optionalSettingsString = (max: number) =>
  z.string().max(max).nullable().optional().or(z.literal(""));
const optionalSettingsEmail = (max: number) =>
  z.string().email().max(max).nullable().optional().or(z.literal(""));

export const updateWebsiteSettingsSchema = z
  .object({
    whatsapp_number: optionalSettingsString(20),
    whatsapp_message: optionalSettingsString(500),
    whatsapp_enabled: z.boolean().optional(),
    ga4_measurement_id: optionalSettingsString(20),
    default_contact_email: optionalSettingsEmail(100),
    default_contact_phone: optionalSettingsString(20),
    meta_title_suffix: optionalSettingsString(100),
    registration_phone: optionalSettingsString(20),
    registration_email: optionalSettingsEmail(100),
    billing_phone: optionalSettingsString(20),
    billing_email: optionalSettingsEmail(100),
    general_phone: optionalSettingsString(20),
    general_email: optionalSettingsEmail(100),
    office_hours_weekday: optionalSettingsString(200),
    office_hours_saturday: optionalSettingsString(100),
    office_hours_sunday: optionalSettingsString(100),
  })
  .passthrough();
