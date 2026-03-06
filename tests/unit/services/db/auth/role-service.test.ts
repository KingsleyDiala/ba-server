import { jest } from "@jest/globals";

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => {
  const messages = {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
    auth: {
      accountNotFound: () => "Account not found",
    },
    role: {
      cannotRemoveOwnRole: () => "Cannot remove own role",
      cannotRemoveSuperAdminRole: () => "Cannot remove SUPER_ADMIN role",
      cannotAssignSuperAdmin: () => "Cannot assign SUPER_ADMIN role",
      lastSuperAdmin: () => "Cannot remove last SUPER_ADMIN",
      userNotFound: () => "User not found",
      notFound: () => "Role not found",
      userNoEmail: () => "User has no email address",
      accountBelongsToAnotherUser: () => "This account already belongs to another user",
      nameExists: () => "A role with this name already exists",
      somePermissionsNotFound: () => "Some permissions not found",
      onlySuperAdminCanEditSystemRoles: () => "Only super administrators can edit system roles",
      systemRolesCannotBeDeleted: () => "System roles cannot be deleted",
      hasUsers: () => "Role cannot be deleted because it is assigned to users",
    },
  };
  return { __esModule: true, serviceMessages: messages, createServiceMessages: () => messages };
});

// Mock RBAC constants
jest.unstable_mockModule("../../../../../src/constants/rbac.js", () => ({
  __esModule: true,
  ROLES: { SUPER_ADMIN: "SUPER_ADMIN", ADMIN: "ADMIN" },
}));

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    user: {
      findFirst: jest.fn(),
    },
    role: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    accountRole: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    rolePermission: {
      create: jest.fn(),
      createMany: jest.fn(),
      updateMany: jest.fn(),
    },
    permission: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn((callback: any) =>
      callback({
        user: { findFirst: jest.fn() },
        role: { findFirst: jest.fn() },
        account: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
        accountRole: { findFirst: jest.fn(), create: jest.fn() },
      })
    ),
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;

const {
  getAccountRolesService,
  hasAccountRoles,
  hasAccountPermissions,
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
} = await import("../../../../../src/services/db/auth/role-service.js");

const { NotFoundError, BadRequestError } =
  await import("../../../../../src/middleware/appError.js");

describe("Role Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getAccountRolesService", () => {
    const mockAccountWithRoles = {
      id: "account-1",
      email: "test@example.com",
      account_roles: [
        {
          role: {
            id: "role-1",
            name: "admin",
            permissions: [
              {
                permission: {
                  name: "read_users",
                },
              },
              {
                permission: {
                  name: "write_users",
                },
              },
            ],
          },
        },
        {
          role: {
            id: "role-2",
            name: "user",
            permissions: [
              {
                permission: {
                  name: "read_profile",
                },
              },
            ],
          },
        },
      ],
    };

    it("should throw NotFoundError if account is not found", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(getAccountRolesService("nonexistent")).rejects.toThrow(NotFoundError);
      await expect(getAccountRolesService("nonexistent")).rejects.toThrow("Account not found");
    });

    it("should return account roles with permissions", async () => {
      prisma.account.findFirst.mockResolvedValue(mockAccountWithRoles);

      const result = await getAccountRolesService("account-1");

      expect(prisma.account.findFirst).toHaveBeenCalledWith({
        where: {
          id: "account-1",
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

      expect(result).toEqual({
        accountId: "account-1",
        roles: [
          {
            id: "role-1",
            name: "admin",
            permissions: ["read_users", "write_users"],
          },
          {
            id: "role-2",
            name: "user",
            permissions: ["read_profile"],
          },
        ],
      });
    });

    it("should filter out null roles", async () => {
      const mockAccountWithNullRole = {
        ...mockAccountWithRoles,
        account_roles: [
          ...mockAccountWithRoles.account_roles,
          {
            role: null,
          },
        ],
      };

      prisma.account.findFirst.mockResolvedValue(mockAccountWithNullRole);

      const result = await getAccountRolesService("account-1");

      expect(result.roles).toHaveLength(2);
      expect(result.roles.every(role => role.name)).toBe(true);
    });
  });

  describe("hasAccountRoles", () => {
    it("should return true if account has any of the required roles", async () => {
      prisma.accountRole.findMany.mockResolvedValue([{ role: { name: "admin" } }]);

      const result = await hasAccountRoles("account-1", ["admin", "moderator"]);

      expect(result).toBe(true);
    });

    it("should return false if account has none of the required roles", async () => {
      prisma.accountRole.findMany.mockResolvedValue([{ role: { name: "user" } }]);

      const result = await hasAccountRoles("account-1", ["admin", "moderator"]);

      expect(result).toBe(false);
    });
  });

  describe("hasAccountPermissions", () => {
    it("should return true if account has any of the required permissions", async () => {
      prisma.account.findFirst.mockResolvedValue({
        id: "account-1",
        account_roles: [
          {
            role: {
              id: "role-1",
              name: "admin",
              permissions: [
                {
                  permission: {
                    name: "read_users",
                  },
                },
                {
                  permission: {
                    name: "write_users",
                  },
                },
              ],
            },
          },
        ],
      });

      const result = await hasAccountPermissions("account-1", ["read_users", "delete_posts"]);

      expect(result).toBe(true);
    });

    it("should return false if account has none of the required permissions", async () => {
      prisma.account.findFirst.mockResolvedValue({
        id: "account-1",
        account_roles: [
          {
            role: {
              id: "role-1",
              name: "user",
              permissions: [
                {
                  permission: {
                    name: "read_profile",
                  },
                },
              ],
            },
          },
        ],
      });

      const result = await hasAccountPermissions("account-1", ["read_users", "delete_posts"]);

      expect(result).toBe(false);
    });

    it("should remove duplicate permissions", async () => {
      prisma.account.findFirst.mockResolvedValue({
        id: "account-1",
        account_roles: [
          {
            role: {
              id: "role-1",
              name: "admin",
              permissions: [
                {
                  permission: {
                    name: "read_users",
                  },
                },
              ],
            },
          },
          {
            role: {
              id: "role-2",
              name: "moderator",
              permissions: [
                {
                  permission: {
                    name: "read_users", // Duplicate permission
                  },
                },
              ],
            },
          },
        ],
      });

      const result = await hasAccountPermissions("account-1", ["read_users"]);

      expect(result).toBe(true);
    });
  });

  describe("assignRoleToAccount", () => {
    const mockAccount = { id: "account-1", email: "test@example.com" };
    const mockRole = { id: "role-1", name: "admin" };
    const mockAssignment = { id: "assignment-1", account_id: "account-1", role_id: "role-1" };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.role.findFirst.mockResolvedValue(mockRole);
      prisma.accountRole.findFirst.mockResolvedValue(null); // No existing assignment
      prisma.accountRole.create.mockResolvedValue(mockAssignment);
    });

    it("should throw NotFoundError if account is not found", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(assignRoleToAccount("nonexistent", "role-1")).rejects.toThrow(NotFoundError);
      await expect(assignRoleToAccount("nonexistent", "role-1")).rejects.toThrow(
        "Account not found"
      );
    });

    it("should throw NotFoundError if role is not found", async () => {
      prisma.role.findFirst.mockResolvedValue(null);

      await expect(assignRoleToAccount("account-1", "nonexistent")).rejects.toThrow(NotFoundError);
      await expect(assignRoleToAccount("account-1", "nonexistent")).rejects.toThrow(
        "Role not found"
      );
    });

    it("should return existing assignment if role already assigned", async () => {
      const existingAssignment = {
        id: "existing-assignment",
        account_id: "account-1",
        role_id: "role-1",
      };
      prisma.accountRole.findFirst.mockResolvedValue(existingAssignment);

      const result = await assignRoleToAccount("account-1", "role-1");

      expect(prisma.accountRole.create).not.toHaveBeenCalled();
      expect(result).toEqual(existingAssignment);
    });

    it("should create new role assignment successfully", async () => {
      const result = await assignRoleToAccount("account-1", "role-1");

      expect(prisma.accountRole.create).toHaveBeenCalledWith({
        data: {
          account_id: "account-1",
          role_id: "role-1",
        },
      });
      expect(result).toEqual(mockAssignment);
    });
  });

  describe("assignRoleToUser", () => {
    const mockUser = {
      id: "user-1",
      email: "test@example.com",
      email_verified: true,
      accounts: [],
    };
    const mockUserWithAccount = {
      ...mockUser,
      accounts: [{ id: "account-1", email: "test@example.com" }],
    };
    const mockRole = { id: "role-1", name: "ADMIN" };
    const mockAccountRole = { id: "ar-1", account_id: "account-1", role_id: "role-1" };
    const mockNewAccount = { id: "account-new", email: "test@example.com", userId: "user-1" };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should throw NotFoundError if user not found", async () => {
      const mockTx = {
        user: { findFirst: jest.fn().mockResolvedValue(null) },
        role: { findFirst: jest.fn() },
        account: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
        accountRole: { findFirst: jest.fn(), create: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback: any) => callback(mockTx));

      await expect(assignRoleToUser("nonexistent", "role-1", "en")).rejects.toThrow(NotFoundError);
      await expect(assignRoleToUser("nonexistent", "role-1", "en")).rejects.toThrow(
        "User not found"
      );
    });

    it("should throw NotFoundError if role not found", async () => {
      const mockTx = {
        user: { findFirst: jest.fn().mockResolvedValue(mockUser) },
        role: { findFirst: jest.fn().mockResolvedValue(null) },
        account: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
        accountRole: { findFirst: jest.fn(), create: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback: any) => callback(mockTx));

      await expect(assignRoleToUser("user-1", "nonexistent", "en")).rejects.toThrow(NotFoundError);
      await expect(assignRoleToUser("user-1", "nonexistent", "en")).rejects.toThrow(
        "Role not found"
      );
    });

    it("should throw BadRequestError if user has no email", async () => {
      const userWithoutEmail = { ...mockUser, email: null, accounts: [] };
      const mockTx = {
        user: { findFirst: jest.fn().mockResolvedValue(userWithoutEmail) },
        role: { findFirst: jest.fn().mockResolvedValue(mockRole) },
        account: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
        accountRole: { findFirst: jest.fn(), create: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback: any) => callback(mockTx));

      await expect(assignRoleToUser("user-1", "role-1", "en")).rejects.toThrow(BadRequestError);
      await expect(assignRoleToUser("user-1", "role-1", "en")).rejects.toThrow(
        "User has no email address"
      );
    });

    it("should assign role to existing account", async () => {
      const mockTx = {
        user: { findFirst: jest.fn().mockResolvedValue(mockUserWithAccount) },
        role: { findFirst: jest.fn().mockResolvedValue(mockRole) },
        account: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
        accountRole: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue(mockAccountRole),
        },
      };
      prisma.$transaction.mockImplementation((callback: any) => callback(mockTx));

      const result = await assignRoleToUser("user-1", "role-1", "en");

      expect(mockTx.accountRole.create).toHaveBeenCalledWith({
        data: {
          account_id: "account-1",
          role_id: "role-1",
        },
      });
      expect(result).toEqual({ accountRole: mockAccountRole, accountCreated: false });
    });

    it("should create new account if user has no account", async () => {
      const mockTx = {
        user: { findFirst: jest.fn().mockResolvedValue(mockUser) },
        role: { findFirst: jest.fn().mockResolvedValue(mockRole) },
        account: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue(mockNewAccount),
          update: jest.fn(),
        },
        accountRole: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue(mockAccountRole),
        },
      };
      prisma.$transaction.mockImplementation((callback: any) => callback(mockTx));

      const result = await assignRoleToUser("user-1", "role-1", "en");

      expect(mockTx.account.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          email: "test@example.com",
          entity_type: "USER",
          entity_id: "user-1",
          userId: "user-1",
          is_active: true,
        }),
      });
      expect(result.accountCreated).toBe(true);
    });

    it("should link existing account with same email if it has no userId", async () => {
      const existingAccount = { id: "existing-account", email: "test@example.com", userId: null };
      const mockTx = {
        user: { findFirst: jest.fn().mockResolvedValue(mockUser) },
        role: { findFirst: jest.fn().mockResolvedValue(mockRole) },
        account: {
          findFirst: jest.fn().mockResolvedValue(existingAccount),
          create: jest.fn(),
          update: jest.fn().mockResolvedValue({ ...existingAccount, userId: "user-1" }),
        },
        accountRole: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue(mockAccountRole),
        },
      };
      prisma.$transaction.mockImplementation((callback: any) => callback(mockTx));

      const result = await assignRoleToUser("user-1", "role-1", "en");

      expect(mockTx.account.update).toHaveBeenCalledWith({
        where: { id: "existing-account" },
        data: { userId: "user-1" },
      });
      expect(result.accountCreated).toBe(false);
    });

    it("should throw BadRequestError if account belongs to another user", async () => {
      const existingAccountWithDifferentUser = {
        id: "existing-account",
        email: "test@example.com",
        userId: "other-user-id",
      };
      const mockTx = {
        user: { findFirst: jest.fn().mockResolvedValue(mockUser) },
        role: { findFirst: jest.fn().mockResolvedValue(mockRole) },
        account: {
          findFirst: jest.fn().mockResolvedValue(existingAccountWithDifferentUser),
          create: jest.fn(),
          update: jest.fn(),
        },
        accountRole: { findFirst: jest.fn(), create: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback: any) => callback(mockTx));

      await expect(assignRoleToUser("user-1", "role-1", "en")).rejects.toThrow(BadRequestError);
      // Uses fallback message in test environment
      await expect(assignRoleToUser("user-1", "role-1", "en")).rejects.toThrow(
        "already belongs to another user"
      );
    });

    it("should return existing assignment if role already assigned", async () => {
      const existingAssignment = { id: "existing-ar", account_id: "account-1", role_id: "role-1" };
      const mockTx = {
        user: { findFirst: jest.fn().mockResolvedValue(mockUserWithAccount) },
        role: { findFirst: jest.fn().mockResolvedValue(mockRole) },
        account: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
        accountRole: {
          findFirst: jest.fn().mockResolvedValue(existingAssignment),
          create: jest.fn(),
        },
      };
      prisma.$transaction.mockImplementation((callback: any) => callback(mockTx));

      const result = await assignRoleToUser("user-1", "role-1", "en");

      expect(mockTx.accountRole.create).not.toHaveBeenCalled();
      expect(result).toEqual({ accountRole: existingAssignment, accountCreated: false });
    });

    it("should return proper error message when user not found", async () => {
      const mockTx = {
        user: { findFirst: jest.fn().mockResolvedValue(null) },
        role: { findFirst: jest.fn() },
        account: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
        accountRole: { findFirst: jest.fn(), create: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback: any) => callback(mockTx));

      // Test with English - uses fallback message in test environment
      await expect(assignRoleToUser("nonexistent", "role-1", "en")).rejects.toThrow(
        "User not found"
      );
    });
  });

  describe("removeRoleFromAccount", () => {
    const mockAssignment = {
      id: "assignment-1",
      account_id: "account-1",
      role_id: "role-1",
      deleted_at: null,
      role: { name: "ADMIN" },
    };

    beforeEach(() => {
      prisma.accountRole.findFirst.mockResolvedValue(mockAssignment);
      prisma.accountRole.update.mockResolvedValue({ ...mockAssignment, deleted_at: new Date() });
    });

    it("should throw NotFoundError if role assignment is not found", async () => {
      prisma.accountRole.findFirst.mockResolvedValue(null);

      await expect(removeRoleFromAccount("account-1", "role-1")).rejects.toThrow(NotFoundError);
      await expect(removeRoleFromAccount("account-1", "role-1")).rejects.toThrow(
        "Role assignment not found"
      );
    });

    it("should soft delete role assignment successfully", async () => {
      const result = await removeRoleFromAccount("account-1", "role-1");

      expect(prisma.accountRole.findFirst).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          role_id: "role-1",
          deleted_at: null,
        },
        include: {
          role: { select: { name: true } },
        },
      });

      expect(prisma.accountRole.update).toHaveBeenCalledWith({
        where: { id: "assignment-1" },
        data: { deleted_at: expect.any(Date) },
      });

      expect(result.deleted_at).toBeInstanceOf(Date);
    });
  });

  describe("getAllRoles", () => {
    const mockRoles = [
      {
        id: "role-1",
        name: "admin",
        permissions: [
          {
            permission: {
              id: "perm-1",
              name: "read_users",
            },
          },
        ],
      },
      {
        id: "role-2",
        name: "user",
        permissions: [
          {
            permission: {
              id: "perm-2",
              name: "read_profile",
            },
          },
        ],
      },
    ];

    it("should return all active roles with permissions", async () => {
      prisma.role.findMany.mockResolvedValue(mockRoles);

      const result = await getAllRoles();

      expect(prisma.role.findMany).toHaveBeenCalledWith({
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

      expect(result).toEqual(mockRoles);
    });
  });

  describe("createRole", () => {
    const mockRole = { id: "role-1", name: "new-role" };

    beforeEach(() => {
      prisma.role.create.mockResolvedValue(mockRole);
      prisma.rolePermission.create.mockResolvedValue({
        id: "role-perm-1",
        role_id: "role-1",
        permission_id: "perm-1",
      });
    });

    it("should create role without permissions", async () => {
      const result = await createRole("new-role");

      expect(prisma.role.create).toHaveBeenCalledWith({
        data: { name: "new-role" },
      });

      expect(prisma.rolePermission.create).not.toHaveBeenCalled();
      expect(result).toEqual(mockRole);
    });

    it("should create role with permissions", async () => {
      const permissionIds = ["perm-1", "perm-2"];

      const result = await createRole("new-role", permissionIds);

      expect(prisma.role.create).toHaveBeenCalledWith({
        data: { name: "new-role" },
      });

      expect(prisma.rolePermission.create).toHaveBeenCalledTimes(2);
      expect(prisma.rolePermission.create).toHaveBeenCalledWith({
        data: {
          role_id: "role-1",
          permission_id: "perm-1",
        },
      });
      expect(prisma.rolePermission.create).toHaveBeenCalledWith({
        data: {
          role_id: "role-1",
          permission_id: "perm-2",
        },
      });

      expect(result).toEqual(mockRole);
    });

    it("should create role with empty permissions array", async () => {
      const result = await createRole("new-role", []);

      expect(prisma.role.create).toHaveBeenCalledWith({
        data: { name: "new-role" },
      });

      expect(prisma.rolePermission.create).not.toHaveBeenCalled();
      expect(result).toEqual(mockRole);
    });
  });

  // ============================================================================
  // NEW RBAC MANAGEMENT FUNCTION TESTS
  // ============================================================================

  describe("getAllRolesWithPermissions", () => {
    const mockRolesWithAccounts = [
      {
        id: "role-1",
        name: "ADMIN",
        description: "Administrator role",
        is_system: true,
        updated_at: new Date("2024-01-01"),
        permissions: [
          {
            permission: {
              id: "perm-1",
              name: "READ_USERS",
              description: "View users",
              category: "user_management",
            },
          },
          {
            permission: {
              id: "perm-2",
              name: "UPDATE_USERS",
              description: "Edit users",
              category: "user_management",
            },
          },
        ],
        accounts: [{ id: "account-1" }, { id: "account-2" }],
      },
      {
        id: "role-2",
        name: "CUSTOM_ROLE",
        description: "Custom role",
        is_system: false,
        updated_at: new Date("2024-01-02"),
        permissions: [
          {
            permission: {
              id: "perm-1",
              name: "READ_USERS",
              description: "View users",
              category: "user_management",
            },
          },
        ],
        accounts: [],
      },
    ];

    it("should return all roles with permissions and user counts", async () => {
      prisma.role.findMany.mockResolvedValue(mockRolesWithAccounts);

      const result = await getAllRolesWithPermissions();

      expect(prisma.role.findMany).toHaveBeenCalledWith({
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

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        id: "role-1",
        name: "ADMIN",
        description: "Administrator role",
        is_system: true,
        created_at: mockRolesWithAccounts[0].updated_at,
        updated_at: mockRolesWithAccounts[0].updated_at,
        permissions: [
          {
            id: "perm-1",
            name: "READ_USERS",
            description: "View users",
            category: "user_management",
          },
          {
            id: "perm-2",
            name: "UPDATE_USERS",
            description: "Edit users",
            category: "user_management",
          },
        ],
        user_count: 2,
      });
      expect(result[1].user_count).toBe(0);
    });

    it("should return empty array when no roles exist", async () => {
      prisma.role.findMany.mockResolvedValue([]);

      const result = await getAllRolesWithPermissions();

      expect(result).toEqual([]);
    });
  });

  describe("getRoleById", () => {
    const mockRoleWithPermissions = {
      id: "role-1",
      name: "ADMIN",
      description: "Administrator role",
      is_system: true,
      updated_at: new Date("2024-01-01"),
      permissions: [
        {
          permission: {
            id: "perm-1",
            name: "READ_USERS",
            description: "View users",
            category: "user_management",
          },
        },
      ],
      accounts: [{ id: "account-1" }],
    };

    it("should return role with permissions and user count", async () => {
      prisma.role.findFirst.mockResolvedValue(mockRoleWithPermissions);

      const result = await getRoleById("role-1");

      expect(prisma.role.findFirst).toHaveBeenCalledWith({
        where: { id: "role-1", deleted_at: null },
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

      expect(result).toEqual({
        id: "role-1",
        name: "ADMIN",
        description: "Administrator role",
        is_system: true,
        created_at: mockRoleWithPermissions.updated_at,
        updated_at: mockRoleWithPermissions.updated_at,
        permissions: [
          {
            id: "perm-1",
            name: "READ_USERS",
            description: "View users",
            category: "user_management",
          },
        ],
        user_count: 1,
      });
    });

    it("should return null when role is not found", async () => {
      prisma.role.findFirst.mockResolvedValue(null);

      const result = await getRoleById("nonexistent");

      expect(result).toBeNull();
    });
  });

  describe("createRoleWithPermissions", () => {
    const mockCreatedRole = {
      id: "role-1",
      name: "NEW_ROLE",
      description: "A new custom role",
      is_system: false,
      updated_at: new Date("2024-01-01"),
      permissions: [
        {
          permission: {
            id: "perm-1",
            name: "READ_USERS",
            description: "View users",
            category: "user_management",
          },
        },
      ],
      accounts: [],
    };

    beforeEach(() => {
      prisma.role.findFirst.mockResolvedValue(null); // No existing role with same name
      prisma.role.create.mockResolvedValue(mockCreatedRole);
      prisma.permission.findMany.mockResolvedValue([
        {
          id: "perm-1",
          name: "READ_USERS",
          description: "View users",
          category: "user_management",
        },
      ]);
      prisma.rolePermission.createMany.mockResolvedValue({ count: 1 });
    });

    it("should create a new role with permissions", async () => {
      // Mock for getRoleById call after creation
      prisma.role.findFirst
        .mockResolvedValueOnce(null) // First call - check for existing role
        .mockResolvedValueOnce(mockCreatedRole); // Second call - getRoleById

      const result = await createRoleWithPermissions(
        {
          name: "NEW_ROLE",
          description: "A new custom role",
          permission_ids: ["perm-1"],
        },
        "en"
      );

      expect(prisma.role.create).toHaveBeenCalledWith({
        data: {
          name: "NEW_ROLE",
          description: "A new custom role",
          is_system: false,
        },
      });

      expect(prisma.rolePermission.createMany).toHaveBeenCalledWith({
        data: [{ role_id: "role-1", permission_id: "perm-1" }],
      });

      expect(result.name).toBe("NEW_ROLE");
      expect(result.is_system).toBe(false);
    });

    it("should throw BadRequestError if role name already exists", async () => {
      prisma.role.findFirst.mockResolvedValue({ id: "existing-role", name: "NEW_ROLE" });

      await expect(
        createRoleWithPermissions(
          {
            name: "NEW_ROLE",
            description: "A new role",
            permission_ids: ["perm-1"],
          },
          "en"
        )
      ).rejects.toThrow(BadRequestError);

      await expect(
        createRoleWithPermissions(
          {
            name: "NEW_ROLE",
            description: "A new role",
            permission_ids: ["perm-1"],
          },
          "en"
        )
      ).rejects.toThrow("A role with this name already exists");
    });

    it("should throw BadRequestError if some permissions are not found", async () => {
      prisma.role.findFirst.mockResolvedValue(null);
      prisma.permission.findMany.mockResolvedValue([{ id: "perm-1", name: "READ_USERS" }]); // Only returns 1 permission, but we're asking for 2

      await expect(
        createRoleWithPermissions(
          {
            name: "NEW_ROLE",
            description: "A new role",
            permission_ids: ["perm-1", "perm-nonexistent"],
          },
          "en"
        )
      ).rejects.toThrow(BadRequestError);

      await expect(
        createRoleWithPermissions(
          {
            name: "NEW_ROLE",
            description: "A new role",
            permission_ids: ["perm-1", "perm-nonexistent"],
          },
          "en"
        )
      ).rejects.toThrow("Some permissions not found");
    });

    it("should return error message when role name exists with language de", async () => {
      prisma.role.findFirst.mockResolvedValue({ id: "existing-role", name: "NEW_ROLE" });

      // In test environment, fallback returns English; in production, i18n returns German
      await expect(
        createRoleWithPermissions(
          {
            name: "NEW_ROLE",
            description: "A new role",
            permission_ids: ["perm-1"],
          },
          "de"
        )
      ).rejects.toThrow("A role with this name already exists");
    });
  });

  describe("updateRoleService", () => {
    const mockCustomRole = {
      id: "role-1",
      name: "CUSTOM_ROLE",
      description: "A custom role",
      is_system: false,
      updated_at: new Date("2024-01-01"),
    };

    const mockUpdatedRole = {
      ...mockCustomRole,
      name: "UPDATED_ROLE",
      permissions: [
        {
          permission: {
            id: "perm-1",
            name: "READ_USERS",
            description: "View users",
            category: "user_management",
          },
        },
      ],
      accounts: [],
    };

    beforeEach(() => {
      prisma.role.update.mockResolvedValue(mockUpdatedRole);
      prisma.permission.findMany.mockResolvedValue([
        {
          id: "perm-1",
          name: "READ_USERS",
          description: "View users",
          category: "user_management",
        },
      ]);
      prisma.rolePermission.updateMany.mockResolvedValue({ count: 0 });
      prisma.rolePermission.createMany.mockResolvedValue({ count: 1 });
    });

    it("should update custom role name and description", async () => {
      prisma.role.findFirst
        .mockResolvedValueOnce(mockCustomRole) // First call - get role to check if system
        .mockResolvedValueOnce(null) // Second call - check for name conflict
        .mockResolvedValueOnce(mockUpdatedRole); // Third call - getRoleById

      const result = await updateRoleService(
        "role-1",
        {
          name: "UPDATED_ROLE",
          description: "Updated description",
        },
        "account-1",
        "en"
      );

      expect(prisma.role.update).toHaveBeenCalledWith({
        where: { id: "role-1" },
        data: {
          name: "UPDATED_ROLE",
          description: "Updated description",
        },
      });

      expect(result.name).toBe("UPDATED_ROLE");
    });

    it("should throw NotFoundError if role not found", async () => {
      prisma.role.findFirst.mockResolvedValue(null);

      await expect(
        updateRoleService("nonexistent", { name: "NEW_NAME" }, "account-1", "en")
      ).rejects.toThrow(NotFoundError);

      await expect(
        updateRoleService("nonexistent", { name: "NEW_NAME" }, "account-1", "en")
      ).rejects.toThrow("Role not found");
    });

    it("should throw BadRequestError when non-SUPER_ADMIN tries to update system role", async () => {
      const systemRole = { ...mockCustomRole, is_system: true };
      prisma.role.findFirst.mockResolvedValue(systemRole);
      // Mock account has no SUPER_ADMIN role
      prisma.account.findFirst.mockResolvedValue({
        id: "account-1",
        account_roles: [{ role: { id: "role-2", name: "ADMIN", permissions: [] } }],
      });

      await expect(
        updateRoleService("role-1", { name: "NEW_NAME" }, "account-1", "en")
      ).rejects.toThrow(BadRequestError);

      await expect(
        updateRoleService("role-1", { name: "NEW_NAME" }, "account-1", "en")
      ).rejects.toThrow("Only super administrators can edit system roles");
    });

    it("should allow SUPER_ADMIN to update system role", async () => {
      const systemRole = { ...mockCustomRole, is_system: true };
      prisma.role.findFirst
        .mockResolvedValueOnce(systemRole) // First call - get role to check if system
        .mockResolvedValueOnce(null) // Second call - check for name conflict
        .mockResolvedValueOnce({ ...mockUpdatedRole, is_system: true }); // Third call - getRoleById
      // Mock account has SUPER_ADMIN role
      prisma.account.findFirst.mockResolvedValue({
        id: "account-1",
        account_roles: [{ role: { id: "role-super", name: "SUPER_ADMIN", permissions: [] } }],
      });

      const result = await updateRoleService("role-1", { name: "UPDATED_ROLE" }, "account-1", "en");

      expect(prisma.role.update).toHaveBeenCalled();
      expect(result.name).toBe("UPDATED_ROLE");
    });

    it("should throw BadRequestError if new name conflicts with existing role", async () => {
      // Create a fresh custom role mock for this test
      const nonSystemRole = { ...mockCustomRole, is_system: false };
      prisma.role.findFirst
        .mockResolvedValueOnce(nonSystemRole) // First call - get role to check if system
        .mockResolvedValueOnce({ id: "other-role", name: "EXISTING_NAME" }) // Second call - name conflict
        .mockResolvedValueOnce(nonSystemRole) // Third call (repeat for second assertion)
        .mockResolvedValueOnce({ id: "other-role", name: "EXISTING_NAME" }); // Fourth call

      await expect(
        updateRoleService("role-1", { name: "EXISTING_NAME" }, "account-1", "en")
      ).rejects.toThrow(BadRequestError);

      await expect(
        updateRoleService("role-1", { name: "EXISTING_NAME" }, "account-1", "en")
      ).rejects.toThrow("A role with this name already exists");
    });

    it("should update permissions when permission_ids provided", async () => {
      prisma.role.findFirst
        .mockResolvedValueOnce(mockCustomRole)
        .mockResolvedValueOnce(mockUpdatedRole);

      // Mock transaction to execute callback with mock tx
      const mockTxUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
      const mockTxCreateMany = jest.fn().mockResolvedValue({ count: 1 });
      prisma.$transaction.mockImplementation((callback: any) =>
        callback({
          rolePermission: {
            updateMany: mockTxUpdateMany,
            createMany: mockTxCreateMany,
          },
        })
      );

      await updateRoleService(
        "role-1",
        {
          permission_ids: ["perm-1"],
        },
        "account-1",
        "en"
      );

      // Should soft delete existing permissions (using transaction)
      expect(mockTxUpdateMany).toHaveBeenCalledWith({
        where: { role_id: "role-1", deleted_at: null },
        data: { deleted_at: expect.any(Date) },
      });

      // Should create new permissions (using transaction)
      expect(mockTxCreateMany).toHaveBeenCalledWith({
        data: [{ role_id: "role-1", permission_id: "perm-1" }],
      });
    });

    it("should return error message when role not found with language de", async () => {
      prisma.role.findFirst.mockResolvedValue(null);

      // In test environment, fallback returns English; in production, i18n returns German
      await expect(
        updateRoleService("nonexistent", { name: "NEW_NAME" }, "account-1", "de")
      ).rejects.toThrow("Role not found");
    });
  });

  describe("deleteRoleService", () => {
    const mockCustomRole = {
      id: "role-1",
      name: "CUSTOM_ROLE",
      description: "A custom role",
      is_system: false,
      accounts: [],
    };

    beforeEach(() => {
      prisma.role.update.mockResolvedValue({ ...mockCustomRole, deleted_at: new Date() });
      prisma.rolePermission.updateMany.mockResolvedValue({ count: 0 });
    });

    it("should soft delete custom role successfully", async () => {
      prisma.role.findFirst.mockResolvedValue(mockCustomRole);

      await deleteRoleService("role-1", "en");

      expect(prisma.role.update).toHaveBeenCalledWith({
        where: { id: "role-1" },
        data: { deleted_at: expect.any(Date) },
      });

      expect(prisma.rolePermission.updateMany).toHaveBeenCalledWith({
        where: { role_id: "role-1", deleted_at: null },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw NotFoundError if role not found", async () => {
      prisma.role.findFirst.mockResolvedValue(null);

      await expect(deleteRoleService("nonexistent", "en")).rejects.toThrow(NotFoundError);
      await expect(deleteRoleService("nonexistent", "en")).rejects.toThrow("Role not found");
    });

    it("should throw BadRequestError when trying to delete system role", async () => {
      const systemRole = { ...mockCustomRole, is_system: true };
      prisma.role.findFirst.mockResolvedValue(systemRole);

      await expect(deleteRoleService("role-1", "en")).rejects.toThrow(BadRequestError);
      await expect(deleteRoleService("role-1", "en")).rejects.toThrow(
        "System roles cannot be deleted"
      );
    });

    it("should throw BadRequestError when role has assigned users", async () => {
      const roleWithUsers = { ...mockCustomRole, accounts: [{ id: "account-1" }] };
      prisma.role.findFirst.mockResolvedValue(roleWithUsers);

      await expect(deleteRoleService("role-1", "en")).rejects.toThrow(BadRequestError);
      await expect(deleteRoleService("role-1", "en")).rejects.toThrow(
        "Role cannot be deleted because it is assigned to users"
      );
    });

    it("should return error message when role not found with language de", async () => {
      prisma.role.findFirst.mockResolvedValue(null);

      // In test environment, fallback returns English; in production, i18n returns German
      await expect(deleteRoleService("nonexistent", "de")).rejects.toThrow("Role not found");
    });

    it("should return error for system role deletion with language de", async () => {
      const systemRole = { ...mockCustomRole, is_system: true };
      prisma.role.findFirst.mockResolvedValue(systemRole);

      // In test environment, fallback returns English; in production, i18n returns German
      await expect(deleteRoleService("role-1", "de")).rejects.toThrow(
        "System roles cannot be deleted"
      );
    });
  });

  describe("getAllPermissionsGrouped", () => {
    const mockPermissions = [
      { id: "perm-1", name: "READ_USERS", description: "View users", category: "user_management" },
      {
        id: "perm-2",
        name: "UPDATE_USERS",
        description: "Edit users",
        category: "user_management",
      },
      {
        id: "perm-3",
        name: "READ_STUDENTS",
        description: "View students",
        category: "student_management",
      },
      { id: "perm-4", name: "MANAGE_SYSTEM", description: "Manage system", category: null },
    ];

    it("should return permissions grouped by category", async () => {
      prisma.permission.findMany.mockResolvedValue(mockPermissions);

      const result = await getAllPermissionsGrouped();

      expect(prisma.permission.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        orderBy: [{ category: "asc" }, { name: "asc" }],
      });

      expect(result).toHaveLength(3);

      // Find the user_management group
      const userManagementGroup = result.find(g => g.category === "user_management");
      expect(userManagementGroup).toBeDefined();
      expect(userManagementGroup!.permissions).toHaveLength(2);

      // Find the student_management group
      const studentManagementGroup = result.find(g => g.category === "student_management");
      expect(studentManagementGroup).toBeDefined();
      expect(studentManagementGroup!.permissions).toHaveLength(1);

      // Find the 'other' group (null category)
      const otherGroup = result.find(g => g.category === "other");
      expect(otherGroup).toBeDefined();
      expect(otherGroup!.permissions).toHaveLength(1);
    });

    it("should return empty array when no permissions exist", async () => {
      prisma.permission.findMany.mockResolvedValue([]);

      const result = await getAllPermissionsGrouped();

      expect(result).toEqual([]);
    });

    it("should sort groups alphabetically by category", async () => {
      prisma.permission.findMany.mockResolvedValue(mockPermissions);

      const result = await getAllPermissionsGrouped();

      const categories = result.map(g => g.category);
      const sortedCategories = [...categories].sort((a, b) => a.localeCompare(b));
      expect(categories).toEqual(sortedCategories);
    });
  });

  describe("getAllPermissionsFlat", () => {
    const mockPermissions = [
      { id: "perm-1", name: "READ_USERS", description: "View users", category: "user_management" },
      {
        id: "perm-2",
        name: "UPDATE_USERS",
        description: "Edit users",
        category: "user_management",
      },
      {
        id: "perm-3",
        name: "READ_STUDENTS",
        description: "View students",
        category: "student_management",
      },
    ];

    it("should return flat list of permissions", async () => {
      prisma.permission.findMany.mockResolvedValue(mockPermissions);

      const result = await getAllPermissionsFlat();

      expect(prisma.permission.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        orderBy: [{ category: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          description: true,
          category: true,
        },
      });

      expect(result).toEqual(mockPermissions);
    });

    it("should return empty array when no permissions exist", async () => {
      prisma.permission.findMany.mockResolvedValue([]);

      const result = await getAllPermissionsFlat();

      expect(result).toEqual([]);
    });
  });
});

// Import getAccountPermissions for testing
const { getAccountPermissions } =
  await import("../../../../../src/services/db/auth/role-service.js");

describe("getAccountPermissions", () => {
  it("should return all permissions for SUPER_ADMIN regardless of assigned permissions", async () => {
    const allPermissions = [
      { id: "perm-1", name: "READ_USERS", description: "View users", category: "user_management" },
      {
        id: "perm-2",
        name: "UPDATE_USERS",
        description: "Edit users",
        category: "user_management",
      },
      {
        id: "perm-3",
        name: "DELETE_USERS",
        description: "Delete users",
        category: "user_management",
      },
      {
        id: "perm-4",
        name: "READ_STUDENTS",
        description: "View students",
        category: "student_management",
      },
    ];

    // Account with SUPER_ADMIN role but only one permission assigned
    prisma.account.findFirst.mockResolvedValue({
      id: "account-1",
      account_roles: [
        {
          role: {
            id: "role-1",
            name: "SUPER_ADMIN",
            permissions: [
              {
                permission: { name: "READ_USERS" },
              },
            ],
          },
        },
      ],
    });

    // All permissions in the system
    prisma.permission.findMany.mockResolvedValue(allPermissions);

    const result = await getAccountPermissions("account-1");

    // SUPER_ADMIN should get ALL permissions, not just the assigned one
    expect(result).toContain("READ_USERS");
    expect(result).toContain("UPDATE_USERS");
    expect(result).toContain("DELETE_USERS");
    expect(result).toContain("READ_STUDENTS");
    expect(result).toHaveLength(4);
  });

  it("should return only assigned permissions for non-SUPER_ADMIN accounts", async () => {
    prisma.account.findFirst.mockResolvedValue({
      id: "account-1",
      account_roles: [
        {
          role: {
            id: "role-1",
            name: "ADMIN",
            permissions: [
              {
                permission: { name: "READ_USERS" },
              },
              {
                permission: { name: "UPDATE_USERS" },
              },
            ],
          },
        },
      ],
    });

    const result = await getAccountPermissions("account-1");

    expect(result).toContain("READ_USERS");
    expect(result).toContain("UPDATE_USERS");
    expect(result).toHaveLength(2);
  });

  it("should deduplicate permissions from multiple roles", async () => {
    prisma.account.findFirst.mockResolvedValue({
      id: "account-1",
      account_roles: [
        {
          role: {
            id: "role-1",
            name: "ADMIN",
            permissions: [
              { permission: { name: "READ_USERS" } },
              { permission: { name: "UPDATE_USERS" } },
            ],
          },
        },
        {
          role: {
            id: "role-2",
            name: "MODERATOR",
            permissions: [
              { permission: { name: "READ_USERS" } }, // Duplicate
              { permission: { name: "DELETE_POSTS" } },
            ],
          },
        },
      ],
    });

    const result = await getAccountPermissions("account-1");

    expect(result).toContain("READ_USERS");
    expect(result).toContain("UPDATE_USERS");
    expect(result).toContain("DELETE_POSTS");
    // READ_USERS should only appear once
    expect(result.filter(p => p === "READ_USERS")).toHaveLength(1);
  });
});

describe("hasAccountPermissions - SUPER_ADMIN bypass", () => {
  it("should return true for SUPER_ADMIN even if required permission is not explicitly assigned", async () => {
    // Account with SUPER_ADMIN role but WITHOUT the specific permission assigned
    prisma.account.findFirst.mockResolvedValue({
      id: "account-1",
      account_roles: [
        {
          role: {
            id: "role-1",
            name: "SUPER_ADMIN",
            permissions: [], // No permissions explicitly assigned
          },
        },
      ],
    });

    const result = await hasAccountPermissions("account-1", [
      "DELETE_ENTIRE_DATABASE",
      "SOME_SPECIAL_PERMISSION",
    ]);

    // SUPER_ADMIN should always return true
    expect(result).toBe(true);
  });
});

describe("getAllRolesWithPermissions - SUPER_ADMIN optimization", () => {
  it("should fetch all permissions when SUPER_ADMIN role is present", async () => {
    const allPermissions = [
      { id: "perm-1", name: "READ_USERS", description: "View users", category: "user_management" },
      {
        id: "perm-2",
        name: "UPDATE_USERS",
        description: "Edit users",
        category: "user_management",
      },
    ];

    const rolesWithSuperAdmin = [
      {
        id: "role-1",
        name: "SUPER_ADMIN",
        description: "Super Administrator",
        is_system: true,
        updated_at: new Date("2024-01-01"),
        permissions: [],
        accounts: [{ id: "account-1" }],
      },
      {
        id: "role-2",
        name: "USER",
        description: "Regular user",
        is_system: false,
        updated_at: new Date("2024-01-02"),
        permissions: [
          {
            permission: {
              id: "perm-1",
              name: "READ_USERS",
              description: "View users",
              category: "user_management",
            },
          },
        ],
        accounts: [],
      },
    ];

    prisma.role.findMany.mockResolvedValue(rolesWithSuperAdmin);
    prisma.permission.findMany.mockResolvedValue(allPermissions);

    const result = await getAllRolesWithPermissions();

    // SUPER_ADMIN should have all permissions
    const superAdminRole = result.find(r => r.name === "SUPER_ADMIN");
    expect(superAdminRole).toBeDefined();
    expect(superAdminRole!.permissions).toHaveLength(2);
    expect(superAdminRole!.permissions.map(p => p.name)).toContain("READ_USERS");
    expect(superAdminRole!.permissions.map(p => p.name)).toContain("UPDATE_USERS");

    // Regular user should only have assigned permissions
    const userRole = result.find(r => r.name === "USER");
    expect(userRole).toBeDefined();
    expect(userRole!.permissions).toHaveLength(1);
    expect(userRole!.permissions[0].name).toBe("READ_USERS");
  });

  it("should not fetch all permissions when no SUPER_ADMIN role exists", async () => {
    const rolesWithoutSuperAdmin = [
      {
        id: "role-1",
        name: "ADMIN",
        description: "Administrator",
        is_system: true,
        updated_at: new Date("2024-01-01"),
        permissions: [
          {
            permission: {
              id: "perm-1",
              name: "READ_USERS",
              description: "View users",
              category: "user_management",
            },
          },
        ],
        accounts: [{ id: "account-1" }],
      },
    ];

    prisma.role.findMany.mockResolvedValue(rolesWithoutSuperAdmin);

    await getAllRolesWithPermissions();

    // Should not call permission.findMany when no SUPER_ADMIN
    expect(prisma.permission.findMany).not.toHaveBeenCalled();
  });
});

describe("getRoleById - SUPER_ADMIN permissions", () => {
  it("should return all permissions for SUPER_ADMIN role", async () => {
    const allPermissions = [
      { id: "perm-1", name: "READ_USERS", description: "View users", category: "user_management" },
      {
        id: "perm-2",
        name: "UPDATE_USERS",
        description: "Edit users",
        category: "user_management",
      },
      {
        id: "perm-3",
        name: "DELETE_USERS",
        description: "Delete users",
        category: "user_management",
      },
    ];

    const superAdminRole = {
      id: "role-1",
      name: "SUPER_ADMIN",
      description: "Super Administrator",
      is_system: true,
      updated_at: new Date("2024-01-01"),
      permissions: [], // No permissions explicitly assigned
      accounts: [{ id: "account-1" }],
    };

    prisma.role.findFirst.mockResolvedValue(superAdminRole);
    prisma.permission.findMany.mockResolvedValue(allPermissions);

    const result = await getRoleById("role-1");

    expect(result).toBeDefined();
    expect(result!.name).toBe("SUPER_ADMIN");
    // SUPER_ADMIN should have all permissions from the database
    expect(result!.permissions).toHaveLength(3);
    expect(result!.permissions.map(p => p.name)).toContain("READ_USERS");
    expect(result!.permissions.map(p => p.name)).toContain("UPDATE_USERS");
    expect(result!.permissions.map(p => p.name)).toContain("DELETE_USERS");
  });

  it("should return only assigned permissions for non-SUPER_ADMIN role", async () => {
    const adminRole = {
      id: "role-2",
      name: "ADMIN",
      description: "Administrator",
      is_system: true,
      updated_at: new Date("2024-01-01"),
      permissions: [
        {
          permission: {
            id: "perm-1",
            name: "READ_USERS",
            description: "View users",
            category: "user_management",
          },
        },
      ],
      accounts: [{ id: "account-1" }],
    };

    prisma.role.findFirst.mockResolvedValue(adminRole);

    const result = await getRoleById("role-2");

    expect(result).toBeDefined();
    expect(result!.name).toBe("ADMIN");
    // Non-SUPER_ADMIN should only have assigned permissions
    expect(result!.permissions).toHaveLength(1);
    expect(result!.permissions[0].name).toBe("READ_USERS");
    // Should not call permission.findMany for non-SUPER_ADMIN
    expect(prisma.permission.findMany).not.toHaveBeenCalled();
  });
});

describe("updateRoleService - additional permission validation", () => {
  it("should throw BadRequestError when some permission_ids are invalid", async () => {
    const mockCustomRole = {
      id: "role-1",
      name: "CUSTOM_ROLE",
      description: "A custom role",
      is_system: false,
    };

    prisma.role.findFirst.mockResolvedValue(mockCustomRole);
    // Return only 1 permission but we're asking for 2
    prisma.permission.findMany.mockResolvedValue([
      { id: "perm-1", name: "READ_USERS", description: "View users", category: "user_management" },
    ]);

    await expect(
      updateRoleService(
        "role-1",
        { permission_ids: ["perm-1", "perm-nonexistent"] },
        "account-1",
        "en"
      )
    ).rejects.toThrow(BadRequestError);

    await expect(
      updateRoleService(
        "role-1",
        { permission_ids: ["perm-1", "perm-nonexistent"] },
        "account-1",
        "en"
      )
    ).rejects.toThrow("Some permissions not found");
  });

  it("should return error message for invalid permissions with language de", async () => {
    const mockCustomRole = {
      id: "role-1",
      name: "CUSTOM_ROLE",
      description: "A custom role",
      is_system: false,
    };

    prisma.role.findFirst.mockResolvedValue(mockCustomRole);
    prisma.permission.findMany.mockResolvedValue([]);

    // In test environment, fallback returns English; in production, i18n returns German
    await expect(
      updateRoleService("role-1", { permission_ids: ["perm-1"] }, "account-1", "de")
    ).rejects.toThrow("Some permissions not found");
  });
});

describe("createRoleWithPermissions - empty permissions array", () => {
  it("should create role without calling createMany when permission_ids is empty", async () => {
    const mockCreatedRole = {
      id: "role-1",
      name: "EMPTY_ROLE",
      description: "A role with no permissions",
      is_system: false,
      updated_at: new Date("2024-01-01"),
      permissions: [],
      accounts: [],
    };

    prisma.role.findFirst
      .mockResolvedValueOnce(null) // Check for existing role
      .mockResolvedValueOnce(mockCreatedRole); // getRoleById
    prisma.role.create.mockResolvedValue(mockCreatedRole);
    prisma.permission.findMany.mockResolvedValue([]); // Empty array for validation

    const result = await createRoleWithPermissions(
      {
        name: "EMPTY_ROLE",
        description: "A role with no permissions",
        permission_ids: [],
      },
      "en"
    );

    expect(prisma.rolePermission.createMany).not.toHaveBeenCalled();
    expect(result.name).toBe("EMPTY_ROLE");
  });
});
