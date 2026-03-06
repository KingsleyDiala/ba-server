import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "../../../middleware/appError.js";
import { createServiceMessages } from "../../../utils/service-translation-helper.js";
import type { AccountRole } from "@prisma/client";
import { ROLES } from "../../../constants/rbac.js";

// Types for role management
export interface CreateRoleData {
  name: string;
  description?: string;
  permission_ids: string[];
}

export interface UpdateRoleData {
  name?: string;
  description?: string;
  permission_ids?: string[];
}

export interface RoleWithPermissions {
  id: string;
  name: string;
  description: string | null;
  is_system: boolean;
  created_at: Date | null;
  updated_at: Date | null;
  permissions: {
    id: string;
    name: string;
    description: string | null;
    category: string | null;
  }[];
  user_count: number;
}

export interface PermissionGrouped {
  category: string;
  permissions: {
    id: string;
    name: string;
    description: string | null;
  }[];
}

// =============================================================================
// Safety Helpers — prevent catastrophic account management actions
// =============================================================================

/**
 * Get the role names for an account (lightweight query for safety checks)
 */
async function getAccountRoleNames(accountId: string): Promise<string[]> {
  const accountRoles = await prisma.accountRole.findMany({
    where: { account_id: accountId, deleted_at: null },
    include: { role: { select: { name: true } } },
  });
  return accountRoles.map(ar => ar.role.name);
}

/**
 * Check if an account holds a specific role
 */
async function accountHasRole(accountId: string, roleName: string): Promise<boolean> {
  const roles = await getAccountRoleNames(accountId);
  return roles.includes(roleName);
}

/**
 * Count how many active accounts hold a given role name
 */
async function countAccountsWithRole(roleName: string): Promise<number> {
  return prisma.accountRole.count({
    where: {
      deleted_at: null,
      role: { name: roleName, deleted_at: null },
      account: { deleted_at: null, is_active: true },
    },
  });
}

/**
 * Helper function to get all permissions from database
 * Used to ensure SUPER_ADMIN always has all permissions
 */
async function getAllPermissionsFromDb() {
  return await prisma.permission.findMany({
    where: { deleted_at: null },
    select: {
      id: true,
      name: true,
      description: true,
      category: true,
    },
  });
}

/**
 * Get account roles with their permissions
 */
export async function getAccountRolesService(accountId: string, language: string = "de") {
  const sm = createServiceMessages(language);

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
    throw new NotFoundError(sm.auth.accountNotFound());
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
 * SUPER_ADMIN always passes any role check
 *
 * Uses a lightweight query that only fetches role names (no permissions tree).
 */
export async function hasAccountRoles(
  accountId: string,
  requiredRoles: string[]
): Promise<boolean> {
  // Lightweight query — only fetch role names, skip permissions tree
  const accountRoles = await prisma.accountRole.findMany({
    where: { account_id: accountId, deleted_at: null },
    select: { role: { select: { name: true } } },
  });
  const accountRoleNames = accountRoles.map(ar => ar.role.name);

  // SUPER_ADMIN bypass - always satisfies any role requirement
  if (accountRoleNames.includes(ROLES.SUPER_ADMIN)) {
    return true;
  }

  // Check if account has any of the required roles
  return requiredRoles.some(role => accountRoleNames.includes(role));
}

/**
 * Check if account has specific permission(s)
 * SUPER_ADMIN always has all permissions
 */
export async function hasAccountPermissions(
  accountId: string,
  requiredPermissions: string[]
): Promise<boolean> {
  const accountRoles = await getAccountRolesService(accountId);

  // SUPER_ADMIN bypass - always has all permissions
  const isSuperAdmin = accountRoles.roles.some(role => role.name === ROLES.SUPER_ADMIN);
  if (isSuperAdmin) {
    return true;
  }

  // Get all permissions from all roles
  const accountPermissions = accountRoles.roles
    .flatMap(role => role.permissions)
    .filter((permission, index, array) => array.indexOf(permission) === index); // Remove duplicates

  // Check if account has any of the required permissions
  return requiredPermissions.some(permission => accountPermissions.includes(permission));
}

/**
 * Get all permissions for an account (for sending to client on login)
 * SUPER_ADMIN always gets all permissions
 */
export async function getAccountPermissions(accountId: string): Promise<string[]> {
  const accountRoles = await getAccountRolesService(accountId);

  // SUPER_ADMIN bypass - always has all permissions
  const isSuperAdmin = accountRoles.roles.some(role => role.name === ROLES.SUPER_ADMIN);
  if (isSuperAdmin) {
    const allPermissions = await getAllPermissionsFromDb();
    return allPermissions.map(p => p.name);
  }

  // Get all permissions from all roles and remove duplicates
  const permissions = accountRoles.roles
    .flatMap(role => role.permissions)
    .filter((permission, index, array) => array.indexOf(permission) === index);

  return permissions;
}

/**
 * Assign role to account — with safety guards
 */
export async function assignRoleToAccount(
  accountId: string,
  roleId: string,
  performerAccountId?: string,
  language: string = "de"
) {
  const sm = createServiceMessages(language);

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

  // Safety: only SUPER_ADMIN can assign the SUPER_ADMIN role
  if (role.name === ROLES.SUPER_ADMIN && performerAccountId) {
    const performerIsSuperAdmin = await accountHasRole(performerAccountId, ROLES.SUPER_ADMIN);
    if (!performerIsSuperAdmin) {
      throw new BadRequestError(sm.role.cannotAssignSuperAdmin());
    }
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
 * Result type for assignRoleToUser function
 */
export interface AssignRoleToUserResult {
  accountRole: AccountRole;
  accountCreated: boolean;
}

/**
 * Assign role to user (creates Account if user doesn't have one)
 * This allows assigning roles to users who don't have login accounts yet.
 *
 * Uses a database transaction to ensure atomicity of account creation and role assignment.
 * Includes security checks to prevent unauthorized account linking.
 */
export async function assignRoleToUser(
  userId: string,
  roleId: string,
  language: string = "de",
  performerAccountId?: string
): Promise<AssignRoleToUserResult> {
  const sm = createServiceMessages(language);

  // Safety: only SUPER_ADMIN can assign the SUPER_ADMIN role
  const role = await prisma.role.findFirst({
    where: { id: roleId, deleted_at: null },
    select: { name: true },
  });

  if (role?.name === ROLES.SUPER_ADMIN && performerAccountId) {
    const performerIsSuperAdmin = await accountHasRole(performerAccountId, ROLES.SUPER_ADMIN);
    if (!performerIsSuperAdmin) {
      throw new BadRequestError(sm.role.cannotAssignSuperAdmin());
    }
  }

  // Perform all operations in a transaction for atomicity
  return await prisma.$transaction(async tx => {
    // Check if user exists
    const user = await tx.user.findFirst({
      where: { id: userId, deleted_at: null },
      include: {
        accounts: {
          where: { deleted_at: null },
          take: 1,
        },
      },
    });

    if (!user) {
      throw new NotFoundError(sm.role.userNotFound());
    }

    // Check if role exists
    const role = await tx.role.findFirst({
      where: { id: roleId, deleted_at: null },
    });

    if (!role) {
      throw new NotFoundError(sm.role.notFound());
    }

    let account = user.accounts[0];
    let accountCreated = false;

    // If user doesn't have an account, create one
    if (!account) {
      if (!user.email) {
        throw new BadRequestError(sm.role.userNoEmail());
      }

      // Check if an account with this email already exists
      const existingAccountWithEmail = await tx.account.findFirst({
        where: { email: user.email, deleted_at: null },
      });

      if (existingAccountWithEmail) {
        // SECURITY CHECK: Verify the account doesn't already belong to a different user
        if (existingAccountWithEmail.userId && existingAccountWithEmail.userId !== user.id) {
          throw new BadRequestError(sm.role.accountBelongsToAnotherUser());
        }

        // Link the existing account to this user (only if it has no userId or same userId)
        await tx.account.update({
          where: { id: existingAccountWithEmail.id },
          data: { userId: user.id },
        });
        account = existingAccountWithEmail;
      } else {
        // Create a new account for this user
        account = await tx.account.create({
          data: {
            email: user.email,
            entity_type: "USER",
            entity_id: user.id,
            userId: user.id,
            is_active: true,
            email_verified: !!user.email_verified,
          },
        });
        accountCreated = true;
      }
    }

    // Check if role already assigned
    const existingAssignment = await tx.accountRole.findFirst({
      where: {
        account_id: account.id,
        role_id: roleId,
        deleted_at: null,
      },
    });

    if (existingAssignment) {
      return { accountRole: existingAssignment, accountCreated };
    }

    // Assign role
    const accountRole = await tx.accountRole.create({
      data: {
        account_id: account.id,
        role_id: roleId,
      },
    });

    return { accountRole, accountCreated };
  });
}

/**
 * Remove role from account (soft delete) — with safety guards
 */
export async function removeRoleFromAccount(
  accountId: string,
  roleId: string,
  performerAccountId?: string,
  language: string = "de"
) {
  const sm = createServiceMessages(language);

  // Safety: prevent removing a role from your own account
  if (performerAccountId && accountId === performerAccountId) {
    throw new BadRequestError(sm.role.cannotRemoveOwnRole());
  }

  const assignment = await prisma.accountRole.findFirst({
    where: {
      account_id: accountId,
      role_id: roleId,
      deleted_at: null,
    },
    include: {
      role: { select: { name: true } },
    },
  });

  if (!assignment) {
    throw new NotFoundError("Role assignment not found");
  }

  // Safety: only SUPER_ADMIN can remove the SUPER_ADMIN role from someone
  if (assignment.role.name === ROLES.SUPER_ADMIN) {
    if (performerAccountId) {
      const performerIsSuperAdmin = await accountHasRole(performerAccountId, ROLES.SUPER_ADMIN);
      if (!performerIsSuperAdmin) {
        throw new BadRequestError(sm.role.cannotRemoveSuperAdminRole());
      }
    }

    // Safety: prevent removing the last SUPER_ADMIN
    const superAdminCount = await countAccountsWithRole(ROLES.SUPER_ADMIN);
    if (superAdminCount <= 1) {
      throw new BadRequestError(sm.role.lastSuperAdmin());
    }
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
 * Create a new role (legacy function kept for backward compatibility)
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

// ============================================================================
// NEW FUNCTIONS FOR FULL RBAC MANAGEMENT
// ============================================================================

/**
 * Get all roles with their permissions and user counts
 * SUPER_ADMIN always gets all permissions
 */
export async function getAllRolesWithPermissions(): Promise<RoleWithPermissions[]> {
  const roles = await prisma.role.findMany({
    where: { deleted_at: null },
    include: {
      permissions: {
        where: { deleted_at: null },
        include: {
          permission: true,
        },
      },
      accounts: {
        where: { deleted_at: null },
      },
    },
    orderBy: [{ is_system: "desc" }, { name: "asc" }],
  });

  // Only fetch all permissions if SUPER_ADMIN role is present (N+1 optimization)
  const hasSuperAdmin = roles.some(role => role.name === ROLES.SUPER_ADMIN);
  const allPermissions = hasSuperAdmin ? await getAllPermissionsFromDb() : [];

  return roles.map(role => {
    // SUPER_ADMIN always gets all permissions
    const permissions =
      role.name === ROLES.SUPER_ADMIN
        ? allPermissions
        : role.permissions.map(rp => ({
            id: rp.permission.id,
            name: rp.permission.name,
            description: rp.permission.description,
            category: rp.permission.category,
          }));

    return {
      id: role.id,
      name: role.name,
      description: role.description,
      is_system: role.is_system,
      created_at: role.updated_at, // Using updated_at since no created_at field
      updated_at: role.updated_at,
      permissions,
      user_count: role.accounts.length,
    };
  });
}

/**
 * Get a single role by ID with its permissions
 * SUPER_ADMIN always gets all permissions
 */
export async function getRoleById(roleId: string): Promise<RoleWithPermissions | null> {
  const role = await prisma.role.findFirst({
    where: { id: roleId, deleted_at: null },
    include: {
      permissions: {
        where: { deleted_at: null },
        include: {
          permission: true,
        },
      },
      accounts: {
        where: { deleted_at: null },
      },
    },
  });

  if (!role) {
    return null;
  }

  // SUPER_ADMIN always gets all permissions
  let permissions;
  if (role.name === ROLES.SUPER_ADMIN) {
    permissions = await getAllPermissionsFromDb();
  } else {
    permissions = role.permissions.map(rp => ({
      id: rp.permission.id,
      name: rp.permission.name,
      description: rp.permission.description,
      category: rp.permission.category,
    }));
  }

  return {
    id: role.id,
    name: role.name,
    description: role.description,
    is_system: role.is_system,
    created_at: role.updated_at,
    updated_at: role.updated_at,
    permissions,
    user_count: role.accounts.length,
  };
}

/**
 * Create a new custom role with permissions
 */
export async function createRoleWithPermissions(
  data: CreateRoleData,
  language: string = "de"
): Promise<RoleWithPermissions> {
  const sm = createServiceMessages(language);

  // Check if role name already exists
  const existingRole = await prisma.role.findFirst({
    where: { name: data.name, deleted_at: null },
  });

  if (existingRole) {
    throw new BadRequestError(sm.role.nameExists());
  }

  // Verify all permission IDs exist
  const permissions = await prisma.permission.findMany({
    where: { id: { in: data.permission_ids }, deleted_at: null },
  });

  if (permissions.length !== data.permission_ids.length) {
    throw new BadRequestError(sm.role.somePermissionsNotFound());
  }

  // Create the role (custom roles have is_system = false by default)
  const role = await prisma.role.create({
    data: {
      name: data.name,
      description: data.description,
      is_system: false,
    },
  });

  // Assign permissions
  if (data.permission_ids.length > 0) {
    await prisma.rolePermission.createMany({
      data: data.permission_ids.map(permissionId => ({
        role_id: role.id,
        permission_id: permissionId,
      })),
    });
  }

  // Return the created role with permissions
  const createdRole = await getRoleById(role.id);
  if (!createdRole) {
    throw new NotFoundError("Failed to retrieve created role");
  }

  return createdRole;
}

/**
 * Update a role
 * - Custom roles can be updated by any admin
 * - System roles can ONLY be updated by SUPER_ADMIN
 */
export async function updateRoleService(
  roleId: string,
  data: UpdateRoleData,
  accountId: string,
  language: string = "de"
): Promise<RoleWithPermissions> {
  const sm = createServiceMessages(language);

  // Get the role
  const role = await prisma.role.findFirst({
    where: { id: roleId, deleted_at: null },
  });

  if (!role) {
    throw new NotFoundError(sm.role.notFound());
  }

  // Check if it's a system role - only SUPER_ADMIN can edit
  if (role.is_system) {
    const accountRoles = await getAccountRolesService(accountId);
    const isSuperAdmin = accountRoles.roles.some(r => r.name === ROLES.SUPER_ADMIN);

    if (!isSuperAdmin) {
      throw new BadRequestError(sm.role.onlySuperAdminCanEditSystemRoles());
    }
  }

  // Check if new name conflicts with existing role
  if (data.name && data.name !== role.name) {
    const existingRole = await prisma.role.findFirst({
      where: { name: data.name, deleted_at: null },
    });

    if (existingRole) {
      throw new BadRequestError(sm.role.nameExists());
    }
  }

  // Update role basic info
  await prisma.role.update({
    where: { id: roleId },
    data: {
      name: data.name ?? role.name,
      description: data.description ?? role.description,
    },
  });

  // Update permissions if provided
  if (data.permission_ids !== undefined) {
    // Verify all permission IDs exist
    const permissions = await prisma.permission.findMany({
      where: { id: { in: data.permission_ids }, deleted_at: null },
    });

    if (permissions.length !== data.permission_ids.length) {
      throw new BadRequestError(sm.role.somePermissionsNotFound());
    }

    // Use transaction to ensure atomicity of permission updates
    await prisma.$transaction(async tx => {
      // Remove all existing permissions (soft delete)
      await tx.rolePermission.updateMany({
        where: { role_id: roleId, deleted_at: null },
        data: { deleted_at: new Date() },
      });

      // Add new permissions
      if (data.permission_ids!.length > 0) {
        await tx.rolePermission.createMany({
          data: data.permission_ids!.map(permissionId => ({
            role_id: roleId,
            permission_id: permissionId,
          })),
        });
      }
    });
  }

  // Return updated role
  const updatedRole = await getRoleById(roleId);
  if (!updatedRole) {
    throw new NotFoundError("Failed to retrieve updated role");
  }

  return updatedRole;
}

/**
 * Delete a role (only custom roles can be deleted)
 */
export async function deleteRoleService(roleId: string, language: string = "de"): Promise<void> {
  const sm = createServiceMessages(language);

  // Get the role
  const role = await prisma.role.findFirst({
    where: { id: roleId, deleted_at: null },
    include: {
      accounts: {
        where: { deleted_at: null },
      },
    },
  });

  if (!role) {
    throw new NotFoundError(sm.role.notFound());
  }

  // Check if it's a system role
  if (role.is_system) {
    throw new BadRequestError(sm.role.systemRolesCannotBeDeleted());
  }

  // Check if role has assigned users
  if (role.accounts.length > 0) {
    throw new BadRequestError(sm.role.hasUsers());
  }

  // Soft delete the role
  await prisma.role.update({
    where: { id: roleId },
    data: { deleted_at: new Date() },
  });

  // Soft delete all role permissions
  await prisma.rolePermission.updateMany({
    where: { role_id: roleId, deleted_at: null },
    data: { deleted_at: new Date() },
  });
}

/**
 * Get all permissions grouped by category
 */
export async function getAllPermissionsGrouped(): Promise<PermissionGrouped[]> {
  const permissions = await prisma.permission.findMany({
    where: { deleted_at: null },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });

  // Group permissions by category
  const groupedMap = new Map<string, PermissionGrouped>();

  for (const permission of permissions) {
    const category = permission.category || "other";

    if (!groupedMap.has(category)) {
      groupedMap.set(category, {
        category,
        permissions: [],
      });
    }

    groupedMap.get(category)!.permissions.push({
      id: permission.id,
      name: permission.name,
      description: permission.description,
    });
  }

  // Convert to array and sort by category
  return Array.from(groupedMap.values()).sort((a, b) => a.category.localeCompare(b.category));
}

/**
 * Get all permissions as a flat array
 */
export async function getAllPermissionsFlat() {
  return await prisma.permission.findMany({
    where: { deleted_at: null },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      description: true,
      category: true,
    },
  });
}
