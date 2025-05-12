import expressAsyncHandler from "express-async-handler";
import { ValidationChain, validationResult } from "express-validator";
import { validationSchemas } from "../../../services/utils/validationSchema.js";

const createLessonValidationFields: ValidationChain[] = [
  validationSchemas.requiredString("training_course_id", 36),
  validationSchemas.isoDate("start"),
  validationSchemas.isoDate("end"),
  validationSchemas.optionalString("instructor_id", 36),
  validationSchemas.arrayOfStrings("chapter_id"),
  validationSchemas.optionalString("description", 500),
  validationSchemas.arrayOfStrings("students_id").optional(),
  validationSchemas.optionalString("status", 50),
];

const editLessonValidationFields: ValidationChain[] =
  createLessonValidationFields.map(validationSchemas.makeOptional);

const deleteLessonValidationFields = [validationSchemas.arrayOfStrings("ids")];

const validateRequest = (fields: ValidationChain[]) =>
  expressAsyncHandler(async (req, res, next) => {
    await Promise.all(fields.map((field) => field.run(req)));
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }
    next();
  });

export const createLessonValidatorMiddleware = validateRequest(
  createLessonValidationFields
);
export const editLessonValidatorMiddleware = validateRequest(
  editLessonValidationFields
);

export const deleteLessonValidatorMiddleware = validateRequest(
  deleteLessonValidationFields
);
