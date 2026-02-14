import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  tuv: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    updateMany: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock appError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock auxiliary functions
jest.unstable_mockModule("../../../../../src/services/db/auxFunctions.js", () => ({
  __esModule: true,
  generateUniqueAlphanumericID: jest.fn().mockReturnValue("GENERATEDID12345678"),
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      invalidIds: (entity: string, ids: string) =>
        `Invalid ${entity} IDs: ${ids}`,
    },
  },
}));

// Import error classes
const { BadRequestError, NotFoundError } = await import(
  "../../../../../src/middleware/appError.js"
);

// Import service after mocking
const { getAllTuvs, getTuv, createTuv, updateTuv, deleteTuvs, checkTuvExist } =
  await import("../../../../../src/services/db/fahrschule/tuvs.js");

describe("TUV Service Tests", () => {
  const mockTuv = {
    id: "tuv-1",
    name: "TUV Rheinland",
    address: "Main Street 123",
    city: "Cologne",
    postal_code: "50667",
    phone: "+49123456789",
    email: "info@tuv-rheinland.de",
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getAllTuvs", () => {
    it("should return all active TUVs", async () => {
      const tuvs = [mockTuv, { ...mockTuv, id: "tuv-2", name: "TUV Sud" }];
      mockPrisma.tuv.findMany.mockResolvedValue(tuvs);

      const result = await getAllTuvs();

      expect(mockPrisma.tuv.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
      });
      expect(result).toEqual(tuvs);
      expect(result).toHaveLength(2);
    });

    it("should return empty array when no TUVs exist", async () => {
      mockPrisma.tuv.findMany.mockResolvedValue([]);

      const result = await getAllTuvs();

      expect(result).toEqual([]);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        tuv: {
          findMany: jest.fn().mockResolvedValue([mockTuv]),
        },
      };

      const result = await getAllTuvs(txClient as any);

      expect(txClient.tuv.findMany).toHaveBeenCalled();
      expect(mockPrisma.tuv.findMany).not.toHaveBeenCalled();
      expect(result).toHaveLength(1);
    });
  });

  describe("getTuv", () => {
    it("should return a single TUV by ID", async () => {
      mockPrisma.tuv.findUnique.mockResolvedValue(mockTuv);

      const result = await getTuv("tuv-1");

      expect(mockPrisma.tuv.findUnique).toHaveBeenCalledWith({
        where: { id: "tuv-1", deleted_at: null },
      });
      expect(result).toEqual(mockTuv);
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(getTuv("")).rejects.toThrow(BadRequestError);
      await expect(getTuv("")).rejects.toThrow("tuv ID is required");
    });

    it("should throw NotFoundError when TUV not found", async () => {
      mockPrisma.tuv.findUnique.mockResolvedValue(null);

      await expect(getTuv("nonexistent")).rejects.toThrow(NotFoundError);
      await expect(getTuv("nonexistent")).rejects.toThrow("Tuv not found");
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        tuv: {
          findUnique: jest.fn().mockResolvedValue(mockTuv),
        },
      };

      const result = await getTuv("tuv-1", txClient as any);

      expect(txClient.tuv.findUnique).toHaveBeenCalled();
      expect(result).toEqual(mockTuv);
    });
  });

  describe("createTuv", () => {
    it("should create a new TUV with generated ID", async () => {
      const newTuvData = {
        name: "New TUV",
        address: "New Street 456",
        city: "Berlin",
        postal_code: "10115",
      };
      // First call returns existing ID, second returns null (unique)
      mockPrisma.tuv.findUnique.mockResolvedValueOnce(null);
      mockPrisma.tuv.create.mockResolvedValue({
        ...mockTuv,
        id: "GENERATEDID12345678",
        ...newTuvData,
      });

      const result = await createTuv(newTuvData as any);

      expect(mockPrisma.tuv.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          id: "GENERATEDID12345678",
          ...newTuvData,
        }),
      });
      expect(result.name).toBe("New TUV");
    });

    it("should regenerate ID if already exists", async () => {
      const newTuvData = {
        name: "New TUV",
        address: "New Street 456",
      };
      // First ID exists, second is unique
      mockPrisma.tuv.findUnique
        .mockResolvedValueOnce(mockTuv)
        .mockResolvedValueOnce(null);
      mockPrisma.tuv.create.mockResolvedValue({
        ...mockTuv,
        ...newTuvData,
      });

      await createTuv(newTuvData as any);

      // Should check twice due to ID collision
      expect(mockPrisma.tuv.findUnique).toHaveBeenCalledTimes(2);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        tuv: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue(mockTuv),
        },
      };

      await createTuv(mockTuv as any, txClient as any);

      expect(txClient.tuv.create).toHaveBeenCalled();
      expect(mockPrisma.tuv.create).not.toHaveBeenCalled();
    });
  });

  describe("updateTuv", () => {
    it("should update an existing TUV", async () => {
      const updateData = { name: "Updated TUV Name" };
      mockPrisma.tuv.findUnique.mockResolvedValue(mockTuv);
      mockPrisma.tuv.update.mockResolvedValue({ ...mockTuv, ...updateData });

      const result = await updateTuv("tuv-1", updateData);

      expect(mockPrisma.tuv.update).toHaveBeenCalledWith({
        where: { id: "tuv-1" },
        data: updateData,
      });
      expect(result.name).toBe("Updated TUV Name");
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(updateTuv("", { name: "Test" })).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError when TUV not found", async () => {
      mockPrisma.tuv.findUnique.mockResolvedValue(null);

      await expect(updateTuv("nonexistent", { name: "Test" })).rejects.toThrow(
        NotFoundError
      );
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        tuv: {
          findUnique: jest.fn().mockResolvedValue(mockTuv),
          update: jest.fn().mockResolvedValue(mockTuv),
        },
      };

      await updateTuv("tuv-1", { name: "Test" }, txClient as any);

      expect(txClient.tuv.update).toHaveBeenCalled();
    });
  });

  describe("deleteTuvs", () => {
    it("should soft delete multiple TUVs", async () => {
      mockPrisma.tuv.findMany.mockResolvedValue([
        mockTuv,
        { ...mockTuv, id: "tuv-2" },
      ]);
      mockPrisma.tuv.updateMany.mockResolvedValue({ count: 2 });

      const result = await deleteTuvs(["tuv-1", "tuv-2"]);

      expect(mockPrisma.tuv.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["tuv-1", "tuv-2"] } },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result.count).toBe(2);
    });

    it("should throw BadRequestError when IDs array is empty", async () => {
      await expect(deleteTuvs([])).rejects.toThrow(BadRequestError);
      await expect(deleteTuvs([])).rejects.toThrow("tuv IDs are required");
    });

    it("should throw BadRequestError when IDs is not provided", async () => {
      await expect(deleteTuvs(null as any)).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError for invalid IDs", async () => {
      mockPrisma.tuv.findMany.mockResolvedValue([mockTuv]); // Only one found

      await expect(deleteTuvs(["tuv-1", "invalid-id"])).rejects.toThrow(
        NotFoundError
      );
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        tuv: {
          findMany: jest.fn().mockResolvedValue([mockTuv]),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
      };

      await deleteTuvs(["tuv-1"], txClient as any);

      expect(txClient.tuv.updateMany).toHaveBeenCalled();
    });
  });

  describe("checkTuvExist", () => {
    it("should return true when single TUV exists", async () => {
      mockPrisma.tuv.findUnique.mockResolvedValue(mockTuv);

      const result = await checkTuvExist("tuv-1");

      expect(result).toBe(true);
    });

    it("should throw NotFoundError when single TUV not found", async () => {
      mockPrisma.tuv.findUnique.mockResolvedValue(null);

      await expect(checkTuvExist("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should return true when all TUVs in array exist", async () => {
      mockPrisma.tuv.findMany.mockResolvedValue([
        { id: "tuv-1" },
        { id: "tuv-2" },
      ]);

      const result = await checkTuvExist(["tuv-1", "tuv-2"]);

      expect(result).toBe(true);
    });

    it("should throw NotFoundError with invalid IDs listed", async () => {
      mockPrisma.tuv.findMany.mockResolvedValue([{ id: "tuv-1" }]);

      await expect(checkTuvExist(["tuv-1", "invalid-1", "invalid-2"])).rejects.toThrow(
        "Invalid tuv IDs: invalid-1, invalid-2"
      );
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        tuv: {
          findUnique: jest.fn().mockResolvedValue(mockTuv),
        },
      };

      await checkTuvExist("tuv-1", txClient as any);

      expect(txClient.tuv.findUnique).toHaveBeenCalled();
    });
  });
});
