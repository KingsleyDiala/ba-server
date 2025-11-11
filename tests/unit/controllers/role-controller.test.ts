import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock role service
jest.unstable_mockModule("../../../src/services/db/auth/role-service.js", () => ({
  __esModule: true,
  getAccountRolesService: jest.fn(),
  assignRoleToAccount: jest.fn(),
  removeRoleFromAccount: jest.fn(),
  getAllRoles: jest.fn(),
  createRole: jest.fn(),
}));

// Mock session service
jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  createAuditLogService: jest.fn(),
}));

// Mock translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    role: {
      assigned: () => "Role assigned successfully",
      removed: () => "Role removed successfully",
      created: () => "Role created successfully",
    },
    error: {
      role: {
        accountIdRequired: () => "Account ID is required",
        accountIdAndRoleIdRequired: () => "Account ID and Role ID are required",
      },
    },
  })),
}));

// Import mocked services
const roleService = (await import("../../../src/services/db/auth/role-service.js")) as any;
const sessionService = (await import("../../../src/services/db/auth/session-service.js")) as any;

// Import controller functions
const { getAccountRoles, assignRole, removeRole, getRoles, createNewRole } = await import(
  "../../../src/controllers/role-controller.js"
);

describe("Role Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      ip: "127.0.0.1",
      get: jest.fn().mockReturnValue("Mozilla/5.0"),
      user: { id: "user-1" },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getAccountRoles", () => {
    const mockRoles = [
      {
        id: "role-1",
        name: "Admin",
        permissions: [
          { id: "perm-1", name: "READ_USERS" },
          { id: "perm-2", name: "WRITE_USERS" },
        ],
      },
      {
        id: "role-2",
        name: "User",
        permissions: [{ id: "perm-1", name: "READ_USERS" }],
      },
    ];

    beforeEach(() => {
      roleService.getAccountRolesService.mockResolvedValue(mockRoles);
    });

    it("should get account roles by param accountId", async () => {
      mockReq.params = { accountId: "account-1" };

      await getAccountRoles(mockReq, mockRes, mockNext);

      expect(roleService.getAccountRolesService).toHaveBeenCalledWith("account-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockRoles,
      });
    });

    it("should get account roles by user id when no param provided", async () => {
      await getAccountRoles(mockReq, mockRes, mockNext);

      expect(roleService.getAccountRolesService).toHaveBeenCalledWith("user-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockRoles,
      });
    });

    it("should return error when no account ID is available", async () => {
      mockReq.user = null;
      mockReq.params = {};

      await getAccountRoles(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Account ID is required",
      });
    });
  });

  describe("assignRole", () => {
    const mockAssignment = {
      id: "assignment-1",
      account_id: "account-1",
      role_id: "role-1",
      assigned_at: new Date(),
    };

    beforeEach(() => {
      roleService.assignRoleToAccount.mockResolvedValue(mockAssignment);
      sessionService.createAuditLogService.mockResolvedValue({});
    });

    it("should assign role successfully", async () => {
      mockReq.body = {
        accountId: "account-1",
        roleId: "role-1",
      };

      await assignRole(mockReq, mockRes, mockNext);

      expect(roleService.assignRoleToAccount).toHaveBeenCalledWith("account-1", "role-1");

      expect(sessionService.createAuditLogService).toHaveBeenCalledWith({
        account_id: "user-1",
        action: "ROLE_ASSIGNED",
        entity: "AccountRole",
        entity_id: "assignment-1",
        new_values: { account_id: "account-1", role_id: "role-1" },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role assigned successfully",
        data: mockAssignment,
      });
    });

    it("should return error when accountId is missing", async () => {
      mockReq.body = {
        roleId: "role-1",
      };

      await assignRole(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Account ID and Role ID are required",
      });
    });

    it("should return error when roleId is missing", async () => {
      mockReq.body = {
        accountId: "account-1",
      };

      await assignRole(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Account ID and Role ID are required",
      });
    });

    it("should handle assignment without user for audit log", async () => {
      mockReq.body = {
        accountId: "account-1",
        roleId: "role-1",
      };
      mockReq.user = null;

      await assignRole(mockReq, mockRes, mockNext);

      expect(roleService.assignRoleToAccount).toHaveBeenCalledWith("account-1", "role-1");
      expect(sessionService.createAuditLogService).not.toHaveBeenCalled();

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role assigned successfully",
        data: mockAssignment,
      });
    });
  });

  describe("removeRole", () => {
    beforeEach(() => {
      roleService.removeRoleFromAccount.mockResolvedValue(true);
      sessionService.createAuditLogService.mockResolvedValue({});
    });

    it("should remove role successfully", async () => {
      mockReq.body = {
        accountId: "account-1",
        roleId: "role-1",
      };

      await removeRole(mockReq, mockRes, mockNext);

      expect(roleService.removeRoleFromAccount).toHaveBeenCalledWith("account-1", "role-1");

      expect(sessionService.createAuditLogService).toHaveBeenCalledWith({
        account_id: "user-1",
        action: "ROLE_REMOVED",
        entity: "AccountRole",
        old_values: { account_id: "account-1", role_id: "role-1" },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role removed successfully",
      });
    });

    it("should return error when accountId is missing", async () => {
      mockReq.body = {
        roleId: "role-1",
      };

      await removeRole(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Account ID and Role ID are required",
      });
    });

    it("should return error when roleId is missing", async () => {
      mockReq.body = {
        accountId: "account-1",
      };

      await removeRole(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Account ID and Role ID are required",
      });
    });

    it("should handle removal without user for audit log", async () => {
      mockReq.body = {
        accountId: "account-1",
        roleId: "role-1",
      };
      mockReq.user = null;

      await removeRole(mockReq, mockRes, mockNext);

      expect(roleService.removeRoleFromAccount).toHaveBeenCalledWith("account-1", "role-1");
      expect(sessionService.createAuditLogService).not.toHaveBeenCalled();

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role removed successfully",
      });
    });
  });

  describe("getRoles", () => {
    const mockRoles = [
      {
        id: "role-1",
        name: "Admin",
        description: "Administrator role",
        permissions: [
          { id: "perm-1", name: "READ_USERS" },
          { id: "perm-2", name: "WRITE_USERS" },
        ],
      },
      {
        id: "role-2",
        name: "User",
        description: "Regular user role",
        permissions: [{ id: "perm-1", name: "READ_USERS" }],
      },
    ];

    beforeEach(() => {
      roleService.getAllRoles.mockResolvedValue(mockRoles);
    });

    it("should get all roles successfully", async () => {
      await getRoles(mockReq, mockRes, mockNext);

      expect(roleService.getAllRoles).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockRoles,
      });
    });
  });

  describe("createNewRole", () => {
    const mockRole = {
      id: "role-1",
      name: "New Role",
      description: "A new role",
      permissions: [{ id: "perm-1", name: "READ_USERS" }],
    };

    beforeEach(() => {
      roleService.createRole.mockResolvedValue(mockRole);
      sessionService.createAuditLogService.mockResolvedValue({});
    });

    it("should create role successfully with permissions", async () => {
      mockReq.body = {
        name: "New Role",
        description: "A new role",
        permissionIds: ["perm-1"],
      };

      await createNewRole(mockReq, mockRes, mockNext);

      expect(roleService.createRole).toHaveBeenCalledWith("New Role", ["perm-1"]);

      expect(sessionService.createAuditLogService).toHaveBeenCalledWith({
        account_id: "user-1",
        action: "ROLE_CREATED",
        entity: "Role",
        entity_id: "role-1",
        new_values: { name: "New Role", permissionIds: ["perm-1"] },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      });

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role created successfully",
        data: mockRole,
      });
    });

    it("should create role successfully without permissions", async () => {
      mockReq.body = {
        name: "Simple Role",
        description: "A simple role",
      };

      const mockSimpleRole = {
        id: "role-2",
        name: "Simple Role",
        description: "A simple role",
        permissions: [],
      };

      roleService.createRole.mockResolvedValue(mockSimpleRole);

      await createNewRole(mockReq, mockRes, mockNext);

      expect(roleService.createRole).toHaveBeenCalledWith("Simple Role", undefined);

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role created successfully",
        data: mockSimpleRole,
      });
    });

    it("should handle role creation without user for audit log", async () => {
      mockReq.body = {
        name: "New Role",
        description: "A new role",
        permissionIds: ["perm-1"],
      };
      mockReq.user = null;

      await createNewRole(mockReq, mockRes, mockNext);

      expect(roleService.createRole).toHaveBeenCalledWith("New Role", ["perm-1"]);

      expect(sessionService.createAuditLogService).not.toHaveBeenCalled();

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role created successfully",
        data: mockRole,
      });
    });
  });
});
