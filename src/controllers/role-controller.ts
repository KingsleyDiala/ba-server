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

// Assign role to account
const assignRole = expressAsyncHandler(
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
      message: rm.role.assigned(),
      data: assignment,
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

export { getAccountRoles, assignRole, removeRole, getRoles, createNewRole };
