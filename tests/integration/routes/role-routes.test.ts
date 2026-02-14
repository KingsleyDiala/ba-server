import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit to prevent console errors
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock role controller
jest.unstable_mockModule("../../../src/controllers/role-controller.js", () => ({
  __esModule: true,
  getAccountRoles: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getAccountRoles" })
  ),
  assignRole: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Role assigned", controller: "assignRole" })
  ),
  removeRole: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Role removed", controller: "removeRole" })
  ),
  getRoles: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getRoles" })
  ),
  createNewRole: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, message: "Role created", controller: "createNewRole" })
  ),
  getAllRolesController: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getAllRolesController" })
  ),
  getRoleByIdController: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "getRoleByIdController" })
  ),
  createRoleController: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, data: {}, controller: "createRoleController" })
  ),
  updateRoleController: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "updateRoleController" })
  ),
  deleteRoleController: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Role deleted", controller: "deleteRoleController" })
  ),
  getAllPermissionsController: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getAllPermissionsController" })
  ),
}));

// Mock middleware - simplified to just pass through
jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-1" };
    next();
  }),
  authorizeAccountPermissions: jest.fn((permission: string) => (req: any, res: any, next: any) => {
    req.permissions = [permission];
    next();
  }),
  requireSelfOrPermission: jest.fn(
    (paramName: string, permission: string) => (req: any, res: any, next: any) => {
      req.permissions = [permission];
      next();
    }
  ),
}));

// Mock role validators - pass through
jest.unstable_mockModule("../../../src/middleware/validators/role-validators.js", () => ({
  __esModule: true,
  validateCreateRole: jest.fn((req: any, res: any, next: any) => next()),
  validateUpdateRole: jest.fn((req: any, res: any, next: any) => next()),
  validateRoleId: jest.fn((req: any, res: any, next: any) => next()),
}));

// Import mocked controllers
const roleController = (await import("../../../src/controllers/role-controller.js")) as any;
const authMiddleware = (await import("../../../src/middleware/account-auth-middleware.js")) as any;

// Import the router
const roleRouter = await import("../../../src/routes/role-routes.js");

describe("Role Routes Structure Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/v1/roles", roleRouter.default);
  });

  describe("Route Structure and Controller Mapping", () => {
    it("should route GET /api/v1/roles to getAllRolesController", async () => {
      const response = await request(app).get("/api/v1/roles").expect(200);

      expect(response.body.controller).toBe("getAllRolesController");
      expect(roleController.getAllRolesController).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/roles to createRoleController", async () => {
      const response = await request(app).post("/api/v1/roles").send({}).expect(201);

      expect(response.body.controller).toBe("createRoleController");
      expect(roleController.createRoleController).toHaveBeenCalledTimes(1);
    });

    it("should route GET /api/v1/roles/account/:accountId to getAccountRoles controller", async () => {
      const response = await request(app).get("/api/v1/roles/account/account-123").expect(200);

      expect(response.body.controller).toBe("getAccountRoles");
      expect(roleController.getAccountRoles).toHaveBeenCalledTimes(1);

      // Check that the route parameter is properly passed
      const call = roleController.getAccountRoles.mock.calls[0];
      const req = call[0];
      expect(req.params.accountId).toBe("account-123");
    });

    it("should route GET /api/v1/roles/account without accountId", async () => {
      const response = await request(app).get("/api/v1/roles/account").expect(200);

      expect(response.body.controller).toBe("getAccountRoles");
      expect(roleController.getAccountRoles).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/roles/assign to assignRole controller", async () => {
      const assignData = {
        accountId: "account-123",
        roleId: "role-456",
      };

      const response = await request(app).post("/api/v1/roles/assign").send(assignData).expect(200);

      expect(response.body.controller).toBe("assignRole");
      expect(roleController.assignRole).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/roles/remove to removeRole controller", async () => {
      const removeData = {
        accountId: "account-123",
        roleId: "role-456",
      };

      const response = await request(app).post("/api/v1/roles/remove").send(removeData).expect(200);

      expect(response.body.controller).toBe("removeRole");
      expect(roleController.removeRole).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/roles/create to createNewRole controller", async () => {
      const roleData = {
        name: "New Role",
        description: "A new role",
        permissionIds: ["perm-1", "perm-2"],
      };

      const response = await request(app).post("/api/v1/roles/create").send(roleData).expect(201);

      expect(response.body.controller).toBe("createNewRole");
      expect(roleController.createNewRole).toHaveBeenCalledTimes(1);
    });
  });

  describe("Middleware Application", () => {
    it("should apply authentication middleware to all routes", async () => {
      jest.clearAllMocks();
      // Test multiple routes to ensure authentication is consistently applied
      await request(app).get("/api/v1/roles");
      await request(app).get("/api/v1/roles/account");
      await request(app).post("/api/v1/roles/assign").send({});

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(3);
    });

    it("should apply authorization middleware to management routes", async () => {
      jest.clearAllMocks();

      await request(app).post("/api/v1/roles/assign").send({});
      await request(app).post("/api/v1/roles/remove").send({});
      await request(app).post("/api/v1/roles/create").send({});

      // Check that permission data is correctly passed to controllers
      // This verifies that authorization middleware is working
      const assignRoleCall = roleController.assignRole.mock.calls[0];
      const removeRoleCall = roleController.removeRole.mock.calls[0];
      const createRoleCall = roleController.createNewRole.mock.calls[0];

      // Controllers should receive permission information from middleware
      expect(assignRoleCall[0].permissions).toEqual(["MANAGE_ROLES"]);
      expect(removeRoleCall[0].permissions).toEqual(["MANAGE_ROLES"]);
      expect(createRoleCall[0].permissions).toEqual(["MANAGE_SYSTEM"]);
    });
  });

  describe("Route Parameter Handling", () => {
    it("should handle optional accountId parameter correctly", async () => {
      // Test with accountId
      await request(app).get("/api/v1/roles/account/user-123");
      let call = roleController.getAccountRoles.mock.calls[0];
      expect(call[0].params.accountId).toBe("user-123");

      jest.clearAllMocks();

      // Test without accountId (accessing the base route)
      await request(app).get("/api/v1/roles/account");
      call = roleController.getAccountRoles.mock.calls[0];
      expect(call[0].params.accountId).toBeUndefined();
    });

    it("should pass request body data to controllers", async () => {
      const testData = {
        accountId: "test-account",
        roleId: "test-role",
      };

      await request(app).post("/api/v1/roles/assign").send(testData);

      const call = roleController.assignRole.mock.calls[0];
      expect(call[0].body).toEqual(testData);
    });
  });

  describe("HTTP Methods", () => {
    it("should accept GET and POST requests for role base route", async () => {
      // GET should work (list roles)
      await request(app).get("/api/v1/roles").expect(200);
      // POST should work (create role) - mock doesn't have validation so returns 201
      await request(app).post("/api/v1/roles").send({ name: "TEST_ROLE" }).expect(201);

      // PUT and DELETE without ID should not work
      await request(app).put("/api/v1/roles").expect(404);
      await request(app).delete("/api/v1/roles").expect(404);
    });

    it("should handle POST requests for role assignment actions", async () => {
      // Should work for assign
      await request(app).post("/api/v1/roles/assign").send({}).expect(200);
      // Should work for remove
      await request(app).post("/api/v1/roles/remove").send({}).expect(200);
    });
  });

  describe("Request Data Flow", () => {
    it("should pass correct data through the request chain", async () => {
      const testData = {
        name: "Test Role",
        description: "Test Description",
        permissionIds: ["READ", "WRITE"],
      };

      await request(app).post("/api/v1/roles/create").send(testData);

      const call = roleController.createNewRole.mock.calls[0];
      const req = call[0];

      expect(req.body).toEqual(testData);
      expect(req.account).toEqual({ id: "account-1" });
      expect(req.permissions).toEqual(["MANAGE_SYSTEM"]);
    });
  });
});
