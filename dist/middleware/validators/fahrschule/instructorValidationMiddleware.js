import { z } from "zod";
const instructorSchema = z.object({
    first_name: z.string().max(50),
    last_name: z.string().max(50),
    middle_name: z.string().max(50).optional(),
    gender: z.string().max(10),
    birthday: z.string().max(50),
    email: z.string().email().max(50),
    telephone: z.string().max(20),
    address: z.string().max(80),
    city: z.string().max(30),
    postcode: z.string().max(10),
    salutation: z.string().max(10).optional(),
    issue_type: z.string().max(30),
    language: z.string().max(50).optional(),
    additional_info: z.string().max(500).optional(),
    country: z.string().max(50),
    image_id: z.string().max(36).optional(),
    branch_id: z.string().optional(),
    classes: z.array(z.string()).optional(),
    vehicles: z.array(z.string()).optional(),
});
const updateInstructorSchema = instructorSchema.partial().extend({
    deleted_at: z.string().optional(),
    archived_at: z.string().optional(),
    availability: z
        .array(z.object({
        id: z.string().optional(),
        from_time: z.string().optional(),
        till_time: z.string().optional(),
        is_available: z.boolean().optional(),
    }))
        .optional(),
});
function zodValidate(schema) {
    return (req, res, next) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            return res.status(400).json({ errors: result.error.errors });
        }
        next();
    };
}
function allowNewImageFile(req, res, next) {
    if (req.files && req.files.new_image) {
        const file = req.files.new_image;
        const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
        if (Array.isArray(file)) {
            return res
                .status(400)
                .json({ error: "Only one image file allowed for new_image" });
        }
        if (!allowedTypes.includes(file.mimetype)) {
            return res.status(400).json({ error: "Invalid image file type" });
        }
        if (file.size > 5 * 1024 * 1024) {
            return res.status(400).json({ error: "Image file too large (max 5MB)" });
        }
    }
    next();
}
const createInstructorValidatorMiddleware = [
    zodValidate(instructorSchema),
    allowNewImageFile,
];
const updateInstructorValidatorMiddleware = [
    zodValidate(updateInstructorSchema),
    allowNewImageFile,
];
const deleteInstructorValidatorMiddleware = [];
export { createInstructorValidatorMiddleware, updateInstructorValidatorMiddleware, deleteInstructorValidatorMiddleware, };
//# sourceMappingURL=instructorValidationMiddleware.js.map