import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../../helpers/app-error.mock.js";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock ID generator
const mockGenerateUniqueAlphanumericID = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/auxFunctions.js", () => ({
  __esModule: true,
  generateUniqueAlphanumericID: mockGenerateUniqueAlphanumericID,
}));

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
    },
  },
}));

// Mock prisma
const mockPrisma = {
  branch: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Branch Service", () => {
  let getAllBranches: typeof import("../../../../../src/services/db/fahrschule/branches.js").getAllBranches;
  let getBranch: typeof import("../../../../../src/services/db/fahrschule/branches.js").getBranch;
  let createBranch: typeof import("../../../../../src/services/db/fahrschule/branches.js").createBranch;
  let updateBranch: typeof import("../../../../../src/services/db/fahrschule/branches.js").updateBranch;
  let deleteBranches: typeof import("../../../../../src/services/db/fahrschule/branches.js").deleteBranches;
  let checkBranchExist: typeof import("../../../../../src/services/db/fahrschule/branches.js").checkBranchExist;

  const mockBranch = {
    id: "branch-123",
    name: "Berlin Branch",
    address: "Hauptstraße 1",
    postcode: "10115",
    city: "Berlin",
    is_active: true,
    country: "Germany",
    email: "berlin@fahrschule.de",
    phone: "+49 30 1234567",
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
  };

  beforeAll(async () => {
    const module = await import("../../../../../src/services/db/fahrschule/branches.js");
    getAllBranches = module.getAllBranches;
    getBranch = module.getBranch;
    createBranch = module.createBranch;
    updateBranch = module.updateBranch;
    deleteBranches = module.deleteBranches;
    checkBranchExist = module.checkBranchExist;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGenerateUniqueAlphanumericID.mockReturnValue("new-branch-id-123");
  });

  describe("getAllBranches", () => {
    it("should return all non-deleted branches ordered by name", async () => {
      const mockBranches = [mockBranch, { ...mockBranch, id: "branch-456", name: "Munich Branch" }];
      mockPrisma.branch.findMany.mockResolvedValue(mockBranches);

      const result = await getAllBranches();

      expect(result).toEqual(mockBranches);
      expect(mockPrisma.branch.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        orderBy: { name: "asc" },
      });
    });

    it("should return empty array when no branches exist", async () => {
      mockPrisma.branch.findMany.mockResolvedValue([]);

      const result = await getAllBranches();

      expect(result).toEqual([]);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        branch: {
          findMany: jest.fn().mockResolvedValue([mockBranch]),
        },
      };

      const result = await getAllBranches(txClient as any);

      expect(result).toEqual([mockBranch]);
      expect(txClient.branch.findMany).toHaveBeenCalled();
      expect(mockPrisma.branch.findMany).not.toHaveBeenCalled();
    });
  });

  describe("getBranch", () => {
    it("should return a single branch by ID", async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(mockBranch);

      const result = await getBranch("branch-123");

      expect(result).toEqual(mockBranch);
      expect(mockPrisma.branch.findUnique).toHaveBeenCalledWith({
        where: { id: "branch-123", deleted_at: null },
      });
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(getBranch("")).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when branch does not exist", async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(null);

      await expect(getBranch("non-existent")).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        branch: {
          findUnique: jest.fn().mockResolvedValue(mockBranch),
        },
      };

      await getBranch("branch-123", txClient as any);

      expect(txClient.branch.findUnique).toHaveBeenCalled();
    });
  });

  describe("createBranch", () => {
    const createBranchData = {
      name: "New Branch",
      address: "Test Street 1",
      postcode: "12345",
      city: "Test City",
      is_active: true,
      country: "Germany",
      email: "new@fahrschule.de",
      phone: "+49 123 456789",
    };

    it("should create a new branch with generated ID", async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(null); // ID doesn't exist
      mockPrisma.branch.create.mockResolvedValue({
        ...createBranchData,
        id: "new-branch-id-123",
        deleted_at: null,
        created_at: new Date(),
        updated_at: new Date(),
      });

      const result = await createBranch(createBranchData);

      expect(result.id).toBe("new-branch-id-123");
      expect(result.name).toBe("New Branch");
      expect(mockPrisma.branch.create).toHaveBeenCalledWith({
        data: {
          ...createBranchData,
          id: "new-branch-id-123",
        },
      });
    });

    it("should generate new ID if first ID already exists (collision prevention)", async () => {
      mockPrisma.branch.findUnique
        .mockResolvedValueOnce({ id: "existing-id" }) // First ID exists
        .mockResolvedValueOnce(null); // Second ID is available

      mockGenerateUniqueAlphanumericID
        .mockReturnValueOnce("existing-id")
        .mockReturnValueOnce("unique-id-456");

      mockPrisma.branch.create.mockResolvedValue({
        ...createBranchData,
        id: "unique-id-456",
      });

      await createBranch(createBranchData);

      expect(mockGenerateUniqueAlphanumericID).toHaveBeenCalledTimes(2);
      expect(mockPrisma.branch.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          id: "unique-id-456",
        }),
      });
    });

    it("should create branch with optional fields", async () => {
      const minimalData = {
        name: "Minimal Branch",
        address: "Street",
        postcode: "00000",
        city: "City",
        is_active: true,
        country: "Germany",
      };

      mockPrisma.branch.findUnique.mockResolvedValue(null);
      mockPrisma.branch.create.mockResolvedValue({
        ...minimalData,
        id: "new-branch-id-123",
        email: null,
        phone: null,
      });

      const result = await createBranch(minimalData);

      expect(result.name).toBe("Minimal Branch");
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        branch: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ ...createBranchData, id: "tx-id" }),
        },
      };

      await createBranch(createBranchData, txClient as any);

      expect(txClient.branch.create).toHaveBeenCalled();
      expect(mockPrisma.branch.create).not.toHaveBeenCalled();
    });
  });

  describe("updateBranch", () => {
    it("should update an existing branch", async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(mockBranch);
      mockPrisma.branch.update.mockResolvedValue({
        ...mockBranch,
        name: "Updated Branch Name",
      });

      const result = await updateBranch("branch-123", { name: "Updated Branch Name" });

      expect(result.name).toBe("Updated Branch Name");
      expect(mockPrisma.branch.update).toHaveBeenCalledWith({
        where: { id: "branch-123" },
        data: { name: "Updated Branch Name" },
      });
    });

    it("should throw NotFoundError when branch does not exist", async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(null);

      await expect(updateBranch("non-existent", { name: "New Name" })).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should update multiple fields", async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(mockBranch);
      mockPrisma.branch.update.mockResolvedValue({
        ...mockBranch,
        name: "New Name",
        city: "Munich",
        is_active: false,
      });

      const result = await updateBranch("branch-123", {
        name: "New Name",
        city: "Munich",
        is_active: false,
      });

      expect(result.city).toBe("Munich");
      expect(result.is_active).toBe(false);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        branch: {
          findUnique: jest.fn().mockResolvedValue(mockBranch),
          update: jest.fn().mockResolvedValue({ ...mockBranch, name: "Updated" }),
        },
      };

      await updateBranch("branch-123", { name: "Updated" }, txClient as any);

      expect(txClient.branch.update).toHaveBeenCalled();
    });
  });

  describe("deleteBranches", () => {
    it("should soft delete multiple branches", async () => {
      mockPrisma.branch.findMany.mockResolvedValue([
        { id: "branch-1" },
        { id: "branch-2" },
      ]);
      mockPrisma.branch.updateMany.mockResolvedValue({ count: 2 });

      const result = await deleteBranches(["branch-1", "branch-2"]);

      expect(result.count).toBe(2);
      expect(mockPrisma.branch.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["branch-1", "branch-2"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should soft delete a single branch", async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(mockBranch);
      mockPrisma.branch.updateMany.mockResolvedValue({ count: 1 });

      const result = await deleteBranches(["branch-123"]);

      expect(result.count).toBe(1);
    });

    it("should throw BadRequestError when ids array is empty", async () => {
      await expect(deleteBranches([])).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw BadRequestError when ids is null/undefined", async () => {
      await expect(deleteBranches(null as any)).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when some branches do not exist", async () => {
      mockPrisma.branch.findMany.mockResolvedValue([{ id: "branch-1" }]); // Only one found

      await expect(deleteBranches(["branch-1", "branch-2", "branch-3"])).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        branch: {
          findMany: jest.fn().mockResolvedValue([{ id: "branch-1" }]),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
      };

      await deleteBranches(["branch-1"], txClient as any);

      expect(txClient.branch.updateMany).toHaveBeenCalled();
    });
  });

  describe("checkBranchExist", () => {
    it("should return true when branch exists (single ID)", async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(mockBranch);

      const result = await checkBranchExist("branch-123");

      expect(result).toBe(true);
    });

    it("should throw NotFoundError when branch does not exist (single ID)", async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(null);

      await expect(checkBranchExist("non-existent")).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should return true when all branches exist (array of IDs)", async () => {
      mockPrisma.branch.findMany.mockResolvedValue([
        { id: "branch-1" },
        { id: "branch-2" },
      ]);

      const result = await checkBranchExist(["branch-1", "branch-2"]);

      expect(result).toBe(true);
    });

    it("should throw NotFoundError when some branches do not exist (array of IDs)", async () => {
      mockPrisma.branch.findMany.mockResolvedValue([{ id: "branch-1" }]);

      await expect(checkBranchExist(["branch-1", "branch-2"])).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        branch: {
          findUnique: jest.fn().mockResolvedValue(mockBranch),
        },
      };

      await checkBranchExist("branch-123", txClient as any);

      expect(txClient.branch.findUnique).toHaveBeenCalled();
    });
  });
});
