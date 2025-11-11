import { jest } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: jest.fn(),
    },
    role: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
    accountRole: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    rolePermission: {
      create: jest.fn(),
    },
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;

const {
  getAccountRolesService,
  hasAccountRoles,
  hasAccountPermissions,
  assignRoleToAccount,
  removeRoleFromAccount,
  getAllRoles,
  createRole,
} = await import("../../../../../src/services/db/auth/role-service.js");

const { NotFoundError } = await import("../../../../../src/middleware/appError.js");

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
      const mockRolesResponse = {
        accountId: "account-1",
        roles: [
          { id: "role-1", name: "admin", permissions: [] },
          { id: "role-2", name: "user", permissions: [] },
        ],
      };

      prisma.account.findFirst.mockResolvedValue({
        id: "account-1",
        account_roles: [],
      });

      // Mock getAccountRolesService by mocking the account response
      prisma.account.findFirst.mockResolvedValue({
        id: "account-1",
        account_roles: [
          {
            role: {
              id: "role-1",
              name: "admin",
              permissions: [],
            },
          },
        ],
      });

      const result = await hasAccountRoles("account-1", ["admin", "moderator"]);

      expect(result).toBe(true);
    });

    it("should return false if account has none of the required roles", async () => {
      prisma.account.findFirst.mockResolvedValue({
        id: "account-1",
        account_roles: [
          {
            role: {
              id: "role-1",
              name: "user",
              permissions: [],
            },
          },
        ],
      });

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

  describe("removeRoleFromAccount", () => {
    const mockAssignment = {
      id: "assignment-1",
      account_id: "account-1",
      role_id: "role-1",
      deleted_at: null,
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
});
