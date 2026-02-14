import { z } from "zod";
import { Request, Response, NextFunction } from "express";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Get validation messages for default language (will be overridden in middleware)
const vm = createValidationMessages("en");

// Schema for existing licenses during registration
const existingLicenseSchema = z.object({
  class_id: z.string().max(36, vm.general.maxLength(36)),
  issue_date: z.string().max(30, vm.student.birthdayMax(30)), // ISO date format
  license_number: z.string().max(50, vm.general.maxLength(50)).optional(),
  is_bf17: z.boolean().optional(),
});

const studentSchema = z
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
    issue_type: z.string().max(30, vm.student.issueTypeMax(30)).optional(),
    language: z.string().max(50, vm.student.languageMax(50)).optional(),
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
  })
  .passthrough();

const updateStudentSchema = studentSchema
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
