import express from "express";
import {
  updateUser,
  deleteUser,
  getUser,
  getUsers
} from "../controllers/userController.js";
import {
  authUser,
  registerUser,
  logoutUser
} from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";


const userRoutes = express.Router();

userRoutes.post('/auth', authUser);
userRoutes.route('/').post( protect, registerUser).get(protect, getUsers);
userRoutes.post('/logout', protect, logoutUser);
userRoutes.route('/profile').get(protect, getUser).patch(protect, updateUser).delete(protect, deleteUser);

export default userRoutes;