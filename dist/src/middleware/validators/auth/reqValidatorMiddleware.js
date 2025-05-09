import expressAsyncHandler from "express-async-handler";
import { check, validationResult } from "express-validator";
const loginValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    await check("email", "Email is required").isEmail().run(req);
    await check("password", "Password is required").isLength({ min: 6 }).run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    else {
        next();
    }
});
// Signup validation
const signupValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    await check("email", "Email is required").isEmail().run(req);
    await check("password", "Password is required")
        .isLength({ min: 6 })
        .run(req);
    await check("first_name", "First name is required")
        .isLength({ min: 2 })
        .run(req);
    await check("last_name", "Last name is required")
        .isLength({ min: 2 })
        .run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    else {
        next();
    }
});
// Update user validation
const updateValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // check that id is provided
    await check("id", "Resource ID is required").isLength({ min: 1 }).run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    else {
        next();
    }
});
// Delete user validation
const deleteValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // check that an array of ids is provided
    await check("ids", "Array of IDs is required").isArray().run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    else {
        next();
    }
});
// Register ticket validation
const registerTicketValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // check that required fields are provided
    await check("student_id", "Student ID is required")
        .isLength({ min: 1 })
        .run(req);
    await check("unit", "Unit name is required").isLength({ min: 1 }).run(req);
    await check("price", "Price is required").isNumeric().run(req);
    await check("drive_type", "Drive_type is required")
        .isLength({ min: 1 })
        .run(req);
    await check("payment_method", "Payment method is required")
        .isLength({ min: 1 })
        .run(req);
    await check("order_id", "Order ID is required")
        .isLength({ min: 1 })
        .run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    else {
        next();
    }
});
const forgotPasswordValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    await check("email", "Email is required").isEmail().run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    else {
        next();
    }
});
const resetPasswordValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    await check("new_password", "Password is required")
        .isLength({ min: 8 })
        .run(req);
    await check("current_password", "Current password must be greater than 8")
        .isLength({ min: 8 })
        .optional()
        .run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
    }
    else {
        next();
    }
});
export { loginValidatorMiddleware, signupValidatorMiddleware, deleteValidatorMiddleware, updateValidatorMiddleware, registerTicketValidatorMiddleware, forgotPasswordValidatorMiddleware, resetPasswordValidatorMiddleware, };
//# sourceMappingURL=reqValidatorMiddleware.js.map