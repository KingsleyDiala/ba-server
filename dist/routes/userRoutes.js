import express from "express";
import { authUser, registerUser, logoutUser, updateUser, deleteUser, getUser, } from "../controllers/userController.js";
import { protect } from "../middleware/authMiddleware.js";
const userRoutes = express.Router();
userRoutes.post('/auth', authUser);
userRoutes.post('/', protect, registerUser);
userRoutes.post('/logout', protect, logoutUser);
userRoutes.route('/profile').get(protect, getUser).put(protect, updateUser).delete(protect, deleteUser);
export default userRoutes;
//# sourceMappingURL=userRoutes.js.map