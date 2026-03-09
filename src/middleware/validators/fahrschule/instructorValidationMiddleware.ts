import { z } from "zod";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";
import { LANGUAGE_CODES } from "./studentValidationMiddleware.js";

// Create Zod schemas with dynamic translation
function createInstructorSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const instructorSchema = z.object({
    first_name: z.string().max(50, vm.name.maxLength(50)),
    last_name: z.string().max(50, vm.name.maxLength(50)),
    middle_name: z.string().max(50, vm.name.middleNameMax(50)).optional(),
    gender: z.string().max(10, vm.student.genderMax(10)).optional(),
    birthday: z.string().max(50, vm.student.birthdayMax(50)),
    email: z.string().email(vm.email.invalid()).max(50, vm.email.invalid()),
    telephone: z.string().max(20, vm.phone.maxLength(20)),
    address: z.string().max(80, vm.student.addressMax(80)),
    city: z.string().max(30, vm.student.cityMax(30)),
    postcode: z.string().max(10, vm.student.postcodeMax(10)),
    salutation: z.string().max(10, vm.student.salutationMax(10)).optional(),
    issue_type: z.string().max(30, vm.student.issueTypeMax(30)).optional(),
    languages: z.array(z.enum(LANGUAGE_CODES)).optional(),
    additional_info: z.string().max(500, vm.description.maxLength(500)).optional(),
    country: z.string().max(50, vm.general.maxLength(50)),
    image_id: z.string().max(36, vm.id.invalidFormat()).optional(),
    branch_id: z.string().optional(),
    classes: z.array(z.string()).optional(),
    vehicles: z.array(z.string()).optional(),
  });

  const updateInstructorSchema = instructorSchema.partial().extend({
    deleted_at: z.string().optional(),
    archived_at: z.string().optional(),
    availability: z
      .array(
        z.object({
          id: z.string().optional(),
          from_time: z.string().optional(),
          till_time: z.string().optional(),
          is_available: z.boolean().optional(),
        })
      )
      .optional(),
  });

  return {
    instructorSchema,
    updateInstructorSchema,
    vm,
  };
}

function zodValidate(getSchema: (language: string) => z.ZodTypeAny) {
  return (req: any, res: any, next: any) => {
    const language = req.getLanguage?.() || "en";
    const schema = getSchema(language);
    const result = schema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: result.error.errors[0]?.message || "Validation failed",
        errors: result.error.errors,
      });
    }
    next();
  };
}

function allowNewImageFile(req: any, res: any, next: any) {
  const language = req.getLanguage?.() || "en";
  const vm = createValidationMessages(language);

  if (req.files && req.files.new_image) {
    const file = req.files.new_image;
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (Array.isArray(file)) {
      return res.status(400).json({
        success: false,
        error: vm.file.onlyOneImage(),
      });
    }
    if (!allowedTypes.includes(file.mimetype)) {
      return res.status(400).json({
        success: false,
        error: vm.file.invalidImageType(),
      });
    }
    if (file.size > 5 * 1024 * 1024) {
      return res.status(400).json({
        success: false,
        error: vm.file.imageTooLarge(5),
      });
    }
  }
  next();
}

const createInstructorValidatorMiddleware = [
  zodValidate((language: string) => createInstructorSchemas(language).instructorSchema),
  allowNewImageFile,
];

const updateInstructorValidatorMiddleware = [
  zodValidate((language: string) => createInstructorSchemas(language).updateInstructorSchema),
  allowNewImageFile,
];

const deleteInstructorValidatorMiddleware = [];

export {
  createInstructorValidatorMiddleware,
  updateInstructorValidatorMiddleware,
  deleteInstructorValidatorMiddleware,
};
