import { z } from "zod";
import { Request, Response, NextFunction } from "express";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Get validation messages for default language (will be overridden in middleware)
const vm = createValidationMessages("en");

// Valid issue type enum values
const ISSUE_TYPES = [
  "FIRST_ISSUE",
  "EXTENSION",
  "CONVERSION",
  "REISSUANCE",
  "SCHOOL_TRANSFER",
  "CLASS_UPGRADE",
  "KEY_NUMBER",
  "RENEWAL",
  "PROFESSIONAL_QUALIFICATION",
] as const;

// Valid language codes matching Prisma Language enum
export const LANGUAGE_CODES = [
  "DE",
  "EN",
  "TR",
  "AR",
  "RU",
  "EL",
  "FR",
  "BG",
  "PL",
  "RO",
  "SR",
  "HR",
  "ES",
  "IT",
  "FA",
  "KU",
  "PT",
  "UK",
] as const;

const REISSUANCE_SUB_TYPES = [
  "COURT_REVOCATION",
  "ADMINISTRATIVE_REVOCATION",
  "VOLUNTARY_SURRENDER",
] as const;

const KEY_NUMBER_TYPES = ["B196", "B96"] as const;

const PROF_QUAL_TYPES = ["INITIAL_QUALIFICATION", "REFRESHER"] as const;

// Schema for existing licenses during registration
const existingLicenseSchema = z.object({
  class_id: z.string().max(36, vm.general.maxLength(36)),
  issue_date: z.string().max(30, vm.student.birthdayMax(30)), // ISO date format
  license_number: z.string().max(50, vm.general.maxLength(50)).optional(),
  is_bf17: z.boolean().optional(),
});

// Schema for transfer training imports (Fahrschulwechsel)
const transferTrainingImportSchema = z.object({
  class_id: z.string().max(50, vm.general.maxLength(50)),
  training_type: z.string().max(50, vm.general.maxLength(50)),
  hours_completed: z.number().int().min(0),
  notes: z.string().max(500, vm.general.maxLength(500)).optional(),
});

// Base object schema (used for both create and update)
const studentBaseSchema = z
  .object({
    first_name: z.string().max(50, vm.name.maxLength(50)),
    last_name: z.string().max(50, vm.name.maxLength(50)),
    middle_name: z.string().max(50, vm.name.middleNameMax(50)).optional(),
    gender: z.string().max(10, vm.student.genderMax(10)).optional(),
    birthday: z.string().max(30, vm.student.birthdayMax(30)),
    email: z.string().email(vm.email.invalid()).max(50, vm.general.maxLength(50)),
    telephone: z.string().max(20, vm.student.telephoneMax(20)),
    address: z.string().max(80, vm.student.addressMax(80)),
    city: z.string().max(30, vm.student.cityMax(30)),
    postcode: z.string().max(10, vm.student.postcodeMax(10)),
    registered_at: z.string().optional(),
    salutation: z.string().max(10, vm.student.salutationMax(10)).optional(),
    issue_type: z.enum(ISSUE_TYPES).optional(),
    languages: z.array(z.enum(LANGUAGE_CODES)).optional(),
    citizenship: z.string().max(50, vm.student.citizenshipMax(50)).optional(),
    visual_aid: z.boolean().optional(),
    application_date: z.string().optional(),
    extra_personal_info: z.string().max(500, vm.student.extraPersonalInfoMax(500)).optional(),
    extra_training_info: z.string().max(500, vm.student.extraTrainingInfoMax(500)).optional(),
    place_of_birth: z.string().max(50, vm.student.placeOfBirthMax(50)).optional(),
    return_number: z.string().max(20, vm.student.returnNumberMax(20)).optional(),
    test_center: z.string().max(50, vm.student.testCenterMax(50)).optional(),
    title: z.string().max(20, vm.student.titleMax(20)).optional(),
    country: z.string().max(50, vm.student.countryMax(50)).optional(),
    expiration_date: z.string().optional(),
    balance: z.union([z.number(), z.string()]).optional(),
    paid: z.union([z.number(), z.string()]).optional(),
    total: z.union([z.number(), z.string()]).optional(),
    status: z.string().max(50, vm.status.maxLength(50)).optional(),
    branch_id: z.string().max(36, vm.general.maxLength(36)).optional(),
    image_id: z.string().max(36, vm.general.maxLength(36)).nullable().optional(),
    price_list_id: z.string().max(36, vm.general.maxLength(36)).optional(),
    benefactors: z.array(z.string()).optional(),
    classes: z.array(z.string()).optional(),
    instructors: z.array(z.string()).optional(),
    payment_methods: z.array(z.string()).optional(),
    courses: z.array(z.string()).optional(),
    tuvs: z.array(z.string()).optional(),
    // Existing licenses that the student already holds
    existing_licenses: z.array(existingLicenseSchema).optional(),

    // === REISSUANCE (Neuerteilung) fields ===
    reissuance_sub_type: z.enum(REISSUANCE_SUB_TYPES).optional(),
    sperrfrist_end: z.string().optional(),
    mpu_required: z.boolean().optional(),
    mpu_completed_at: z.string().optional(),
    revocation_date: z.string().optional(),
    revocation_authority: z.string().max(100, vm.general.maxLength(100)).optional(),

    // === SCHOOL_TRANSFER (Fahrschulwechsel) fields ===
    previous_school_name: z.string().max(200, vm.general.maxLength(200)).optional(),
    previous_school_city: z.string().max(100, vm.general.maxLength(100)).optional(),
    transfer_certificate_date: z.string().optional(),
    previous_application_ref: z.string().max(50, vm.general.maxLength(50)).optional(),
    transfer_training_imports: z.array(transferTrainingImportSchema).optional(),

    // === CLASS_UPGRADE (Aufstieg) fields ===
    upgrade_from_class_id: z.string().max(50, vm.general.maxLength(50)).optional(),
    upgrade_holding_since: z.string().optional(),

    // === KEY_NUMBER (Schlüsselzahl) fields ===
    key_number_type: z.enum(KEY_NUMBER_TYPES).optional(),

    // === RENEWAL (Verlängerung) fields ===
    renewal_expiry_date: z.string().optional(),

    // === PROFESSIONAL_QUALIFICATION (BKrFQG) fields ===
    prof_qual_type: z.enum(PROF_QUAL_TYPES).optional(),
  })
  .passthrough();

// Create schema with conditional validation via superRefine
const studentSchema = studentBaseSchema.superRefine((data, ctx) => {
  const issueType = data.issue_type;

  // REISSUANCE requires sub_type
  if (issueType === "REISSUANCE") {
    if (!data.reissuance_sub_type) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Reissuance sub-type is required for Neuerteilung",
        path: ["reissuance_sub_type"],
      });
    }
  }

  // SCHOOL_TRANSFER requires previous school name
  if (issueType === "SCHOOL_TRANSFER") {
    if (!data.previous_school_name || data.previous_school_name.trim() === "") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Previous school name is required for Fahrschulwechsel",
        path: ["previous_school_name"],
      });
    }
  }

  // CLASS_UPGRADE requires source class and holding date
  if (issueType === "CLASS_UPGRADE") {
    if (!data.upgrade_from_class_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Source class is required for class upgrade",
        path: ["upgrade_from_class_id"],
      });
    }
    if (!data.upgrade_holding_since) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Holding since date is required for class upgrade",
        path: ["upgrade_holding_since"],
      });
    }
  }

  // KEY_NUMBER requires type selection
  if (issueType === "KEY_NUMBER") {
    if (!data.key_number_type) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Key number type (B196/B96) is required",
        path: ["key_number_type"],
      });
    }
  }

  // RENEWAL requires expiry date
  if (issueType === "RENEWAL") {
    if (!data.renewal_expiry_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Current license expiry date is required for renewal",
        path: ["renewal_expiry_date"],
      });
    }
  }

  // PROFESSIONAL_QUALIFICATION requires qualification type
  if (issueType === "PROFESSIONAL_QUALIFICATION") {
    if (!data.prof_qual_type) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Professional qualification type is required",
        path: ["prof_qual_type"],
      });
    }
  }
});

// Update schema — uses base (without superRefine) so .partial() works
const updateStudentSchema = studentBaseSchema
  .partial()
  .extend({
    deleted_at: z.string().optional(),
    archived_at: z.string().optional(),
    tests: z.array(z.string()).optional(),
    trainings: z.array(z.string()).optional(),
    appointments: z.array(z.string()).optional(),
    tickets: z.array(z.string()).optional(),
    orders: z.array(z.string()).optional(),
  })
  .passthrough();

function zodValidate(schema: z.ZodTypeAny) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Get language for translation
    const language = req.getLanguage ? req.getLanguage() : "en";
    const vm = createValidationMessages(language);

    // Derive gender from salutation if not provided
    if (!req.body.gender && req.body.salutation) {
      const salutation = req.body.salutation.toLowerCase();
      if (salutation === "mr" || salutation === "mr." || salutation === "herr") {
        req.body.gender = "Männlich";
      } else if (
        salutation === "mrs" ||
        salutation === "mrs." ||
        salutation === "ms" ||
        salutation === "ms." ||
        salutation === "frau"
      ) {
        req.body.gender = "Weiblich";
      }
    }

    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: vm.general.validationFailed(),
        errors: result.error.errors,
      });
    }
    next();
  };
}

// Add a custom middleware to allow new_image as an optional file
function allowNewImageFile(req: Request, res: Response, next: NextFunction) {
  if (req.files && req.files.new_image) {
    // Optionally, validate file type/size here
    // e.g. only allow images, max size 5MB
    const file = req.files.new_image;
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

    // Get language for translation
    const language = req.getLanguage ? req.getLanguage() : "en";
    const vm = createValidationMessages(language);

    if (Array.isArray(file)) {
      return res.status(400).json({
        success: false,
        message: vm.file.onlyOneImage(),
      });
    }
    if (!allowedTypes.includes(file.mimetype)) {
      return res.status(400).json({
        success: false,
        message: vm.file.invalidImageType(),
      });
    }
    if (file.size > 5 * 1024 * 1024) {
      return res.status(400).json({
        success: false,
        message: vm.file.imageTooLarge(5),
      });
    }
  }
  next();
}

const createStudentValidatorMiddleware = [zodValidate(studentSchema), allowNewImageFile];
const editStudentValidatorMiddleware = [zodValidate(updateStudentSchema), allowNewImageFile];

export { createStudentValidatorMiddleware, editStudentValidatorMiddleware, allowNewImageFile };
