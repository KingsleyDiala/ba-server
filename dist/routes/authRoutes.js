import express from "express";
import { authUser, logoutUser, registerUser } from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import { loginValidatorMiddleware, signupValidatorMiddleware } from "../middleware/reqValidatorMiddleware.js";
const authRoutes = express.Router();
authRoutes.post('/', loginValidatorMiddleware, authUser);
authRoutes.post('/logout', protect, logoutUser);
authRoutes.route('/register').post(protect, signupValidatorMiddleware, registerUser);
export default authRoutes;
//# sourceMappingURL=authRoutes.js.map