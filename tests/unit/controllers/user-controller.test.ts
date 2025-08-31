import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock user service
jest.unstable_mockModule("../../../src/services/db/auth/userService.js", () => ({
  __esModule: true,
  getAllUsersService: jest.fn(),
  getUserService: jest.fn(),
  updateUserService: jest.fn(),
  deleteUsersService: jest.fn(),
  createUserService: jest.fn(),
}));

// Mock app error
jest.unstable_mockModule("../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
}));

// Import mocked services
const userService = (await import("../../../src/services/db/auth/userService.js")) as any;
const { BadRequestError } = (await import("../../../src/middleware/appError.js")) as any;

// Import controller functions
const {
  updateUserController,
  deleteUserController,
  getUserController,
  getUsersController,
  createUserController,
} = await import("../../../src/controllers/userController.js");

describe("User Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      user: { id: "user-1", email: "test@example.com" },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getUsersController", () => {
    const mockUsers = [
      {
        id: "user-1",
        email: "user1@example.com",
        name: "User One",
        password: "hashed-password-1",
        created_at: new Date(),
      },
      {
        id: "user-2",
        email: "user2@example.com",
        name: "User Two",
        password: "hashed-password-2",
        created_at: new Date(),
      },
    ];

    beforeEach(() => {
      userService.getAllUsersService.mockResolvedValue(mockUsers);
    });

    it("should get all users without passwords", async () => {
      await getUsersController(mockReq, mockRes, mockNext);

      expect(userService.getAllUsersService).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "user.users_retrieved",
        data: [
          {
            id: "user-1",
            email: "user1@example.com",
            name: "User One",
            created_at: mockUsers[0].created_at,
          },
          {
            id: "user-2",
            email: "user2@example.com",
            name: "User Two",
            created_at: mockUsers[1].created_at,
          },
        ],
      });
    });

    it("should handle errors in getUsersController", async () => {
      const error = new Error("Service error");
      userService.getAllUsersService.mockRejectedValue(error);

      await getUsersController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("getUserController", () => {
    const mockUser = {
      id: "user-1",
      email: "user1@example.com",
      name: "User One",
      password: "hashed-password",
      created_at: new Date(),
    };

    beforeEach(() => {
      userService.getUserService.mockResolvedValue(mockUser);
    });

    it("should get user by id without password", async () => {
      mockReq.params = { id: "user-1" };

      await getUserController(mockReq, mockRes, mockNext);

      expect(userService.getUserService).toHaveBeenCalledWith({ id: "user-1" });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "user.user_retrieved",
        data: {
          id: "user-1",
          email: "user1@example.com",
          name: "User One",
          created_at: mockUser.created_at,
        },
      });
    });

    it("should handle errors in getUserController", async () => {
      const error = new Error("User not found");
      userService.getUserService.mockRejectedValue(error);

      await getUserController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("updateUserController", () => {
    const mockUpdatedUser = {
      id: "user-1",
      email: "updated@example.com",
      name: "Updated User",
      password: "hashed-password",
      created_at: new Date(),
    };

    beforeEach(() => {
      userService.updateUserService.mockResolvedValue(mockUpdatedUser);
    });

    it("should update user successfully", async () => {
      mockReq.params = { id: "user-1" };
      mockReq.body = {
        email: "updated@example.com",
        name: "Updated User",
        password: "old-password", // Should be excluded
      };

      await updateUserController(mockReq, mockRes, mockNext);

      expect(userService.updateUserService).toHaveBeenCalledWith("user-1", {
        email: "updated@example.com",
        name: "Updated User",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "user.user_updated",
        data: {
          id: "user-1",
          email: "updated@example.com",
          name: "Updated User",
          created_at: mockUpdatedUser.created_at,
        },
      });
    });

    it("should throw error when id is missing", async () => {
      mockReq.params = {};
      mockReq.body = { email: "updated@example.com" };

      await updateUserController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "user.no_user_id_provided",
          name: "BadRequestError",
        })
      );
    });

    it("should handle service errors", async () => {
      mockReq.params = { id: "user-1" };
      mockReq.body = { email: "updated@example.com" };

      const error = new Error("Update failed");
      userService.updateUserService.mockRejectedValue(error);

      await updateUserController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("createUserController", () => {
    const mockCreatedUser = {
      id: "user-new",
      email: "new@example.com",
      name: "New User",
      password: "hashed-password",
      created_at: new Date(),
    };

    beforeEach(() => {
      userService.createUserService.mockResolvedValue(mockCreatedUser);
    });

    it("should create user successfully", async () => {
      mockReq.body = {
        email: "new@example.com",
        name: "New User",
        password: "plain-password", // Should be excluded
      };

      await createUserController(mockReq, mockRes, mockNext);

      expect(userService.createUserService).toHaveBeenCalledWith({
        email: "new@example.com",
        name: "New User",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "user.user_created",
        data: {
          id: "user-new",
          email: "new@example.com",
          name: "New User",
          created_at: mockCreatedUser.created_at,
        },
      });
    });

    it("should handle service errors", async () => {
      mockReq.body = { email: "new@example.com", name: "New User" };

      const error = new Error("Creation failed");
      userService.createUserService.mockRejectedValue(error);

      await createUserController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("deleteUserController", () => {
    const mockDeleteResult = {
      count: 2,
      message: "2 users deleted successfully",
    };

    beforeEach(() => {
      userService.deleteUsersService.mockResolvedValue(mockDeleteResult);
    });

    it("should delete users successfully", async () => {
      mockReq.body = { ids: ["user-1", "user-2"] };

      await deleteUserController(mockReq, mockRes, mockNext);

      expect(userService.deleteUsersService).toHaveBeenCalledWith(["user-1", "user-2"]);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "user.users_deleted",
        data: mockDeleteResult,
      });
    });

    it("should throw error when ids is missing", async () => {
      mockReq.body = {};

      await deleteUserController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "user.invalid_user_ids",
          name: "BadRequestError",
        })
      );
    });

    it("should throw error when ids is not an array", async () => {
      mockReq.body = { ids: "not-an-array" };

      await deleteUserController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "user.invalid_user_ids",
          name: "BadRequestError",
        })
      );
    });

    it("should throw error when ids array is empty", async () => {
      mockReq.body = { ids: [] };

      await deleteUserController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "user.invalid_user_ids",
          name: "BadRequestError",
        })
      );
    });

    it("should handle service errors", async () => {
      mockReq.body = { ids: ["user-1", "user-2"] };

      const error = new Error("Deletion failed");
      userService.deleteUsersService.mockRejectedValue(error);

      await deleteUserController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });
});
