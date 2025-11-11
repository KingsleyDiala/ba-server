import { jest } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    user: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;

const {
  getAllUsersService,
  getUserService,
  createUserService,
  updateUserService,
  deleteUsersService,
  checkUserExist,
} = await import("../../../../../src/services/db/auth/userService.js");

const { BadRequestError, NotFoundError } = await import("../../../../../src/middleware/appError.js");

describe("User Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getAllUsersService", () => {
    const mockUsers = [
      {
        id: "user-1",
        email: "user1@example.com",
        first_name: "John",
        last_name: "Doe",
        deleted_at: null,
        roles: [],
        image: null,
      },
      {
        id: "user-2",
        email: "user2@example.com",
        first_name: "Jane",
        last_name: "Smith",
        deleted_at: null,
        roles: [],
        image: null,
      },
    ];

    it("should return all non-deleted users with relations", async () => {
      prisma.user.findMany.mockResolvedValue(mockUsers);

      const result = await getAllUsersService();

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: { roles: true, image: true },
      });
      expect(result).toEqual(mockUsers);
    });
  });

  describe("getUserService", () => {
    const mockUser = {
      id: "user-1",
      email: "test@example.com",
      first_name: "John",
      last_name: "Doe",
      deleted_at: null,
      roles: [],
      image: null,
    };

    beforeEach(() => {
      prisma.user.findFirst.mockResolvedValue(mockUser);
    });

    it("should throw BadRequestError if no identifier is provided", async () => {
      await expect(getUserService({})).rejects.toThrow(BadRequestError);
      await expect(getUserService({})).rejects.toThrow("No record specified.");
    });

    it("should throw NotFoundError if user does not exist", async () => {
      prisma.user.findFirst
        .mockResolvedValueOnce(null) // First call for checkUserExist
        .mockResolvedValueOnce(null); // Second call for actual query

      await expect(getUserService({ id: "nonexistent" })).rejects.toThrow(NotFoundError);
      await expect(getUserService({ id: "nonexistent" })).rejects.toThrow(
        "Record not found! Cannot update record with id nonexistent."
      );
    });

    it("should return user by id", async () => {
      const result = await getUserService({ id: "user-1" });

      expect(prisma.user.findFirst).toHaveBeenCalledTimes(2); // Once for checkUserExist, once for actual query
      expect(prisma.user.findFirst).toHaveBeenNthCalledWith(2, {
        where: {
          OR: [{ id: "user-1" }, { email: undefined }],
          deleted_at: null,
        },
        include: { roles: true, image: true },
      });
      expect(result).toEqual(mockUser);
    });

    it("should return user by email", async () => {
      const result = await getUserService({ email: "test@example.com" });

      expect(prisma.user.findFirst).toHaveBeenCalledTimes(2);
      expect(prisma.user.findFirst).toHaveBeenNthCalledWith(2, {
        where: {
          OR: [{ id: undefined }, { email: "test@example.com" }],
          deleted_at: null,
        },
        include: { roles: true, image: true },
      });
      expect(result).toEqual(mockUser);
    });

    it("should return user by both id and email", async () => {
      const result = await getUserService({ id: "user-1", email: "test@example.com" });

      expect(prisma.user.findFirst).toHaveBeenNthCalledWith(2, {
        where: {
          OR: [{ id: "user-1" }, { email: "test@example.com" }],
          deleted_at: null,
        },
        include: { roles: true, image: true },
      });
      expect(result).toEqual(mockUser);
    });
  });

  describe("createUserService", () => {
    const mockCreatedUser = {
      id: "user-1",
      email: "new@example.com",
      first_name: "New",
      last_name: "User",
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      roles: [],
      image: null,
    };

    beforeEach(() => {
      prisma.user.create.mockResolvedValue(mockCreatedUser);
    });

    it("should create user successfully", async () => {
      const userData = {
        email: "new@example.com",
        first_name: "New",
        last_name: "User",
        status: "AKTIV",
      } as any; // Using any to avoid complex type definitions

      const result = await createUserService(userData);

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: userData,
        include: { roles: true, image: true },
      });
      expect(result).toEqual(mockCreatedUser);
    });

    it("should create user with all optional fields", async () => {
      const userData = {
        email: "new@example.com",
        first_name: "New",
        last_name: "User",
        status: "AKTIV",
        phone: "+1234567890",
        address: "123 Main St",
        date_of_birth: new Date("1990-01-01"),
        gender: "MALE",
        nationality: "US",
        id_number: "123456789",
      } as any; // Using any to avoid complex type definitions

      const result = await createUserService(userData);

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: userData,
        include: { roles: true, image: true },
      });
      expect(result).toEqual(mockCreatedUser);
    });
  });

  describe("updateUserService", () => {
    const mockUpdatedUser = {
      id: "user-1",
      email: "updated@example.com",
      first_name: "Updated",
      last_name: "User",
      roles: [],
      image: null,
    };

    beforeEach(() => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" }); // User exists
      prisma.user.update.mockResolvedValue(mockUpdatedUser);
    });

    it("should throw BadRequestError if no ID is provided", async () => {
      await expect(updateUserService("", {})).rejects.toThrow(BadRequestError);
      await expect(updateUserService("", {})).rejects.toThrow("User ID is required");
    });

    it("should throw NotFoundError if user does not exist", async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(updateUserService("nonexistent", {})).rejects.toThrow(NotFoundError);
      await expect(updateUserService("nonexistent", {})).rejects.toThrow(
        "Record not found! Cannot update record with id nonexistent."
      );
    });

    it("should update user successfully", async () => {
      const updateData = {
        email: "updated@example.com",
        first_name: "Updated",
        last_name: "User",
      };

      const result = await updateUserService("user-1", updateData);

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ email: undefined }, { id: "user-1" }],
          deleted_at: null,
        },
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: "user-1" },
        data: updateData,
        include: { roles: true, image: true },
      });
      expect(result).toEqual(mockUpdatedUser);
    });

    it("should update user with partial data", async () => {
      const updateData = {
        first_name: "UpdatedName",
      };

      const result = await updateUserService("user-1", updateData);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: "user-1" },
        data: updateData,
        include: { roles: true, image: true },
      });
      expect(result).toEqual(mockUpdatedUser);
    });
  });

  describe("deleteUsersService", () => {
    beforeEach(() => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" }); // User exists
      prisma.user.updateMany.mockResolvedValue({ count: 2 });
    });

    it("should throw NotFoundError if any user does not exist", async () => {
      // Reset the mock to set specific behavior for this test
      prisma.user.findFirst.mockReset();

      // First call for checkUserExist with id "user-1" - should return a user (exists)
      prisma.user.findFirst.mockResolvedValueOnce({ id: "user-1" });

      // Second call for checkUserExist with id "nonexistent" - should return null (doesn't exist)
      prisma.user.findFirst.mockResolvedValueOnce(null);

      await expect(deleteUsersService(["user-1", "nonexistent"])).rejects.toThrow(NotFoundError);
    });

    it("should soft delete all provided users", async () => {
      const userIds = ["user-1", "user-2"];

      const result = await deleteUsersService(userIds);

      expect(prisma.user.findFirst).toHaveBeenCalledTimes(2); // Check each user exists

      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: { in: userIds }, deleted_at: null },
        data: {
          deleted_at: expect.any(Date),
          status: "DEAKTIVIERT",
        },
      });
      expect(result).toBe(true);
    });

    it("should handle single user deletion", async () => {
      const result = await deleteUsersService(["user-1"]);

      expect(prisma.user.findFirst).toHaveBeenCalledTimes(1);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["user-1"] }, deleted_at: null },
        data: {
          deleted_at: expect.any(Date),
          status: "DEAKTIVIERT",
        },
      });
      expect(result).toBe(true);
    });
  });

  describe("checkUserExist", () => {
    it("should return false if no identifier is provided", async () => {
      const result = await checkUserExist({});
      expect(result).toBe(false);
    });

    it("should return true if user exists by id", async () => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" });

      const result = await checkUserExist({ id: "user-1" });

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ email: undefined }, { id: "user-1" }],
          deleted_at: null,
        },
      });
      expect(result).toBe(true);
    });

    it("should return false if user does not exist", async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      const result = await checkUserExist({ id: "nonexistent" });
      expect(result).toBe(false);
    });

    it("should check by email", async () => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" });

      const result = await checkUserExist({ email: "test@example.com" });

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ email: "test@example.com" }, { id: undefined }],
          deleted_at: null,
        },
      });
      expect(result).toBe(true);
    });

    it("should check by both email and id", async () => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" });

      const result = await checkUserExist({
        email: "test@example.com",
        id: "user-1",
      });

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ email: "test@example.com" }, { id: "user-1" }],
          deleted_at: null,
        },
      });
      expect(result).toBe(true);
    });

    it("should return false for soft-deleted user", async () => {
      prisma.user.findFirst.mockResolvedValue(null); // Soft-deleted users are excluded

      const result = await checkUserExist({ id: "deleted-user" });
      expect(result).toBe(false);
    });
  });
});
