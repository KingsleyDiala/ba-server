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

// Mock user controller
jest.unstable_mockModule("../../../src/controllers/userController.js", () => ({
  __esModule: true,
  updateUserController: jest.fn((req: any, res: any) =>
    res
      .status(200)
      .json({ success: true, message: "User updated", controller: "updateUserController" })
  ),
  deleteUserController: jest.fn((req: any, res: any) =>
    res
      .status(200)
      .json({ success: true, message: "Users deleted", controller: "deleteUserController" })
  ),
  getUserController: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: { id: "user-1" }, controller: "getUserController" })
  ),
  getUsersController: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getUsersController" })
  ),
  createUserController: jest.fn((req: any, res: any) =>
    res
      .status(201)
      .json({ success: true, message: "User created", controller: "createUserController" })
  ),
}));

// Mock all middleware - simplified to just pass through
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
}));

jest.unstable_mockModule("../../../src/middleware/validators/generic-validators.js", () => ({
  __esModule: true,
  deleteValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  updateValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  bulkDeleteValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
}));

jest.unstable_mockModule(
  "../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn((fields: string[]) => (req: any, res: any, next: any) => next()),
  })
);

jest.unstable_mockModule("../../../src/middleware/validators/userMiddleware.js", () => ({
  __esModule: true,
  createUserValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
}));

jest.unstable_mockModule("../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn((entityType: string) => (req: any, res: any, next: any) => next()),
}));

// Import mocked controllers
const userController = (await import("../../../src/controllers/userController.js")) as any;
const authMiddleware = (await import("../../../src/middleware/account-auth-middleware.js")) as any;

// Import the router
const userRouter = await import("../../../src/routes/userRoutes.js");

describe("User Routes Structure Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/v1/users", userRouter.default);
  });

  describe("Route Structure and Controller Mapping", () => {
    it("should route GET /api/v1/users/:id to getUserController", async () => {
      const response = await request(app).get("/api/v1/users/user-123").expect(200);

      expect(response.body.controller).toBe("getUserController");
      expect(userController.getUserController).toHaveBeenCalledTimes(1);

      // Check that the route parameter is properly passed
      const call = userController.getUserController.mock.calls[0];
      const req = call[0];
      expect(req.params.id).toBe("user-123");
    });

    it("should route PATCH /api/v1/users/:id to updateUserController", async () => {
      const updateData = {
        first_name: "John",
        last_name: "Doe",
        email: "john.doe@example.com",
      };

      const response = await request(app)
        .patch("/api/v1/users/user-123")
        .send(updateData)
        .expect(200);

      expect(response.body.controller).toBe("updateUserController");
      expect(userController.updateUserController).toHaveBeenCalledTimes(1);

      // Check that the route parameter is properly passed
      const call = userController.updateUserController.mock.calls[0];
      const req = call[0];
      expect(req.params.id).toBe("user-123");
    });

    it("should route GET /api/v1/users to getUsersController", async () => {
      const response = await request(app).get("/api/v1/users").expect(200);

      expect(response.body.controller).toBe("getUsersController");
      expect(userController.getUsersController).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/users to createUserController", async () => {
      const userData = {
        first_name: "Jane",
        last_name: "Smith",
        email: "jane.smith@example.com",
        phone: "+1234567890",
      };

      const response = await request(app).post("/api/v1/users").send(userData).expect(201);

      expect(response.body.controller).toBe("createUserController");
      expect(userController.createUserController).toHaveBeenCalledTimes(1);
    });

    it("should route DELETE /api/v1/users to deleteUserController", async () => {
      const deleteData = {
        ids: ["user-1", "user-2", "user-3"],
      };

      const response = await request(app).delete("/api/v1/users").send(deleteData).expect(200);

      expect(response.body.controller).toBe("deleteUserController");
      expect(userController.deleteUserController).toHaveBeenCalledTimes(1);
    });
  });

  describe("Middleware Application", () => {
    it("should apply authentication middleware to all routes", async () => {
      await request(app).get("/api/v1/users");
      await request(app).get("/api/v1/users/user-1");
      await request(app).post("/api/v1/users").send({});
      await request(app).patch("/api/v1/users/user-1").send({});
      await request(app).delete("/api/v1/users").send({ ids: [] });

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(5);
    });

    it("should apply authorization middleware to all user operations", async () => {
      // Clear mocks to get accurate call tracking
      jest.clearAllMocks();

      await request(app).get("/api/v1/users");
      await request(app).get("/api/v1/users/user-1");
      await request(app).post("/api/v1/users").send({});
      await request(app).patch("/api/v1/users/user-1").send({});
      await request(app).delete("/api/v1/users").send({ ids: [] });

      // Check that permission data is correctly passed to controllers
      // This verifies that authorization middleware is working
      const getUsersCall = userController.getUsersController.mock.calls[0];
      const getUserCall = userController.getUserController.mock.calls[0];
      const createUserCall = userController.createUserController.mock.calls[0];
      const updateUserCall = userController.updateUserController.mock.calls[0];
      const deleteUserCall = userController.deleteUserController.mock.calls[0];

      // All controllers should receive permission information from middleware
      expect(getUsersCall[0].permissions).toEqual(["READ_USERS"]);
      expect(getUserCall[0].permissions).toEqual(["READ_USERS"]);
      expect(createUserCall[0].permissions).toEqual(["CREATE_USERS"]);
      expect(updateUserCall[0].permissions).toEqual(["UPDATE_USERS"]);
      expect(deleteUserCall[0].permissions).toEqual(["DELETE_USERS"]);
    });
  });

  describe("Route Parameter Handling", () => {
    it("should pass user ID parameter correctly to controllers", async () => {
      await request(app).get("/api/v1/users/user-456");

      const getUserCall = userController.getUserController.mock.calls[0];
      expect(getUserCall[0].params.id).toBe("user-456");

      jest.clearAllMocks();

      await request(app).patch("/api/v1/users/user-789").send({});

      const updateUserCall = userController.updateUserController.mock.calls[0];
      expect(updateUserCall[0].params.id).toBe("user-789");
    });

    it("should pass request body data to controllers", async () => {
      const testUserData = {
        first_name: "Test",
        last_name: "User",
        email: "test@example.com",
      };

      await request(app).post("/api/v1/users").send(testUserData);

      const call = userController.createUserController.mock.calls[0];
      expect(call[0].body).toEqual(testUserData);
    });
  });

  describe("HTTP Methods", () => {
    it("should support proper HTTP methods for user operations", async () => {
      // GET for reading
      await request(app).get("/api/v1/users").expect(200);
      await request(app).get("/api/v1/users/user-1").expect(200);

      // POST for creating
      await request(app).post("/api/v1/users").send({}).expect(201);

      // PATCH for updating
      await request(app).patch("/api/v1/users/user-1").send({}).expect(200);

      // DELETE for deleting
      await request(app).delete("/api/v1/users").send({ ids: [] }).expect(200);
    });

    it("should reject unsupported HTTP methods", async () => {
      // PUT should not be supported for individual users
      await request(app).put("/api/v1/users/user-1").expect(404);

      // PATCH should not be supported for bulk operations
      await request(app).patch("/api/v1/users").expect(404);

      // DELETE should not be supported for individual users via URL
      await request(app).delete("/api/v1/users/user-1").expect(404);
    });
  });

  describe("Request Data Flow", () => {
    it("should pass correct data through the request chain for user creation", async () => {
      const testData = {
        first_name: "John",
        last_name: "Doe",
        email: "john.doe@example.com",
        phone: "+1234567890",
      };

      await request(app).post("/api/v1/users").send(testData);

      const call = userController.createUserController.mock.calls[0];
      const req = call[0];

      expect(req.body).toEqual(testData);
      expect(req.account).toEqual({ id: "account-1" });
      expect(req.permissions).toEqual(["CREATE_USERS"]);
    });

    it("should pass correct data through the request chain for user update", async () => {
      const testData = {
        first_name: "Updated",
        last_name: "Name",
        email: "updated@example.com",
      };

      await request(app).patch("/api/v1/users/user-123").send(testData);

      const call = userController.updateUserController.mock.calls[0];
      const req = call[0];

      expect(req.body).toEqual(testData);
      expect(req.params.id).toBe("user-123");
      expect(req.account).toEqual({ id: "account-1" });
      expect(req.permissions).toEqual(["UPDATE_USERS"]);
    });

    it("should pass correct data through the request chain for user deletion", async () => {
      const testData = {
        ids: ["user-1", "user-2"],
      };

      await request(app).delete("/api/v1/users").send(testData);

      const call = userController.deleteUserController.mock.calls[0];
      const req = call[0];

      expect(req.body).toEqual(testData);
      expect(req.account).toEqual({ id: "account-1" });
      expect(req.permissions).toEqual(["DELETE_USERS"]);
    });
  });

  describe("Route Specificity", () => {
    it("should distinguish between individual user routes and collection routes", async () => {
      // Test collection routes
      await request(app).get("/api/v1/users");
      expect(userController.getUsersController).toHaveBeenCalledTimes(1);
      expect(userController.getUserController).not.toHaveBeenCalled();

      jest.clearAllMocks();

      // Test individual user routes
      await request(app).get("/api/v1/users/specific-user-id");
      expect(userController.getUserController).toHaveBeenCalledTimes(1);
      expect(userController.getUsersController).not.toHaveBeenCalled();
    });
  });
});
