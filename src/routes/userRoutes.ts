import express from "express";
import {
  updateUserController,
  deleteUserController,
  getUserController,
  getUsersController,
  createUserController,
} from "@/controllers/userController.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "@/middleware/account-auth-middleware.js";
import {
  deleteValidatorMiddleware,
  updateValidatorMiddleware,
} from "@/middleware/validators/generic-validators.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import { createUserValidatorMiddleware } from "@/middleware/validators/userMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import fileUpload from "express-fileupload";

const userRoutes = express.Router();

// Enable file upload middleware
userRoutes.use(fileUpload());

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

userRoutes
  .route("/:id")
  .get(authenticateAccount, authorizeAccountPermissions("READ_USERS"), getUserController)
  .patch(
    authenticateAccount,
    authorizeAccountPermissions("UPDATE_USERS"),
    updateValidatorMiddleware,
    auditLogMiddleware("User"),
    updateUserController
  );

userRoutes
  .route("/")
  .get(authenticateAccount, authorizeAccountPermissions("READ_USERS"), getUsersController)
  .post(
    authenticateAccount,
    authorizeAccountPermissions("CREATE_USERS"),
    validateExactFields(createRouteFields),
    createUserValidatorMiddleware,
    auditLogMiddleware("User"),
    createUserController
  )
  .delete(
    authenticateAccount,
    authorizeAccountPermissions("DELETE_USERS"),
    validateExactFields(["ids"]),
    deleteValidatorMiddleware,
    auditLogMiddleware("User"),
    deleteUserController
  );

export default userRoutes;
