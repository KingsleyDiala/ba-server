import express from "express";
import { authUser, logoutUser, registerUser, forgotPassword, resetPassword, } from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import { loginValidatorMiddleware, signupValidatorMiddleware, forgotPasswordValidatorMiddleware } from "../middleware/reqValidatorMiddleware.js";
const authRoutes = express.Router();
authRoutes.post('/', loginValidatorMiddleware, authUser);
authRoutes.post('/logout', protect, logoutUser);
authRoutes.route('/register').post(protect, signupValidatorMiddleware, registerUser);
authRoutes.route('/forgot-password').post(forgotPassword);
authRoutes.route('/reset-password').post(protect, forgotPasswordValidatorMiddleware, resetPassword);
export default authRoutes;
//# sourceMappingURL=authRoutes.js.map