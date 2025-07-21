import { z } from "zod";
const studentSchema = z
    .object({
    first_name: z.string().max(50),
    last_name: z.string().max(50),
    middle_name: z.string().max(50).optional(),
    gender: z.string().max(10),
    birthday: z.string().max(30),
    email: z.string().email().max(50),
    telephone: z.string().max(20),
    address: z.string().max(80),
    city: z.string().max(30),
    postcode: z.string().max(10),
    registered_at: z.string().optional(),
    salutation: z.string().max(10).optional(),
    issue_type: z.string().max(30).optional(),
    language: z.string().max(50).optional(),
    citizenship: z.string().max(50).optional(),
    visual_aid: z.boolean().optional(),
    application_date: z.string().optional(),
    extra_personal_info: z.string().max(500).optional(),
    extra_training_info: z.string().max(500).optional(),
    place_of_birth: z.string().max(50).optional(),
    return_number: z.string().max(20).optional(),
    test_center: z.string().max(50).optional(),
    title: z.string().max(20).optional(),
    country: z.string().max(50).optional(),
    expiration_date: z.string().optional(),
    balance: z.union([z.number(), z.string()]).optional(),
    paid: z.union([z.number(), z.string()]).optional(),
    total: z.union([z.number(), z.string()]).optional(),
    status: z.string().max(50).optional(),
    branch_id: z.string().max(36).optional(),
    image_id: z.string().max(36).nullable().optional(),
    price_list_id: z.string().max(36).optional(),
    benefactors: z.array(z.string()).optional(),
    classes: z.array(z.string()).optional(),
    instructors: z.array(z.string()).optional(),
    payment_methods: z.array(z.string()).optional(),
    courses: z.array(z.string()).optional(),
    tuvs: z.array(z.string()).optional(),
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
function zodValidate(schema) {
    return (req, res, next) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            return res.status(400).json({ errors: result.error.errors });
        }
        next();
    };
}
// Add a custom middleware to allow new_image as an optional file
function allowNewImageFile(req, res, next) {
    if (req.files && req.files.new_image) {
        // Optionally, validate file type/size here
        // e.g. only allow images, max size 5MB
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
const createStudentValidatorMiddleware = [
    zodValidate(studentSchema),
    allowNewImageFile,
];
const editStudentValidatorMiddleware = [
    zodValidate(updateStudentSchema),
    allowNewImageFile,
];
export { createStudentValidatorMiddleware, editStudentValidatorMiddleware, allowNewImageFile, };
//# sourceMappingURL=studentValidationMiddleware.js.map