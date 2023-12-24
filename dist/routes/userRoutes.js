import express from "express";
import { updateUser, deleteUser, getUser, getUsers } from "../controllers/userController.js";
import { authUser, registerUser, logoutUser } from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import { loginValidatorMiddleware } from "../middleware/inputValidatorMiddleware.js";
const userRoutes = express.Router();
userRoutes.post('/auth', loginValidatorMiddleware, authUser);
userRoutes.route('/').post(protect, registerUser).get(protect, getUsers);
userRoutes.post('/logout', protect, logoutUser);
userRoutes.route('/profile').get(protect, getUser).patch(protect, updateUser).delete(protect, deleteUser);
export default userRoutes;
//# sourceMappingURL=userRoutes.js.map