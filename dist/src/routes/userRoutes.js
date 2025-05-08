import express from "express";
import { updateUserController, deleteUserController, getUserController, getUsersController, } from "../controllers/userController.js";
import { protect } from "../middleware/authMiddleware.js";
import { deleteValidatorMiddleware, updateValidatorMiddleware, } from "../middleware/validators/auth/reqValidatorMiddleware.js";
const userRoutes = express.Router();
userRoutes
    .route("/:id")
    .get(protect, getUserController)
    .patch(protect, updateValidatorMiddleware, updateUserController)
    .delete(protect, deleteValidatorMiddleware, deleteUserController);
userRoutes.route("/").get(protect, getUsersController);
export default userRoutes;
//# sourceMappingURL=userRoutes.js.map