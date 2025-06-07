import express from "express";
import {
  authUser,
  logoutUser,
  registerUser,
  forgotPassword,
  resetPassword,
  validateToken,
} from "../controllers/authController.js";
import {
  protect,
  resetPasswordMiddleware,
} from "../middleware/authMiddleware.js";
import {
  loginValidatorMiddleware,
  signupValidatorMiddleware,
  forgotPasswordValidatorMiddleware,
} from "../middleware/validators/auth/reqValidatorMiddleware.js";
import validateExactFields from "../../src/middleware/validators/fahrschule/validateExactFields.js";
import loginLogMiddleware from "../../src/middleware/loginLogMiddleware.js";

const authRoutes = express.Router();

authRoutes.post(
  "/login",
  validateExactFields(["email", "password"]),
  loginValidatorMiddleware,
  loginLogMiddleware,
  authUser
);
authRoutes.post("/logout", protect, logoutUser);
authRoutes
  .route("/register")
  .post(
    validateExactFields(["email", "password", "first_name", "last_name"]),
    protect,
    signupValidatorMiddleware,
    registerUser
  );
authRoutes
  .route("/forgot-password")
  .post(
    validateExactFields(["email"]),
    forgotPasswordValidatorMiddleware,
    forgotPassword
  );
authRoutes
  .route("/reset-password")
  .post(
    validateExactFields(["current_password", "new_password"]),
    resetPasswordMiddleware,
    resetPassword
  );
authRoutes.route("/token/validate").post(validateToken);

export default authRoutes;
