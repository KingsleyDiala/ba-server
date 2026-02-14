/**
 * Training Detail Service Unit Tests
 *
 * Tests training hours/detail management:
 * - getAllTrainingDetailsService - Get all training details for active classes
 * - getSingleTrainingDetailService - Get single training detail by ID
 * - createTrainingDetailService - Create new training detail or duplicate from class
 * - updateTrainingDetailsService - Update training detail
 * - deleteTrainingDetailsService - Soft delete training details
 * - validateTrainingTrainingDetails - Validate training detail IDs exist
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { TrainingHoursType } from "@prisma/client";

// Mock Prisma client
const mockPrisma = {
  trainingHours: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    createMany: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
  },
  class: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
  },
  drivingInstructor: {
    updateMany: jest.fn(),
  },
  priceListEntryType: {
    findUnique: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  serviceMessages: {
    validation: {
      fieldRequired: (field: string) => `${field} is required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} ids: ${ids}`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
    },
    general: {
      prismaError: () => "A database error occurred",
    },
  },
}));

// Mock messages config
jest.unstable_mockModule("../../../../../src/config/messages.js", () => ({
  messages: {
    notFound: (id: string) => `${id} not found`,
  },
}));

// Mock checkClassExist from classes service
const mockCheckClassExist = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/classes.js", () => ({
  checkClassExist: mockCheckClassExist,
}));

// Mock priceListEntryTypeService
const mockPriceListEntryTypeService = {
  exists: jest.fn(),
  getById: jest.fn(),
};

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/priceLists.js", () => ({
  priceListEntryTypeService: mockPriceListEntryTypeService,
}));

describe("TrainingDetailService", () => {
  let trainingDetailService: any;

  const mockClass = {
    id: "class-1",
    name: "Klasse B",
    is_active: true,
    deleted_at: null,
  };

  const mockProduct = {
    id: "product-1",
    name: "Fahrstunde",
    category: "DRIVING",
  };

  const mockTrainingDetail = {
    id: "training-1",
    class_id: "class-1",
    mandatory_hours: 12,
    mins_per_hour: 45,
    type: TrainingHoursType.PRACTICAL,
    product_id: "product-1",
    deleted_at: null,
    class: mockClass,
    product: mockProduct,
  };

  beforeAll(async () => {
    trainingDetailService = await import(
      "../../../../../src/services/db/fahrschule/trainingDetail.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckClassExist.mockResolvedValue(true);
    mockPriceListEntryTypeService.exists.mockResolvedValue(true);
    mockPriceListEntryTypeService.getById.mockResolvedValue(mockProduct);
  });

  // ===========================================================================
  // getAllTrainingDetailsService Tests
  // ===========================================================================
  describe("getAllTrainingDetailsService", () => {
    it("should return all training details for active classes", async () => {
      const mockTrainingDetails = [
        mockTrainingDetail,
        { ...mockTrainingDetail, id: "training-2", type: TrainingHoursType.THEORY },
      ];

      mockPrisma.trainingHours.findMany.mockResolvedValue(mockTrainingDetails);

      const result = await trainingDetailService.getAllTrainingDetailsService();

      expect(result).toHaveLength(2);
      expect(mockPrisma.trainingHours.findMany).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
          class: {
            is_active: true,
            deleted_at: null,
          },
        },
        include: {
          class: true,
          product: true,
        },
      });
    });

    it("should return empty array when no training details exist", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await trainingDetailService.getAllTrainingDetailsService();

      expect(result).toEqual([]);
    });

    it("should not include soft-deleted training details", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([mockTrainingDetail]);

      await trainingDetailService.getAllTrainingDetailsService();

      expect(mockPrisma.trainingHours.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });

    it("should not include training details from inactive classes", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([mockTrainingDetail]);

      await trainingDetailService.getAllTrainingDetailsService();

      expect(mockPrisma.trainingHours.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            class: {
              is_active: true,
              deleted_at: null,
            },
          }),
        })
      );
    });
  });

  // ===========================================================================
  // getSingleTrainingDetailService Tests
  // ===========================================================================
  describe("getSingleTrainingDetailService", () => {
    it("should return a single training detail by ID", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(mockTrainingDetail);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(mockTrainingDetail);

      const result = await trainingDetailService.getSingleTrainingDetailService("training-1");

      expect(result).toEqual(mockTrainingDetail);
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(trainingDetailService.getSingleTrainingDetailService("")).rejects.toThrow(
        /required/i
      );
    });

    it("should throw BadRequestError when ID is undefined", async () => {
      await expect(
        trainingDetailService.getSingleTrainingDetailService(undefined)
      ).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError when training detail does not exist", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(null);

      await expect(
        trainingDetailService.getSingleTrainingDetailService("non-existent")
      ).rejects.toThrow(/not found/i);
    });

    it("should include class and product relations", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(mockTrainingDetail);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(mockTrainingDetail);

      await trainingDetailService.getSingleTrainingDetailService("training-1");

      expect(mockPrisma.trainingHours.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          include: {
            class: true,
            product: true,
          },
        })
      );
    });
  });

  // ===========================================================================
  // createTrainingDetailService Tests
  // ===========================================================================
  describe("createTrainingDetailService", () => {
    const validCreateData = {
      class_id: "class-1",
      mandatory_hours: 12,
      mins_per_hour: 45,
      type: "product-1",
    };

    it("should create a new training detail successfully", async () => {
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null); // No existing duplicate
      mockPrisma.trainingHours.create.mockResolvedValue(mockTrainingDetail);

      const result = await trainingDetailService.createTrainingDetailService(validCreateData);

      expect(result).toEqual(mockTrainingDetail);
      expect(mockPrisma.trainingHours.create).toHaveBeenCalled();
    });

    it("should throw BadRequestError when class_id is not provided", async () => {
      await expect(
        trainingDetailService.createTrainingDetailService({
          ...validCreateData,
          class_id: "",
        })
      ).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when type (product) does not exist", async () => {
      mockPriceListEntryTypeService.exists.mockResolvedValue(false);

      await expect(
        trainingDetailService.createTrainingDetailService(validCreateData)
      ).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError when class does not exist", async () => {
      mockCheckClassExist.mockResolvedValue(false);

      await expect(
        trainingDetailService.createTrainingDetailService(validCreateData)
      ).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError when mandatory_hours is missing without duplicate flag", async () => {
      await expect(
        trainingDetailService.createTrainingDetailService({
          class_id: "class-1",
          type: "product-1",
          mins_per_hour: 45,
        })
      ).rejects.toThrow(/mandatory hours/i);
    });

    it("should throw BadRequestError when mins_per_hour is missing without duplicate flag", async () => {
      await expect(
        trainingDetailService.createTrainingDetailService({
          class_id: "class-1",
          type: "product-1",
          mandatory_hours: 12,
        })
      ).rejects.toThrow(/mins per hour/i);
    });

    it("should throw BadRequestError when type is missing without duplicate flag", async () => {
      await expect(
        trainingDetailService.createTrainingDetailService({
          class_id: "class-1",
          mandatory_hours: 12,
          mins_per_hour: 45,
        })
      ).rejects.toThrow(/training type/i);
    });

    it("should throw ConflictError when duplicate training type exists for class", async () => {
      mockPrisma.trainingHours.findFirst.mockResolvedValue({
        ...mockTrainingDetail,
        class: { name: "Klasse B" },
      });

      await expect(
        trainingDetailService.createTrainingDetailService(validCreateData)
      ).rejects.toThrow(/bereits/i);
    });

    it("should throw ConflictError when same product_id and class_id already exist", async () => {
      // First call returns null (no duplicate type), second call returns existing
      mockPrisma.trainingHours.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(mockTrainingDetail);

      await expect(
        trainingDetailService.createTrainingDetailService(validCreateData)
      ).rejects.toThrow(/bereits/i);
    });

    it("should map Theorie product name to THEORY type", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "Theoriestunde",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.THEORY,
      });

      await trainingDetailService.createTrainingDetailService(validCreateData);

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.THEORY,
          }),
        })
      );
    });

    it("should map Autobahn product name to SPECIAL_HIGHWAY type", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "Autobahnfahrt",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.SPECIAL_HIGHWAY,
      });

      await trainingDetailService.createTrainingDetailService(validCreateData);

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.SPECIAL_HIGHWAY,
          }),
        })
      );
    });

    it("should map Überland product name to SPECIAL_RURAL type", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "Überlandfahrt",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.SPECIAL_RURAL,
      });

      await trainingDetailService.createTrainingDetailService(validCreateData);

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.SPECIAL_RURAL,
          }),
        })
      );
    });

    it("should map Nachtfahrt product name to SPECIAL_NIGHT type", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "Nachtfahrt",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.SPECIAL_NIGHT,
      });

      await trainingDetailService.createTrainingDetailService(validCreateData);

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.SPECIAL_NIGHT,
          }),
        })
      );
    });

    it("should map Simulator product name to SIMULATOR type", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "Simulatorstunde",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.SIMULATOR,
      });

      await trainingDetailService.createTrainingDetailService(validCreateData);

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.SIMULATOR,
          }),
        })
      );
    });

    // Duplicate class details tests
    describe("duplicate class details", () => {
      it("should throw BadRequestError when duplicate_class_details is true but duplicate_class_id is missing", async () => {
        await expect(
          trainingDetailService.createTrainingDetailService({
            class_id: "class-1",
            duplicate_class_details: true,
          })
        ).rejects.toThrow(/required/i);
      });

      it("should throw NotFoundError when duplicate_class_id does not exist", async () => {
        mockCheckClassExist
          .mockResolvedValueOnce(true) // class_id exists
          .mockResolvedValueOnce(false); // duplicate_class_id does not exist

        await expect(
          trainingDetailService.createTrainingDetailService({
            class_id: "class-1",
            duplicate_class_details: true,
            duplicate_class_id: "non-existent-class",
            type: "product-1",
          })
        ).rejects.toThrow(/not found/i);
      });

      it("should duplicate training details from another class", async () => {
        const sourceTrainingDetails = [
          {
            id: "source-training-1",
            mandatory_hours: 10,
            type: TrainingHoursType.PRACTICAL,
            mins_per_hour: 45,
            product_id: "product-1",
          },
          {
            id: "source-training-2",
            mandatory_hours: 5,
            type: TrainingHoursType.THEORY,
            mins_per_hour: 90,
            product_id: "product-2",
          },
        ];

        mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
        mockPrisma.trainingHours.findMany
          .mockResolvedValueOnce(sourceTrainingDetails) // Source training details
          .mockResolvedValueOnce([ // Newly created training details
            { ...mockTrainingDetail, id: "new-training-1" },
            { ...mockTrainingDetail, id: "new-training-2" },
          ]);
        mockPrisma.trainingHours.createMany.mockResolvedValue({ count: 2 });

        const result = await trainingDetailService.createTrainingDetailService({
          class_id: "class-1",
          duplicate_class_details: true,
          duplicate_class_id: "source-class",
          type: "product-1",
        });

        expect(mockPrisma.trainingHours.createMany).toHaveBeenCalled();
        expect(Array.isArray(result)).toBe(true);
      });
    });
  });

  // ===========================================================================
  // updateTrainingDetailsService Tests
  // ===========================================================================
  describe("updateTrainingDetailsService", () => {
    const validUpdateData = {
      mandatory_hours: 15,
      mins_per_hour: 60,
    };

    it("should update training detail successfully", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(mockTrainingDetail);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null); // No duplicate
      mockPrisma.trainingHours.update.mockResolvedValue({
        ...mockTrainingDetail,
        ...validUpdateData,
      });

      const result = await trainingDetailService.updateTrainingDetailsService(
        "training-1",
        validUpdateData
      );

      expect(result.mandatory_hours).toBe(15);
      expect(result.mins_per_hour).toBe(60);
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(
        trainingDetailService.updateTrainingDetailsService("", validUpdateData)
      ).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError when training detail does not exist", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(null);

      await expect(
        trainingDetailService.updateTrainingDetailsService("non-existent", validUpdateData)
      ).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError when new type (product) does not exist", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(mockTrainingDetail);
      mockPriceListEntryTypeService.exists.mockResolvedValue(false);

      await expect(
        trainingDetailService.updateTrainingDetailsService("training-1", {
          type: "invalid-product",
        })
      ).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError when new class does not exist", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(mockTrainingDetail);
      mockCheckClassExist.mockResolvedValue(false);

      await expect(
        trainingDetailService.updateTrainingDetailsService("training-1", {
          class_id: "non-existent-class",
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw ConflictError when new class already has same training type", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(mockTrainingDetail);
      mockPrisma.trainingHours.findFirst.mockResolvedValue({
        ...mockTrainingDetail,
        id: "other-training",
        class: { name: "Klasse B" },
      });

      await expect(
        trainingDetailService.updateTrainingDetailsService("training-1", {
          class_id: "class-2",
        })
      ).rejects.toThrow(/bereits/i);
    });

    it("should throw ConflictError when new type already exists in same class", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(mockTrainingDetail);
      mockPrisma.trainingHours.findFirst
        .mockResolvedValueOnce(null) // First check passes
        .mockResolvedValueOnce({
          ...mockTrainingDetail,
          id: "other-training",
          class: { name: "Klasse B" },
        }); // Duplicate type found

      await expect(
        trainingDetailService.updateTrainingDetailsService("training-1", {
          type: "product-2",
        })
      ).rejects.toThrow(/bereits/i);
    });

    it("should update class connection when class_id is provided", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(mockTrainingDetail);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.update.mockResolvedValue({
        ...mockTrainingDetail,
        class_id: "class-2",
      });

      await trainingDetailService.updateTrainingDetailsService("training-1", {
        class_id: "class-2",
        mins_per_hour: 45,
      });

      expect(mockPrisma.trainingHours.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            class: { connect: { id: "class-2" } },
          }),
        })
      );
    });

    it("should update product connection when type is provided", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(mockTrainingDetail);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.update.mockResolvedValue({
        ...mockTrainingDetail,
        product_id: "product-2",
      });

      await trainingDetailService.updateTrainingDetailsService("training-1", {
        type: "product-2",
        mins_per_hour: 45,
      });

      expect(mockPrisma.trainingHours.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            product: { connect: { id: "product-2" } },
          }),
        })
      );
    });
  });

  // ===========================================================================
  // deleteTrainingDetailsService Tests
  // ===========================================================================
  describe("deleteTrainingDetailsService", () => {
    it("should soft delete training details successfully", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([
        { id: "training-1" },
        { id: "training-2" },
      ]);
      mockPrisma.drivingInstructor.updateMany.mockResolvedValue({ count: 2 });

      const result = await trainingDetailService.deleteTrainingDetailsService([
        "training-1",
        "training-2",
      ]);

      expect(result).toBe(true);
    });

    it("should throw BadRequestError when ids is not provided", async () => {
      await expect(trainingDetailService.deleteTrainingDetailsService(null)).rejects.toThrow(
        /required/i
      );
    });

    it("should throw BadRequestError when ids is empty array", async () => {
      await expect(trainingDetailService.deleteTrainingDetailsService([])).rejects.toThrow(
        /required/i
      );
    });

    it("should throw BadRequestError when ids is not an array", async () => {
      await expect(
        trainingDetailService.deleteTrainingDetailsService("training-1")
      ).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError when some IDs do not exist", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([{ id: "training-1" }]);

      await expect(
        trainingDetailService.deleteTrainingDetailsService(["training-1", "non-existent"])
      ).rejects.toThrow(/non-existent/i);
    });

    it("should throw NotFoundError when all IDs do not exist", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      await expect(
        trainingDetailService.deleteTrainingDetailsService(["non-existent-1", "non-existent-2"])
      ).rejects.toThrow(/non-existent/i);
    });

    it("should set deleted_at timestamp for soft delete", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([{ id: "training-1" }]);
      mockPrisma.drivingInstructor.updateMany.mockResolvedValue({ count: 1 });

      await trainingDetailService.deleteTrainingDetailsService(["training-1"]);

      expect(mockPrisma.drivingInstructor.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["training-1"] } },
        data: expect.objectContaining({
          deleted_at: expect.any(Date),
        }),
      });
    });
  });

  // ===========================================================================
  // validateTrainingTrainingDetails Tests
  // ===========================================================================
  describe("validateTrainingTrainingDetails", () => {
    it("should validate single ID successfully", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(mockTrainingDetail);

      await expect(
        trainingDetailService.validateTrainingTrainingDetails("training-1")
      ).resolves.not.toThrow();
    });

    it("should throw BadRequestError when ID is not provided (undefined)", async () => {
      await expect(
        trainingDetailService.validateTrainingTrainingDetails(undefined)
      ).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ID is not provided (null)", async () => {
      await expect(trainingDetailService.validateTrainingTrainingDetails(null)).rejects.toThrow(
        /required/i
      );
    });

    it("should throw BadRequestError when ID is not provided (empty string)", async () => {
      await expect(trainingDetailService.validateTrainingTrainingDetails("")).rejects.toThrow(
        /required/i
      );
    });

    it("should throw NotFoundError when single ID does not exist", async () => {
      mockPrisma.trainingHours.findUnique.mockResolvedValue(null);

      await expect(
        trainingDetailService.validateTrainingTrainingDetails("non-existent")
      ).rejects.toThrow(/not found/i);
    });

    it("should validate array of IDs successfully", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([
        { id: "training-1" },
        { id: "training-2" },
      ]);

      await expect(
        trainingDetailService.validateTrainingTrainingDetails(["training-1", "training-2"])
      ).resolves.not.toThrow();
    });

    it("should throw NotFoundError when some IDs in array do not exist", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([{ id: "training-1" }]);

      await expect(
        trainingDetailService.validateTrainingTrainingDetails(["training-1", "non-existent"])
      ).rejects.toThrow(/invalid/i);
    });

    it("should throw NotFoundError when all IDs in array do not exist", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      await expect(
        trainingDetailService.validateTrainingTrainingDetails([
          "non-existent-1",
          "non-existent-2",
        ])
      ).rejects.toThrow(/invalid/i);
    });

    it("should only search for non-deleted records", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([
        { id: "training-1" },
        { id: "training-2" },
      ]);

      await trainingDetailService.validateTrainingTrainingDetails(["training-1", "training-2"]);

      expect(mockPrisma.trainingHours.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ["training-1", "training-2"] },
          deleted_at: null,
        },
        select: { id: true },
      });
    });
  });

  // ===========================================================================
  // mapProductNameToTrainingType Tests (via createTrainingDetailService)
  // ===========================================================================
  describe("mapProductNameToTrainingType", () => {
    it("should map English 'theory' to THEORY type", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "theory lesson",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.THEORY,
      });

      await trainingDetailService.createTrainingDetailService({
        class_id: "class-1",
        mandatory_hours: 12,
        mins_per_hour: 45,
        type: "product-1",
      });

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.THEORY,
          }),
        })
      );
    });

    it("should map 'highway' to SPECIAL_HIGHWAY type", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "highway drive",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.SPECIAL_HIGHWAY,
      });

      await trainingDetailService.createTrainingDetailService({
        class_id: "class-1",
        mandatory_hours: 12,
        mins_per_hour: 45,
        type: "product-1",
      });

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.SPECIAL_HIGHWAY,
          }),
        })
      );
    });

    it("should map 'rural' to SPECIAL_RURAL type", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "rural drive",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.SPECIAL_RURAL,
      });

      await trainingDetailService.createTrainingDetailService({
        class_id: "class-1",
        mandatory_hours: 12,
        mins_per_hour: 45,
        type: "product-1",
      });

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.SPECIAL_RURAL,
          }),
        })
      );
    });

    it("should map 'night' to SPECIAL_NIGHT type", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "night driving",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.SPECIAL_NIGHT,
      });

      await trainingDetailService.createTrainingDetailService({
        class_id: "class-1",
        mandatory_hours: 12,
        mins_per_hour: 45,
        type: "product-1",
      });

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.SPECIAL_NIGHT,
          }),
        })
      );
    });

    it("should map 'beleuchtung' to SPECIAL_NIGHT type", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "Beleuchtungsfahrt",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.SPECIAL_NIGHT,
      });

      await trainingDetailService.createTrainingDetailService({
        class_id: "class-1",
        mandatory_hours: 12,
        mins_per_hour: 45,
        type: "product-1",
      });

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.SPECIAL_NIGHT,
          }),
        })
      );
    });

    it("should default to PRACTICAL for unrecognized product names", async () => {
      mockPriceListEntryTypeService.getById.mockResolvedValue({
        ...mockProduct,
        name: "Regular driving lesson",
      });
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);
      mockPrisma.trainingHours.create.mockResolvedValue({
        ...mockTrainingDetail,
        type: TrainingHoursType.PRACTICAL,
      });

      await trainingDetailService.createTrainingDetailService({
        class_id: "class-1",
        mandatory_hours: 12,
        mins_per_hour: 45,
        type: "product-1",
      });

      expect(mockPrisma.trainingHours.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: TrainingHoursType.PRACTICAL,
          }),
        })
      );
    });
  });
});
