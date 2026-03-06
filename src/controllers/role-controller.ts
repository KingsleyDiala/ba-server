import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  getAccountRolesService,
  assignRoleToAccount,
  assignRoleToUser,
  removeRoleFromAccount,
  getAllRoles,
  createRole,
  getAllRolesWithPermissions,
  getRoleById,
  createRoleWithPermissions,
  updateRoleService,
  deleteRoleService,
  getAllPermissionsGrouped,
  getAllPermissionsFlat,
  type CreateRoleData,
  type UpdateRoleData,
} from "../services/db/auth/role-service.js";
import { createAuditLogService } from "../services/db/auth/session-service.js";
import {
  getLanguageFromReq,
  createResponseMessages,
} from "../utils/response-translation-helper.js";

// Extended Request interface for authenticated requests
interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    entity_type: string;
    entity_id: string;
  };
  account?: any;
}

// Get account roles
const getAccountRoles = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const accountId = req.params.accountId || req.user?.id;

    if (!accountId) {
      res.status(400).json({
        success: false,
        message: rm.error.role.accountIdRequired(),
      });
      return;
    }

    const roles = await getAccountRolesService(accountId);

    res.status(200).json({
      success: true,
      data: roles,
    });
  }
);

// Assign role to account or user
// If userId is provided, will auto-create Account if user doesn't have one
const assignRole = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { accountId, userId, roleId } = req.body;
    const currentUserId = req.user?.id;

    // Require either accountId or userId
    if ((!accountId && !userId) || !roleId) {
      res.status(400).json({
        success: false,
        message: rm.error.role.accountIdAndRoleIdRequired(),
      });
      return;
    }

    let assignment;
    let accountCreated = false;

    if (userId) {
      // Use new function that handles users without accounts
      const result = await assignRoleToUser(userId, roleId, language, currentUserId);
      assignment = result.accountRole;
      accountCreated = result.accountCreated;
    } else {
      // Legacy path: use accountId directly
      assignment = await assignRoleToAccount(accountId, roleId, currentUserId, language);
    }

    // Log the role assignment
    if (currentUserId) {
      await createAuditLogService({
        account_id: currentUserId,
        action: "ROLE_ASSIGNED",
        entity: "AccountRole",
        entity_id: assignment.id,
        new_values: {
          account_id: assignment.account_id,
          role_id: roleId,
          ...(userId && { user_id: userId }),
          ...(accountCreated && { account_created: true }),
        },
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });
    }

    res.status(200).json({
      success: true,
      message: rm.role.assigned(),
      data: assignment,
      ...(accountCreated && { accountCreated: true }),
    });
  }
);

// Remove role from account
const removeRole = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { accountId, roleId } = req.body;
    const currentUserId = req.user?.id;

    if (!accountId || !roleId) {
      res.status(400).json({
        success: false,
        message: rm.error.role.accountIdAndRoleIdRequired(),
      });
      return;
    }

    await removeRoleFromAccount(accountId, roleId, currentUserId, language);

    // Log the role removal
    if (currentUserId) {
      await createAuditLogService({
        account_id: currentUserId,
        action: "ROLE_REMOVED",
        entity: "AccountRole",
        old_values: { account_id: accountId, role_id: roleId },
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });
    }

    res.status(200).json({
      success: true,
      message: rm.role.removed(),
    });
  }
);

// Get all available roles
const getRoles = expressAsyncHandler(async (_req: Request, res: Response): Promise<void> => {
  const roles = await getAllRoles();

  res.status(200).json({
    success: true,
    data: roles,
  });
});

// Create new role (admin only)
const createNewRole = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { name, permissionIds } = req.body;
    const currentUserId = req.user?.id;

    if (!name) {
      res.status(400).json({
        success: false,
        message: rm.error.role.roleNameRequired(),
      });
      return;
    }

    const role = await createRole(name, permissionIds);

    // Log the role creation
    if (currentUserId) {
      await createAuditLogService({
        account_id: currentUserId,
        action: "ROLE_CREATED",
        entity: "Role",
        entity_id: role.id,
        new_values: { name, permissionIds },
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });
    }

    res.status(201).json({
      success: true,
      message: rm.role.created(),
      data: role,
    });
  }
);

// ============================================================================
// NEW CONTROLLERS FOR FULL RBAC MANAGEMENT
// ============================================================================

// Get all roles with permissions and user counts
const getAllRolesController = expressAsyncHandler(
  async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    const roles = await getAllRolesWithPermissions();

    res.status(200).json({
      success: true,
      data: roles,
    });
  }
);

// Get a single role by ID
const getRoleByIdController = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;
    const role = await getRoleById(id);

    if (!role) {
      res.status(404).json({
        success: false,
        message: rm.error.role.notFound(),
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: role,
    });
  }
);

// Create a new custom role with permissions
const createRoleController = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const data = req.body as CreateRoleData;
    const currentUserId = req.user?.id;

    const role = await createRoleWithPermissions(data, language);

    // Log the role creation
    if (currentUserId) {
      await createAuditLogService({
        account_id: currentUserId,
        action: "ROLE_CREATED",
        entity: "Role",
        entity_id: role.id,
        new_values: {
          name: data.name,
          description: data.description,
          permission_count: data.permission_ids.length,
        },
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });
    }

    res.status(201).json({
      success: true,
      message: rm.role.created(),
      data: role,
    });
  }
);

// Update a role
// - Custom roles can be updated by any admin
// - System roles can ONLY be updated by SUPER_ADMIN
const updateRoleController = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;
    const data = req.body as UpdateRoleData;
    const currentUserId = req.user?.id;
    const accountId = req.account?.id;

    if (!accountId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    // Get current role state for audit log
    const previousRole = await getRoleById(id);

    const role = await updateRoleService(id, data, accountId, language);

    // Log the role update
    if (currentUserId) {
      await createAuditLogService({
        account_id: currentUserId,
        action: "ROLE_UPDATED",
        entity: "Role",
        entity_id: role.id,
        old_values: previousRole
          ? {
              name: previousRole.name,
              description: previousRole.description,
              permission_count: previousRole.permissions.length,
            }
          : undefined,
        new_values: {
          name: role.name,
          description: role.description,
          permission_count: role.permissions.length,
        },
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });
    }

    res.status(200).json({
      success: true,
      message: rm.role.updated(),
      data: role,
    });
  }
);

// Delete a role (custom roles only)
const deleteRoleController = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;
    const currentUserId = req.user?.id;

    // Get role info for audit log before deletion
    const role = await getRoleById(id);

    await deleteRoleService(id, language);

    // Log the role deletion
    if (currentUserId && role) {
      await createAuditLogService({
        account_id: currentUserId,
        action: "ROLE_DELETED",
        entity: "Role",
        entity_id: id,
        old_values: {
          name: role.name,
          description: role.description,
          permission_count: role.permissions.length,
        },
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });
    }

    res.status(200).json({
      success: true,
      message: rm.role.deleted(),
    });
  }
);

// Get all permissions (grouped by category)
const getAllPermissionsController = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { grouped } = req.query;

    if (grouped === "false") {
      // Return flat array
      const permissions = await getAllPermissionsFlat();
      res.status(200).json({
        success: true,
        data: permissions,
      });
      return;
    }

    // Default: return grouped by category
    const permissions = await getAllPermissionsGrouped();

    res.status(200).json({
      success: true,
      data: permissions,
    });
  }
);

export {
  // Existing exports
  getAccountRoles,
  assignRole,
  removeRole,
  getRoles,
  createNewRole,
  // New RBAC management exports
  getAllRolesController,
  getRoleByIdController,
  createRoleController,
  updateRoleController,
  deleteRoleController,
  getAllPermissionsController,
};
