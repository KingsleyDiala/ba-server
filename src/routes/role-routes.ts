import express from "express";
import {
  getAccountRoles,
  assignRole,
  removeRole,
  createNewRole,
  getAllRolesController,
  getRoleByIdController,
  createRoleController,
  updateRoleController,
  deleteRoleController,
  getAllPermissionsController,
} from "../controllers/role-controller.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
  requireSelfOrPermission,
} from "../middleware/account-auth-middleware.js";
import {
  validateCreateRole,
  validateUpdateRole,
  validateRoleId,
} from "../middleware/validators/role-validators.js";

const router = express.Router();

// ============================================================================
// RBAC MANAGEMENT ROUTES (New)
// ============================================================================

// Get all roles with permissions and user counts
router.get(
  "/",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_ROLES"),
  getAllRolesController
);

// Get all permissions (grouped by category by default)
router.get(
  "/permissions",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_ROLES"),
  getAllPermissionsController
);

// ============================================================================
// LEGACY ROUTES (Must come before /:id to match correctly)
// ============================================================================

// Get account roles (users can see their own roles, users with MANAGE_ROLES can see any)
router.get(
  "/account/:accountId?",
  authenticateAccount,
  requireSelfOrPermission("accountId", "MANAGE_ROLES"),
  getAccountRoles
);

// Role assignment management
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

// Legacy role creation endpoint
router.post(
  "/create",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_SYSTEM"),
  createNewRole
);

// ============================================================================
// NEW RBAC MANAGEMENT ROUTES (/:id must come after specific path routes)
// ============================================================================

// Get a single role by ID
router.get(
  "/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_ROLES"),
  validateRoleId,
  getRoleByIdController
);

// Create a new custom role
router.post(
  "/",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_ROLES"),
  validateCreateRole,
  createRoleController
);

// Update a role (custom roles only)
router.patch(
  "/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_ROLES"),
  validateRoleId,
  validateUpdateRole,
  updateRoleController
);

// Delete a role (custom roles only)
router.delete(
  "/:id",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_ROLES"),
  validateRoleId,
  deleteRoleController
);

export default router;
