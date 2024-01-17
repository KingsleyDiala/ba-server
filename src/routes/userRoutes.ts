import express from "express";
import {
  updateUser,
  deleteUser,
  getUser,
  getUsers,
} from "../controllers/userController.js";
import {} from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import {
  deleteValidatorMiddleware,
  updateValidatorMiddleware,
} from "../middleware/validators/auth/reqValidatorMiddleware.js";

const userRoutes = express.Router();

userRoutes.route("/").get(protect, getUsers);
userRoutes
  .route("/profile")
  .get(protect, getUser)
  .patch(protect, updateValidatorMiddleware, updateUser)
  .delete(protect, deleteValidatorMiddleware, deleteUser);

export default userRoutes;
