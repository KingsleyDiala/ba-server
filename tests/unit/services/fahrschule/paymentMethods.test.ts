/**
 * Payment Methods Service Unit Tests
 *
 * Tests for payment method CRUD operations:
 * - Get all payment methods
 * - Get single payment method
 * - Create payment method
 * - Update payment method
 * - Delete payment methods (soft delete)
 * - Check payment method exists
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../helpers/app-error.mock.js";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// Mock aux functions
jest.unstable_mockModule("../../../../src/services/db/auxFunctions.js", () => ({
  __esModule: true,
  generateUniqueNumericalID: jest.fn(() => "generated-id-12345"),
}));

// Mock Prisma client
const mockFindMany = jest.fn();
const mockFindUnique = jest.fn();
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockUpdateMany = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    studentPaymentMethod: {
      findMany: mockFindMany,
      findUnique: mockFindUnique,
      create: mockCreate,
      update: mockUpdate,
      updateMany: mockUpdateMany,
    },
  },
}));

describe("Payment Methods Service Tests", () => {
  let getAllPaymentMethods: typeof import("../../../../src/services/db/fahrschule/paymentMethods.js").getAllPaymentMethods;
  let getPaymentMethod: typeof import("../../../../src/services/db/fahrschule/paymentMethods.js").getPaymentMethod;
  let createPaymentMethod: typeof import("../../../../src/services/db/fahrschule/paymentMethods.js").createPaymentMethod;
  let updatePaymentMethod: typeof import("../../../../src/services/db/fahrschule/paymentMethods.js").updatePaymentMethod;
  let deletePaymentMethods: typeof import("../../../../src/services/db/fahrschule/paymentMethods.js").deletePaymentMethods;
  let checkPaymentMethodExist: typeof import("../../../../src/services/db/fahrschule/paymentMethods.js").checkPaymentMethodExist;

  const mockPaymentMethod = {
    id: "pm-123",
    name: "Bank Transfer",
    description: "Pay via bank transfer",
    is_active: true,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
  };

  beforeAll(async () => {
    const module = await import("../../../../src/services/db/fahrschule/paymentMethods.js");
    getAllPaymentMethods = module.getAllPaymentMethods;
    getPaymentMethod = module.getPaymentMethod;
    createPaymentMethod = module.createPaymentMethod;
    updatePaymentMethod = module.updatePaymentMethod;
    deletePaymentMethods = module.deletePaymentMethods;
    checkPaymentMethodExist = module.checkPaymentMethodExist;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getAllPaymentMethods", () => {
    const mockPaymentMethods = [
      {
        id: "pm-1",
        name: "Bank Transfer",
        description: "Pay via bank transfer",
        deleted_at: null,
      },
      {
        id: "pm-2",
        name: "Credit Card",
        description: "Pay via credit card",
        deleted_at: null,
      },
      {
        id: "pm-3",
        name: "Cash",
        description: "Pay with cash",
        deleted_at: null,
      },
    ];

    it("should return all active payment methods", async () => {
      mockFindMany.mockResolvedValue(mockPaymentMethods);

      const result = await getAllPaymentMethods();

      expect(mockFindMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        orderBy: { name: "asc" },
      });
      expect(result).toEqual(mockPaymentMethods);
    });

    it("should return empty array when no payment methods exist", async () => {
      mockFindMany.mockResolvedValue([]);

      const result = await getAllPaymentMethods();

      expect(result).toEqual([]);
    });
  });

  describe("getPaymentMethod", () => {
    it("should return a single payment method by ID", async () => {
      mockFindUnique.mockResolvedValueOnce(mockPaymentMethod); // For check
      mockFindUnique.mockResolvedValueOnce(mockPaymentMethod); // For actual get

      const result = await getPaymentMethod("pm-123");

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: { id: "pm-123", deleted_at: null },
      });
      expect(result).toEqual(mockPaymentMethod);
    });

    it("should throw NotFoundError when payment method not found", async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(getPaymentMethod("non-existent")).rejects.toThrow(
        "Payment method not found"
      );
    });
  });

  describe("createPaymentMethod", () => {
    const newPaymentMethodData = {
      name: "PayPal",
      description: "Pay via PayPal",
      is_active: true,
    } as any;

    it("should create a new payment method with generated ID", async () => {
      mockFindUnique.mockResolvedValue(null); // ID doesn't exist yet
      mockCreate.mockResolvedValue({
        ...newPaymentMethodData,
        id: "generated-id-12345",
        created_at: new Date(),
        updated_at: new Date(),
      });

      const result = await createPaymentMethod(newPaymentMethodData);

      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          ...newPaymentMethodData,
          id: "generated-id-12345",
        },
      });
      expect(result.id).toBe("generated-id-12345");
      expect(result.name).toBe("PayPal");
    });

    it("should generate a new ID if generated ID already exists", async () => {
      const { generateUniqueNumericalID } = await import(
        "../../../../src/services/db/auxFunctions.js"
      );

      // First call returns existing ID, second call returns unique ID
      (generateUniqueNumericalID as jest.Mock)
        .mockReturnValueOnce("existing-id")
        .mockReturnValueOnce("new-unique-id");

      mockFindUnique
        .mockResolvedValueOnce({ id: "existing-id" }) // ID exists
        .mockResolvedValueOnce(null); // New ID doesn't exist

      mockCreate.mockResolvedValue({
        ...newPaymentMethodData,
        id: "new-unique-id",
      });

      const result = await createPaymentMethod(newPaymentMethodData);

      expect(result.id).toBe("new-unique-id");
    });
  });

  describe("updatePaymentMethod", () => {
    const updateData = {
      name: "Updated Bank Transfer",
      description: "Updated description",
    };

    it("should update a payment method", async () => {
      mockFindUnique.mockResolvedValue(mockPaymentMethod); // For check
      mockUpdate.mockResolvedValue({
        ...mockPaymentMethod,
        ...updateData,
      });

      const result = await updatePaymentMethod("pm-123", updateData);

      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: "pm-123" },
        data: updateData,
      });
      expect(result.name).toBe("Updated Bank Transfer");
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(updatePaymentMethod("", updateData)).rejects.toThrow(
        "payment method ID is required"
      );
    });

    it("should throw NotFoundError when payment method not found", async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(updatePaymentMethod("non-existent", updateData)).rejects.toThrow(
        "Payment method not found"
      );
    });
  });

  describe("deletePaymentMethods", () => {
    it("should soft delete multiple payment methods", async () => {
      const idsToDelete = ["pm-1", "pm-2"];
      mockFindMany.mockResolvedValue([{ id: "pm-1" }, { id: "pm-2" }]);
      mockUpdateMany.mockResolvedValue({ count: 2 });

      const result = await deletePaymentMethods(idsToDelete);

      expect(mockUpdateMany).toHaveBeenCalledWith({
        where: { id: { in: idsToDelete } },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result.count).toBe(2);
    });

    it("should throw BadRequestError when ids is empty", async () => {
      await expect(deletePaymentMethods([])).rejects.toThrow(
        "payment method IDs are required"
      );
    });

    it("should throw BadRequestError when ids is null/undefined", async () => {
      await expect(deletePaymentMethods(null as any)).rejects.toThrow(
        "payment method IDs are required"
      );
    });

    it("should throw NotFoundError when some IDs do not exist", async () => {
      const idsToDelete = ["pm-1", "non-existent"];
      mockFindMany.mockResolvedValue([{ id: "pm-1" }]); // Only pm-1 exists

      await expect(deletePaymentMethods(idsToDelete)).rejects.toThrow(
        "Records not found! non-existent."
      );
    });
  });

  describe("checkPaymentMethodExist", () => {
    it("should return true when single payment method exists", async () => {
      mockFindUnique.mockResolvedValue(mockPaymentMethod);

      const result = await checkPaymentMethodExist("pm-123");

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: { id: "pm-123" },
      });
      expect(result).toBe(true);
    });

    it("should throw NotFoundError when single payment method not found", async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(checkPaymentMethodExist("non-existent")).rejects.toThrow(
        "Payment method not found"
      );
    });

    it("should return true when all payment methods in array exist", async () => {
      mockFindMany.mockResolvedValue([{ id: "pm-1" }, { id: "pm-2" }]);

      const result = await checkPaymentMethodExist(["pm-1", "pm-2"]);

      expect(result).toBe(true);
    });

    it("should throw NotFoundError when some payment methods in array not found", async () => {
      mockFindMany.mockResolvedValue([{ id: "pm-1" }]); // Only pm-1 found

      await expect(checkPaymentMethodExist(["pm-1", "pm-2"])).rejects.toThrow(
        "Records not found! pm-2."
      );
    });
  });
});
