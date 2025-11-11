import prisma from "../../../prismaClient.js";
import { NotFoundError } from "../../../middleware/appError.js";
import { serviceMessages } from "../../../utils/service-translation-helper.js";

/**
 * Get account roles with their permissions
 */
export async function getAccountRolesService(accountId: string) {
  const account = await prisma.account.findFirst({
    where: {
      id: accountId,
      deleted_at: null,
      is_active: true,
    },
    include: {
      account_roles: {
        where: {
          deleted_at: null,
        },
        include: {
          role: {
            include: {
              permissions: {
                where: {
                  deleted_at: null,
                },
                include: {
                  permission: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.auth.accountNotFound());
  }

  // Extract role names and permissions
  const roles = account.account_roles.map(accountRole => ({
    id: accountRole.role?.id,
    name: accountRole.role?.name,
    permissions: accountRole.role?.permissions.map(rp => rp.permission.name) || [],
  }));

  return {
    accountId: account.id,
    roles: roles.filter(role => role.name), // Filter out any null roles
  };
}

/**
 * Check if account has specific role(s)
 */
export async function hasAccountRoles(
  accountId: string,
  requiredRoles: string[]
): Promise<boolean> {
  const accountRoles = await getAccountRolesService(accountId);
  const accountRoleNames = accountRoles.roles.map(role => role.name);

  // Check if account has any of the required roles
  return requiredRoles.some(role => accountRoleNames.includes(role));
}

/**
 * Check if account has specific permission(s)
 */
export async function hasAccountPermissions(
  accountId: string,
  requiredPermissions: string[]
): Promise<boolean> {
  const accountRoles = await getAccountRolesService(accountId);

  // Get all permissions from all roles
  const accountPermissions = accountRoles.roles
    .flatMap(role => role.permissions)
    .filter((permission, index, array) => array.indexOf(permission) === index); // Remove duplicates

  // Check if account has any of the required permissions
  return requiredPermissions.some(permission => accountPermissions.includes(permission));
}

/**
 * Get all permissions for an account (for sending to client on login)
 */
export async function getAccountPermissions(accountId: string): Promise<string[]> {
  const accountRoles = await getAccountRolesService(accountId);

  // Get all permissions from all roles and remove duplicates
  const permissions = accountRoles.roles
    .flatMap(role => role.permissions)
    .filter((permission, index, array) => array.indexOf(permission) === index);

  return permissions;
}

/**
 * Assign role to account
 */
export async function assignRoleToAccount(accountId: string, roleId: string) {
  // Check if account exists
  const account = await prisma.account.findFirst({
    where: { id: accountId, deleted_at: null },
  });

  if (!account) {
    throw new NotFoundError("Account not found");
  }

  // Check if role exists
  const role = await prisma.role.findFirst({
    where: { id: roleId, deleted_at: null },
  });

  if (!role) {
    throw new NotFoundError("Role not found");
  }

  // Check if role already assigned
  const existingAssignment = await prisma.accountRole.findFirst({
    where: {
      account_id: accountId,
      role_id: roleId,
      deleted_at: null,
    },
  });

  if (existingAssignment) {
    return existingAssignment;
  }

  // Assign role
  return await prisma.accountRole.create({
    data: {
      account_id: accountId,
      role_id: roleId,
    },
  });
}

/**
 * Remove role from account (soft delete)
 */
export async function removeRoleFromAccount(accountId: string, roleId: string) {
  const assignment = await prisma.accountRole.findFirst({
    where: {
      account_id: accountId,
      role_id: roleId,
      deleted_at: null,
    },
  });

  if (!assignment) {
    throw new NotFoundError("Role assignment not found");
  }

  return await prisma.accountRole.update({
    where: { id: assignment.id },
    data: { deleted_at: new Date() },
  });
}

/**
 * Get all available roles
 */
export async function getAllRoles() {
  return await prisma.role.findMany({
    where: { deleted_at: null },
    include: {
      permissions: {
        where: { deleted_at: null },
        include: {
          permission: true,
        },
      },
    },
    orderBy: { name: "asc" },
  });
}

/**
 * Create a new role
 */
export async function createRole(name: string, permissionIds?: string[]) {
  const role = await prisma.role.create({
    data: { name },
  });

  // Assign permissions if provided
  if (permissionIds && permissionIds.length > 0) {
    await Promise.all(
      permissionIds.map(permissionId =>
        prisma.rolePermission.create({
          data: {
            role_id: role.id,
            permission_id: permissionId,
          },
        })
      )
    );
  }

  return role;
}
