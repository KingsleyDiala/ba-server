import expressAsyncHandler from "express-async-handler";
import { check, validationResult } from "express-validator";
const loginValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    await check("email", "Email is required").isEmail().run(req);
    await check("password", "Password is required").isLength({ min: 6 }).run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json({ errors: result.array() });
        return;
    }
    else {
        next();
    }
});
export { loginValidatorMiddleware };
//# sourceMappingURL=inputValidatorMiddleware.js.map