import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  getAccountRolesService,
  assignRoleToAccount,
  removeRoleFromAccount,
  getAllRoles,
  createRole,
} from "../services/db/auth/role-service.js";
import { createAuditLogService } from "../services/db/auth/session-service.js";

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
    const accountId = req.params.accountId || req.user?.id;

    if (!accountId) {
      res.status(400).json({
        success: false,
        message: "Account ID is required",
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

// Assign role to account
const assignRole = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { accountId, roleId } = req.body;
    const currentUserId = req.user?.id;

    if (!accountId || !roleId) {
      res.status(400).json({
        success: false,
        message: "Account ID and Role ID are required",
      });
      return;
    }

    const assignment = await assignRoleToAccount(accountId, roleId);

    // Log the role assignment
    if (currentUserId) {
      await createAuditLogService({
        account_id: currentUserId,
        action: "ROLE_ASSIGNED",
        entity: "AccountRole",
        entity_id: assignment.id,
        new_values: { account_id: accountId, role_id: roleId },
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
      });
    }

    res.status(200).json({
      success: true,
      message: "Role assigned successfully",
      data: assignment,
    });
  }
);

// Remove role from account
const removeRole = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { accountId, roleId } = req.body;
    const currentUserId = req.user?.id;

    if (!accountId || !roleId) {
      res.status(400).json({
        success: false,
        message: "Account ID and Role ID are required",
      });
      return;
    }

    await removeRoleFromAccount(accountId, roleId);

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
      message: "Role removed successfully",
    });
  }
);

// Get all available roles
const getRoles = expressAsyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const roles = await getAllRoles();

    res.status(200).json({
      success: true,
      data: roles,
    });
  }
);

// Create new role (admin only)
const createNewRole = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { name, permissionIds } = req.body;
    const currentUserId = req.user?.id;

    if (!name) {
      res.status(400).json({
        success: false,
        message: "Role name is required",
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
      message: "Role created successfully",
      data: role,
    });
  }
);

export { getAccountRoles, assignRole, removeRole, getRoles, createNewRole };
