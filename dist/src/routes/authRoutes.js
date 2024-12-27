import express from "express";
import { authUser, logoutUser, registerUser, forgotPassword, resetPassword, validateToken, } from "../controllers/authController.js";
import { protect, resetPasswordMiddleware, } from "../middleware/authMiddleware.js";
import { loginValidatorMiddleware, signupValidatorMiddleware, forgotPasswordValidatorMiddleware, } from "../middleware/validators/auth/reqValidatorMiddleware.js";
const authRoutes = express.Router();
authRoutes.post("/login", loginValidatorMiddleware, authUser);
authRoutes.post("/logout", protect, logoutUser);
authRoutes
    .route("/register")
    .post(protect, signupValidatorMiddleware, registerUser);
authRoutes
    .route("/forgot-password")
    .post(forgotPasswordValidatorMiddleware, forgotPassword);
authRoutes
    .route("/reset-password")
    .post(resetPasswordMiddleware, resetPassword);
authRoutes.route("/token/validate").post(validateToken);
export default authRoutes;
//# sourceMappingURL=authRoutes.js.map