import expressAsyncHandler from "express-async-handler";
import { validationResult } from "express-validator";
import { validationSchemas } from "../../../services/utils/validationSchema.js";
const courseValidationFields = [
    validationSchemas.requiredString("name", 50),
    validationSchemas.requiredString("branch_id", 50),
    validationSchemas.optionalString("description", 2000),
    validationSchemas.isoDate("start_date"),
    validationSchemas.isoDate("end_date"),
    validationSchemas.integerField("max_participants", true),
    validationSchemas.arrayOfStrings("classes"),
    validationSchemas.arrayOfStrings("students"),
    validationSchemas.booleanField("overbooking"),
    validationSchemas.booleanField("bookable_online"),
];
const LessonValidator = {
    id: validationSchemas.optionalString("id"),
    start: validationSchemas.optionalString("start"),
    end: validationSchemas.optionalString("end"),
    instructor_id: validationSchemas.optionalString("instructor_id"),
    description: validationSchemas.optionalString("description", 2000),
    chapter_id: validationSchemas.arrayOfStrings("chapter_id"),
    students_id: validationSchemas.arrayOfStrings("students_id"),
};
const updateCourseValidationFields = [
    ...courseValidationFields.map(validationSchemas.makeOptional),
    ...[
        validationSchemas.isoDate("deleted_at"),
        validationSchemas.isoDate("archived_at", false),
        validationSchemas.optionalString("status", 15),
        validationSchemas.objectOfType("lesson", LessonValidator),
    ].map(validationSchemas.makeOptional),
];
const deleteCourseValidationFields = [validationSchemas.arrayOfStrings("ids")];
const validateRequest = (fields) => expressAsyncHandler(async (req, res, next) => {
    await Promise.all(fields.map((field) => field.run(req)));
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
    }
    next();
});
const createCourseValidatorMiddleware = validateRequest(courseValidationFields);
const updateCourseValidatorMiddleware = validateRequest(updateCourseValidationFields);
const deleteCourseValidatorMiddleware = validateRequest(deleteCourseValidationFields);
export { createCourseValidatorMiddleware, updateCourseValidatorMiddleware, deleteCourseValidatorMiddleware, };
//# sourceMappingURL=courseValidationMiddleware.js.map