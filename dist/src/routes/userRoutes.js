import express from "express";
import { updateUserController, deleteUserController, getUserController, getUsersController, createUserController, } from "../controllers/userController.js";
import { protect } from "../middleware/authMiddleware.js";
import { deleteValidatorMiddleware, updateValidatorMiddleware, } from "../middleware/validators/auth/reqValidatorMiddleware.js";
import validateExactFields from "../../src/middleware/validators/fahrschule/validateExactFields.js";
import { createUserValidatorMiddleware } from "../../src/middleware/validators/userMiddleware.js";
import auditLogMiddleware from "../../src/middleware/auditLogMiddleware.js";
const userRoutes = express.Router();
const createRouteFields = [
    "first_name",
    "last_name",
    "middle_name",
    "email",
    "birthday",
    "phone",
    "roles",
    "status",
    "active_since",
    "postcode",
    "city",
    "address",
    "country",
    "salutation",
    "temporary_password",
    "image_id",
    "image",
];
const updateRouteFields = [
    ...createRouteFields,
    "password",
    "archived_at",
    "deleted_at",
    "alt_email",
    "email_verified",
    "alt_phone",
    "bio",
    "availability",
];
userRoutes
    .route("/:id")
    .get(protect, getUserController)
    .patch(protect, validateExactFields(updateRouteFields), updateValidatorMiddleware, auditLogMiddleware("User"), updateUserController);
userRoutes
    .route("/")
    .get(protect, getUsersController)
    .post(protect, validateExactFields(createRouteFields), createUserValidatorMiddleware, auditLogMiddleware("User"), createUserController)
    .delete(protect, validateExactFields(["ids"]), deleteValidatorMiddleware, auditLogMiddleware("User"), deleteUserController);
export default userRoutes;
//# sourceMappingURL=userRoutes.js.map