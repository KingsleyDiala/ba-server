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
  assignRoleToUser: jest.fn(),
  removeRoleFromAccount: jest.fn(),
  getAllRoles: jest.fn(),
  createRole: jest.fn(),
  getAllRolesWithPermissions: jest.fn(),
  getRoleById: jest.fn(),
  createRoleWithPermissions: jest.fn(),
  updateRoleService: jest.fn(),
  deleteRoleService: jest.fn(),
  getAllPermissionsGrouped: jest.fn(),
  getAllPermissionsFlat: jest.fn(),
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
      updated: () => "Role updated successfully",
      deleted: () => "Role deleted successfully",
    },
    error: {
      auth: {
        authenticationRequired: () => "Authentication required",
      },
      role: {
        accountIdRequired: () => "Account ID is required",
        accountIdAndRoleIdRequired: () => "Account ID and Role ID are required",
        notFound: () => "Role not found",
        roleNameRequired: () => "Role name is required",
      },
    },
  })),
}));

// Import mocked services
const roleService = (await import("../../../src/services/db/auth/role-service.js")) as any;
const sessionService = (await import("../../../src/services/db/auth/session-service.js")) as any;

// Import controller functions
const {
  getAccountRoles,
  assignRole,
  removeRole,
  getRoles,
  createNewRole,
  getAllRolesController,
  getRoleByIdController,
  createRoleController,
  updateRoleController,
  deleteRoleController,
  getAllPermissionsController,
} = await import("../../../src/controllers/role-controller.js");

describe("Role Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      ip: "127.0.0.1",
      get: jest.fn().mockReturnValue("Mozilla/5.0"),
      user: { id: "user-1" },
      account: { id: "account-1" },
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
          { id: "perm-2", name: "UPDATE_USERS" },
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

      expect(roleService.assignRoleToAccount).toHaveBeenCalledWith("account-1", "role-1", "user-1", "en");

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

      expect(roleService.assignRoleToAccount).toHaveBeenCalledWith("account-1", "role-1", undefined, "en");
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

      expect(roleService.removeRoleFromAccount).toHaveBeenCalledWith("account-1", "role-1", "user-1", "en");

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

      expect(roleService.removeRoleFromAccount).toHaveBeenCalledWith("account-1", "role-1", undefined, "en");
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
          { id: "perm-2", name: "UPDATE_USERS" },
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

  // ============================================================================
  // NEW RBAC MANAGEMENT CONTROLLER TESTS
  // ============================================================================

  describe("getAllRolesController", () => {
    const mockRolesWithPermissions = [
      {
        id: "role-1",
        name: "ADMIN",
        description: "Administrator role",
        is_system: true,
        permissions: [
          { id: "perm-1", name: "READ_USERS", description: "View users", category: "user_management" },
        ],
        user_count: 2,
      },
      {
        id: "role-2",
        name: "CUSTOM_ROLE",
        description: "Custom role",
        is_system: false,
        permissions: [],
        user_count: 0,
      },
    ];

    beforeEach(() => {
      roleService.getAllRolesWithPermissions.mockResolvedValue(mockRolesWithPermissions);
    });

    it("should get all roles with permissions and user counts", async () => {
      await getAllRolesController(mockReq, mockRes, mockNext);

      expect(roleService.getAllRolesWithPermissions).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockRolesWithPermissions,
      });
    });
  });

  describe("getRoleByIdController", () => {
    const mockRole = {
      id: "role-1",
      name: "ADMIN",
      description: "Administrator role",
      is_system: true,
      permissions: [
        { id: "perm-1", name: "READ_USERS", description: "View users", category: "user_management" },
      ],
      user_count: 2,
    };

    it("should get role by ID successfully", async () => {
      roleService.getRoleById.mockResolvedValue(mockRole);
      mockReq.params = { id: "role-1" };

      await getRoleByIdController(mockReq, mockRes, mockNext);

      expect(roleService.getRoleById).toHaveBeenCalledWith("role-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockRole,
      });
    });

    it("should return 404 when role not found", async () => {
      roleService.getRoleById.mockResolvedValue(null);
      mockReq.params = { id: "nonexistent" };

      await getRoleByIdController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Role not found",
      });
    });
  });

  describe("createRoleController", () => {
    const mockCreatedRole = {
      id: "role-1",
      name: "NEW_ROLE",
      description: "A new custom role",
      is_system: false,
      permissions: [
        { id: "perm-1", name: "READ_USERS", description: "View users", category: "user_management" },
      ],
      user_count: 0,
    };

    beforeEach(() => {
      roleService.createRoleWithPermissions.mockResolvedValue(mockCreatedRole);
      sessionService.createAuditLogService.mockResolvedValue({});
    });

    it("should create role with permissions successfully", async () => {
      mockReq.body = {
        name: "NEW_ROLE",
        description: "A new custom role",
        permission_ids: ["perm-1"],
      };

      await createRoleController(mockReq, mockRes, mockNext);

      expect(roleService.createRoleWithPermissions).toHaveBeenCalledWith(
        {
          name: "NEW_ROLE",
          description: "A new custom role",
          permission_ids: ["perm-1"],
        },
        "en"
      );

      expect(sessionService.createAuditLogService).toHaveBeenCalledWith({
        account_id: "user-1",
        action: "ROLE_CREATED",
        entity: "Role",
        entity_id: "role-1",
        new_values: {
          name: "NEW_ROLE",
          description: "A new custom role",
          permission_count: 1,
        },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      });

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role created successfully",
        data: mockCreatedRole,
      });
    });

    it("should handle role creation without user for audit log", async () => {
      mockReq.body = {
        name: "NEW_ROLE",
        description: "A new custom role",
        permission_ids: ["perm-1"],
      };
      mockReq.user = null;

      await createRoleController(mockReq, mockRes, mockNext);

      expect(roleService.createRoleWithPermissions).toHaveBeenCalled();
      expect(sessionService.createAuditLogService).not.toHaveBeenCalled();

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role created successfully",
        data: mockCreatedRole,
      });
    });
  });

  describe("updateRoleController", () => {
    const mockPreviousRole = {
      id: "role-1",
      name: "CUSTOM_ROLE",
      description: "A custom role",
      is_system: false,
      permissions: [{ id: "perm-1", name: "READ_USERS" }],
      user_count: 0,
    };

    const mockUpdatedRole = {
      id: "role-1",
      name: "UPDATED_ROLE",
      description: "Updated description",
      is_system: false,
      permissions: [
        { id: "perm-1", name: "READ_USERS" },
        { id: "perm-2", name: "UPDATE_USERS" },
      ],
      user_count: 0,
    };

    beforeEach(() => {
      roleService.getRoleById.mockResolvedValue(mockPreviousRole);
      roleService.updateRoleService.mockResolvedValue(mockUpdatedRole);
      sessionService.createAuditLogService.mockResolvedValue({});
    });

    it("should update role successfully", async () => {
      mockReq.params = { id: "role-1" };
      mockReq.body = {
        name: "UPDATED_ROLE",
        description: "Updated description",
        permission_ids: ["perm-1", "perm-2"],
      };

      await updateRoleController(mockReq, mockRes, mockNext);

      expect(roleService.updateRoleService).toHaveBeenCalledWith(
        "role-1",
        {
          name: "UPDATED_ROLE",
          description: "Updated description",
          permission_ids: ["perm-1", "perm-2"],
        },
        "account-1",
        "en"
      );

      expect(sessionService.createAuditLogService).toHaveBeenCalledWith({
        account_id: "user-1",
        action: "ROLE_UPDATED",
        entity: "Role",
        entity_id: "role-1",
        old_values: {
          name: "CUSTOM_ROLE",
          description: "A custom role",
          permission_count: 1,
        },
        new_values: {
          name: "UPDATED_ROLE",
          description: "Updated description",
          permission_count: 2,
        },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role updated successfully",
        data: mockUpdatedRole,
      });
    });

    it("should handle update without user for audit log", async () => {
      mockReq.params = { id: "role-1" };
      mockReq.body = { name: "UPDATED_ROLE" };
      mockReq.user = null;
      // account still exists, just user is null

      await updateRoleController(mockReq, mockRes, mockNext);

      expect(roleService.updateRoleService).toHaveBeenCalledWith(
        "role-1",
        { name: "UPDATED_ROLE" },
        "account-1",
        "en"
      );
      expect(sessionService.createAuditLogService).not.toHaveBeenCalled();

      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should handle update when previous role not found (for audit log)", async () => {
      roleService.getRoleById.mockResolvedValue(null);
      mockReq.params = { id: "role-1" };
      mockReq.body = { name: "UPDATED_ROLE" };

      await updateRoleController(mockReq, mockRes, mockNext);

      expect(roleService.updateRoleService).toHaveBeenCalledWith(
        "role-1",
        { name: "UPDATED_ROLE" },
        "account-1",
        "en"
      );

      expect(sessionService.createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          old_values: undefined,
        })
      );
    });

    it("should return 401 when account is missing", async () => {
      mockReq.params = { id: "role-1" };
      mockReq.body = { name: "UPDATED_ROLE" };
      mockReq.account = null;

      await updateRoleController(mockReq, mockRes, mockNext);

      expect(roleService.updateRoleService).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "Authentication required",
      });
    });
  });

  describe("deleteRoleController", () => {
    const mockRole = {
      id: "role-1",
      name: "CUSTOM_ROLE",
      description: "A custom role",
      is_system: false,
      permissions: [{ id: "perm-1", name: "READ_USERS" }],
      user_count: 0,
    };

    beforeEach(() => {
      roleService.getRoleById.mockResolvedValue(mockRole);
      roleService.deleteRoleService.mockResolvedValue(undefined);
      sessionService.createAuditLogService.mockResolvedValue({});
    });

    it("should delete role successfully", async () => {
      mockReq.params = { id: "role-1" };

      await deleteRoleController(mockReq, mockRes, mockNext);

      expect(roleService.deleteRoleService).toHaveBeenCalledWith("role-1", "en");

      expect(sessionService.createAuditLogService).toHaveBeenCalledWith({
        account_id: "user-1",
        action: "ROLE_DELETED",
        entity: "Role",
        entity_id: "role-1",
        old_values: {
          name: "CUSTOM_ROLE",
          description: "A custom role",
          permission_count: 1,
        },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Role deleted successfully",
      });
    });

    it("should handle deletion without user for audit log", async () => {
      mockReq.params = { id: "role-1" };
      mockReq.user = null;

      await deleteRoleController(mockReq, mockRes, mockNext);

      expect(roleService.deleteRoleService).toHaveBeenCalled();
      expect(sessionService.createAuditLogService).not.toHaveBeenCalled();

      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should handle deletion when role not found (for audit log)", async () => {
      roleService.getRoleById.mockResolvedValue(null);
      mockReq.params = { id: "role-1" };

      await deleteRoleController(mockReq, mockRes, mockNext);

      expect(sessionService.createAuditLogService).not.toHaveBeenCalled();
    });
  });

  describe("getAllPermissionsController", () => {
    const mockGroupedPermissions = [
      {
        category: "user_management",
        permissions: [
          { id: "perm-1", name: "READ_USERS", description: "View users" },
          { id: "perm-2", name: "UPDATE_USERS", description: "Edit users" },
        ],
      },
      {
        category: "student_management",
        permissions: [{ id: "perm-3", name: "READ_STUDENTS", description: "View students" }],
      },
    ];

    const mockFlatPermissions = [
      { id: "perm-1", name: "READ_USERS", description: "View users", category: "user_management" },
      { id: "perm-2", name: "UPDATE_USERS", description: "Edit users", category: "user_management" },
      { id: "perm-3", name: "READ_STUDENTS", description: "View students", category: "student_management" },
    ];

    beforeEach(() => {
      roleService.getAllPermissionsGrouped.mockResolvedValue(mockGroupedPermissions);
      roleService.getAllPermissionsFlat.mockResolvedValue(mockFlatPermissions);
    });

    it("should return grouped permissions by default", async () => {
      mockReq.query = {};

      await getAllPermissionsController(mockReq, mockRes, mockNext);

      expect(roleService.getAllPermissionsGrouped).toHaveBeenCalled();
      expect(roleService.getAllPermissionsFlat).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockGroupedPermissions,
      });
    });

    it("should return flat permissions when grouped=false", async () => {
      mockReq.query = { grouped: "false" };

      await getAllPermissionsController(mockReq, mockRes, mockNext);

      expect(roleService.getAllPermissionsFlat).toHaveBeenCalled();
      expect(roleService.getAllPermissionsGrouped).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockFlatPermissions,
      });
    });

    it("should return grouped permissions when grouped=true", async () => {
      mockReq.query = { grouped: "true" };

      await getAllPermissionsController(mockReq, mockRes, mockNext);

      expect(roleService.getAllPermissionsGrouped).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockGroupedPermissions,
      });
    });
  });
});
