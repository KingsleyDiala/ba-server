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
  class: {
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

describe("Class Service", () => {
  let getAllClasses: typeof import("../../../../../src/services/db/fahrschule/classes.js").getAllClasses;
  let getClass: typeof import("../../../../../src/services/db/fahrschule/classes.js").getClass;
  let createClass: typeof import("../../../../../src/services/db/fahrschule/classes.js").createClass;
  let updateClass: typeof import("../../../../../src/services/db/fahrschule/classes.js").updateClass;
  let deleteClasses: typeof import("../../../../../src/services/db/fahrschule/classes.js").deleteClasses;
  let checkClassExist: typeof import("../../../../../src/services/db/fahrschule/classes.js").checkClassExist;
  let validateClasses: typeof import("../../../../../src/services/db/fahrschule/classes.js").validateClasses;

  const mockClass = {
    id: "class-123",
    name: "Klasse B",
    category: "B",
    description: "Standard car license",
    is_active: true,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    training_details: [],
  };

  beforeAll(async () => {
    const module = await import("../../../../../src/services/db/fahrschule/classes.js");
    getAllClasses = module.getAllClasses;
    getClass = module.getClass;
    createClass = module.createClass;
    updateClass = module.updateClass;
    deleteClasses = module.deleteClasses;
    checkClassExist = module.checkClassExist;
    validateClasses = module.validateClasses;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGenerateUniqueAlphanumericID.mockReturnValue("new-class-id-123");
  });

  describe("getAllClasses", () => {
    it("should return all non-deleted classes ordered by name", async () => {
      const mockClasses = [
        mockClass,
        { ...mockClass, id: "class-456", name: "Klasse A" },
      ];
      mockPrisma.class.findMany.mockResolvedValue(mockClasses);

      const result = await getAllClasses();

      expect(result).toEqual(mockClasses);
      expect(mockPrisma.class.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        orderBy: { name: "asc" },
        include: {
          training_details: { where: { deleted_at: null } },
        },
      });
    });

    it("should return empty array when no classes exist", async () => {
      mockPrisma.class.findMany.mockResolvedValue([]);

      const result = await getAllClasses();

      expect(result).toEqual([]);
    });

    it("should include training details in the response", async () => {
      const classWithDetails = {
        ...mockClass,
        training_details: [
          { id: "td-1", name: "Grundausbildung", deleted_at: null },
        ],
      };
      mockPrisma.class.findMany.mockResolvedValue([classWithDetails]);

      const result = await getAllClasses();

      expect(result[0].training_details).toHaveLength(1);
    });
  });

  describe("getClass", () => {
    it("should return a single class by ID with training details", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(mockClass);

      const result = await getClass("class-123");

      expect(result).toEqual(mockClass);
      expect(mockPrisma.class.findUnique).toHaveBeenCalledWith({
        where: { id: "class-123" },
        include: {
          training_details: { where: { deleted_at: null } },
        },
      });
    });

    it("should throw NotFoundError when class does not exist", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(null);

      await expect(getClass("non-existent")).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("createClass", () => {
    const createClassData = {
      id: "", // Will be overwritten
      name: "Klasse C",
      category: "C",
      description: "Truck license",
      is_active: true,
      deleted_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    } as any;

    it("should create a new class with generated ID", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(null); // ID doesn't exist
      mockPrisma.class.create.mockResolvedValue({
        ...createClassData,
        id: "new-class-id-123",
        training_details: [],
      });

      const result = await createClass(createClassData);

      expect(result.id).toBe("new-class-id-123");
      expect(result.name).toBe("Klasse C");
      expect(mockPrisma.class.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          id: "new-class-id-123",
          name: "Klasse C",
        }),
        include: {
          training_details: { where: { deleted_at: null } },
        },
      });
    });

    it("should generate new ID if first ID already exists (collision prevention)", async () => {
      mockPrisma.class.findUnique
        .mockResolvedValueOnce({ id: "existing-id" }) // First ID exists
        .mockResolvedValueOnce(null); // Second ID is available

      mockGenerateUniqueAlphanumericID
        .mockReturnValueOnce("existing-id")
        .mockReturnValueOnce("unique-id-456");

      mockPrisma.class.create.mockResolvedValue({
        ...createClassData,
        id: "unique-id-456",
        training_details: [],
      });

      await createClass(createClassData);

      expect(mockGenerateUniqueAlphanumericID).toHaveBeenCalledTimes(2);
      expect(mockPrisma.class.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          id: "unique-id-456",
        }),
        include: expect.any(Object),
      });
    });
  });

  describe("updateClass", () => {
    it("should update an existing class", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(mockClass);
      mockPrisma.class.update.mockResolvedValue({
        ...mockClass,
        name: "Updated Class Name",
      });

      const result = await updateClass("class-123", {
        ...mockClass,
        name: "Updated Class Name",
      } as any);

      expect(result.name).toBe("Updated Class Name");
      expect(mockPrisma.class.update).toHaveBeenCalledWith({
        where: { id: "class-123" },
        data: expect.objectContaining({
          name: "Updated Class Name",
        }),
        include: {
          training_details: { where: { deleted_at: null } },
        },
      });
    });

    it("should throw NotFoundError when class does not exist", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(null);

      await expect(
        updateClass("non-existent", { name: "New Name" } as any)
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });
  });

  describe("deleteClasses", () => {
    it("should soft delete multiple classes", async () => {
      mockPrisma.class.findMany.mockResolvedValue([
        { id: "class-1" },
        { id: "class-2" },
      ]);
      mockPrisma.class.updateMany.mockResolvedValue({ count: 2 });

      const result = await deleteClasses(["class-1", "class-2"]);

      expect(result.count).toBe(2);
      expect(mockPrisma.class.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["class-1", "class-2"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw BadRequestError when ids array is empty", async () => {
      await expect(deleteClasses([])).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw BadRequestError when ids is null/undefined", async () => {
      await expect(deleteClasses(null as any)).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when some classes do not exist", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1" }]); // Only one found

      await expect(deleteClasses(["class-1", "class-2"])).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });
  });

  describe("checkClassExist", () => {
    it("should return true when class exists (single ID)", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(mockClass);

      const result = await checkClassExist("class-123");

      expect(result).toBe(true);
    });

    it("should throw NotFoundError when class does not exist (single ID)", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(null);

      await expect(checkClassExist("non-existent")).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should return true when all classes exist (array of IDs)", async () => {
      mockPrisma.class.findMany.mockResolvedValue([
        { id: "class-1" },
        { id: "class-2" },
      ]);

      const result = await checkClassExist(["class-1", "class-2"]);

      expect(result).toBe(true);
    });

    it("should throw NotFoundError when some classes do not exist (array of IDs)", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1" }]);

      await expect(checkClassExist(["class-1", "class-2"])).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should throw BadRequestError when empty array provided", async () => {
      await expect(checkClassExist([])).rejects.toThrow(appErrorMock.BadRequestError);
    });
  });

  describe("validateClasses", () => {
    it("should validate a single class ID successfully", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(mockClass);

      await expect(validateClasses("class-123")).resolves.not.toThrow();

      expect(mockPrisma.class.findUnique).toHaveBeenCalledWith({
        where: { id: "class-123" },
      });
    });

    it("should throw BadRequestError when ID is null/undefined", async () => {
      await expect(validateClasses(null as any)).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when single class does not exist", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(null);

      await expect(validateClasses("non-existent")).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should validate array of class IDs successfully", async () => {
      mockPrisma.class.findMany.mockResolvedValue([
        { id: "class-1" },
        { id: "class-2" },
      ]);

      await expect(validateClasses(["class-1", "class-2"])).resolves.not.toThrow();

      expect(mockPrisma.class.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ["class-1", "class-2"] },
          deleted_at: null,
        },
        select: { id: true },
      });
    });

    it("should throw NotFoundError when some IDs in array are invalid", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1" }]);

      await expect(validateClasses(["class-1", "class-invalid"])).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should only check for non-deleted classes in array validation", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-1" }]);

      try {
        await validateClasses(["class-1", "deleted-class"]);
      } catch {
        // Expected to throw
      }

      expect(mockPrisma.class.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });
  });

  describe("Edge Cases", () => {
    it("should handle class with special characters in name", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(null);
      mockPrisma.class.create.mockResolvedValue({
        id: "new-class-id-123",
        name: "Klasse B / BE (Kombi)",
        category: "BE",
        training_details: [],
      });

      const result = await createClass({
        name: "Klasse B / BE (Kombi)",
        category: "BE",
      } as any);

      expect(result.name).toBe("Klasse B / BE (Kombi)");
    });

    it("should handle class with training details relationship", async () => {
      const classWithTrainingDetails = {
        ...mockClass,
        training_details: [
          { id: "td-1", name: "Theorie", hours: 12 },
          { id: "td-2", name: "Praxis", hours: 20 },
        ],
      };
      mockPrisma.class.findUnique.mockResolvedValue(classWithTrainingDetails);

      const result = await getClass("class-123");

      expect(result.training_details).toHaveLength(2);
    });

    it("should handle update with partial data", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(mockClass);
      mockPrisma.class.update.mockResolvedValue({
        ...mockClass,
        description: "Updated description only",
      });

      const result = await updateClass("class-123", {
        description: "Updated description only",
      } as any);

      expect(result.description).toBe("Updated description only");
      expect(result.name).toBe("Klasse B"); // Unchanged
    });
  });
});
