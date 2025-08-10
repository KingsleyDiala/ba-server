import express from "express";
import {
  getAccountRoles,
  assignRole,
  removeRole,
  getRoles,
  createNewRole,
} from "../controllers/role-controller.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "../middleware/account-auth-middleware.js";

const router = express.Router();

// Get all available roles (authenticated users can see this)
router.get("/", authenticateAccount, getRoles);

// Get account roles (users can see their own roles, admins can see any)
router.get("/account/:accountId?", authenticateAccount, getAccountRoles);

// Role management (permission-based authorization)
router.post(
  "/assign",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_ROLES"),
  assignRole
);

router.post(
  "/remove",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_ROLES"),
  removeRole
);

router.post(
  "/create",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_SYSTEM"),
  createNewRole
);

export default router;
