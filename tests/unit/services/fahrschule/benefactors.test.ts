import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============================================================================
// Benefactors Service Tests
// Tests for benefactor (paying party) CRUD operations
// ============================================================================

// Mock Prisma client
const mockBenefactorFindMany = jest.fn();
const mockBenefactorFindUnique = jest.fn();
const mockBenefactorFindFirst = jest.fn();
const mockBenefactorCreate = jest.fn();
const mockBenefactorUpdate = jest.fn();
const mockBenefactorUpdateMany = jest.fn();
const mockStudentFindMany = jest.fn();

const mockTrainingInvoiceCount = jest.fn();
const mockStudentCount = jest.fn();

const mockBranchFindMany = jest.fn();
const mockStudentPaymentMethodFindMany = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    benefactor: {
      findMany: mockBenefactorFindMany,
      findUnique: mockBenefactorFindUnique,
      findFirst: mockBenefactorFindFirst,
      create: mockBenefactorCreate,
      update: mockBenefactorUpdate,
      updateMany: mockBenefactorUpdateMany,
    },
    student: {
      findMany: mockStudentFindMany,
      count: mockStudentCount,
    },
    trainingInvoice: {
      count: mockTrainingInvoiceCount,
    },
    branch: {
      findMany: mockBranchFindMany,
    },
    studentPaymentMethod: {
      findMany: mockStudentPaymentMethodFindMany,
    },
  },
}));

// Mock appError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  ConflictError: class ConflictError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "ConflictError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock aux functions
jest.unstable_mockModule("../../../../src/services/db/auxFunctions.js", () => ({
  __esModule: true,
  generateUniqueNumericalID: jest.fn(() => "1234567890"),
}));

// Mock branches service
const mockCheckBranchExist = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/branches.js", () => ({
  __esModule: true,
  checkBranchExist: mockCheckBranchExist,
}));

// Mock include objects
jest.unstable_mockModule("../../../../src/services/db/fahrschule/include-objects.js", () => ({
  __esModule: true,
  benefactorInclude: {
    students: true,
    branches: true,
    payment_methods: true,
  },
  benefactorListInclude: {
    branches: { select: { id: true, name: true } },
    students: { where: { deleted_at: null }, select: { id: true, first_name: true, last_name: true } },
    payment_methods: { select: { id: true, name: true } },
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      alreadyExists: (entity: string) => `${entity} already exists`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      cannotDeleteBenefactorWithUnpaidInvoices: (count: number) =>
        `Cannot delete benefactor with ${count} unpaid invoices`,
      cannotDeleteBenefactorWithActiveStudents: (count: number) =>
        `Cannot delete benefactor with ${count} active students`,
      cannotDeleteBenefactorWithOutstandingBalance: (amount: string) =>
        `Cannot delete benefactor with outstanding balance of ${amount}`,
    },
  },
  createServiceMessages: () => ({
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      alreadyExists: (entity: string) => `${entity} already exists`,
      cannotDeleteBenefactorWithUnpaidInvoices: (count: number) =>
        `Cannot delete benefactor with ${count} unpaid invoices`,
      cannotDeleteBenefactorWithActiveStudents: (count: number) =>
        `Cannot delete benefactor with ${count} active students`,
      cannotDeleteBenefactorWithOutstandingBalance: (amount: string) =>
        `Cannot delete benefactor with outstanding balance of ${amount}`,
    },
  }),
}));

// Mock company settings
const mockGetCompanySettings = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: mockGetCompanySettings,
}));

describe("Benefactors Service", () => {
  let benefactorsService: typeof import("../../../../src/services/db/fahrschule/benefactors.js");

  const mockBenefactor = {
    id: "benef-123",
    name: "Test Company GmbH",
    address: "Test Street 1",
    additional_address: null,
    city: "Berlin",
    postcode: "10115",
    telephone: "+49 123 456789",
    telephone_office: "+49 123 456780",
    email: "test@company.de",
    info: "Test info",
    credit_limit: 5000,
    deleted_at: null,
    students: [],
    branches: [{ id: "branch-1", name: "Main Branch" }],
    payment_methods: [{ id: "pm-1", name: "Bank Transfer" }],
  };

  const mockCreateData = {
    name: "New Company GmbH",
    address: "New Street 1",
    additional_address: null,
    city: "Munich",
    postcode: "80331",
    telephone: "+49 89 123456",
    telephone_office: "+49 89 123457",
    email: "new@company.de",
    info: "New company info",
    branch_ids: ["branch-1"],
    payment_method_ids: ["pm-1"],
  };

  beforeAll(async () => {
    benefactorsService = await import("../../../../src/services/db/fahrschule/benefactors.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mock implementations to clear any leftover mockResolvedValueOnce queue
    mockBenefactorFindFirst.mockReset();
    mockBenefactorCreate.mockReset();
    mockBenefactorUpdate.mockReset();
    mockBenefactorFindMany.mockReset();
    mockBenefactorFindUnique.mockReset();
    mockBenefactorUpdateMany.mockReset();
    mockStudentFindMany.mockReset();
    mockTrainingInvoiceCount.mockReset();
    mockStudentCount.mockReset();
    mockBranchFindMany.mockReset();
    mockStudentPaymentMethodFindMany.mockReset();
    mockGetCompanySettings.mockResolvedValue({ default_benefactor_credit_limit: 5000 });
    mockCheckBranchExist.mockResolvedValue(true);
    // Default: all branch IDs and payment method IDs are valid
    mockBranchFindMany.mockResolvedValue([{ id: "branch-1" }]);
    mockStudentPaymentMethodFindMany.mockResolvedValue([{ id: "pm-1" }]);
  });

  // ==========================================================================
  // getAllBenefactors Tests
  // ==========================================================================

  describe("getAllBenefactors", () => {
    it("should return all non-deleted benefactors", async () => {
      mockBenefactorFindMany.mockResolvedValueOnce([mockBenefactor]);

      const result = await benefactorsService.getAllBenefactors();

      expect(result).toHaveLength(1);
      expect(result[0].name).toBe("Test Company GmbH");
      expect(mockBenefactorFindMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
        orderBy: { name: "asc" },
      });
    });

    it("should return empty array when no benefactors exist", async () => {
      mockBenefactorFindMany.mockResolvedValueOnce([]);

      const result = await benefactorsService.getAllBenefactors();

      expect(result).toHaveLength(0);
    });

    it("should order benefactors by name ascending", async () => {
      const benefactors = [
        { ...mockBenefactor, id: "b1", name: "Alpha GmbH" },
        { ...mockBenefactor, id: "b2", name: "Beta GmbH" },
      ];
      mockBenefactorFindMany.mockResolvedValueOnce(benefactors);

      await benefactorsService.getAllBenefactors();

      expect(mockBenefactorFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { name: "asc" },
        })
      );
    });
  });

  // ==========================================================================
  // getBenefactor Tests
  // ==========================================================================

  describe("getBenefactor", () => {
    it("should return a single benefactor by id", async () => {
      // First findFirst: checkBenefactorExist, Second findFirst: actual lookup with deleted_at: null
      mockBenefactorFindFirst
        .mockResolvedValueOnce(mockBenefactor) // checkBenefactorExist
        .mockResolvedValueOnce(mockBenefactor); // findFirst with deleted_at: null

      const result = await benefactorsService.getBenefactor({ id: "benef-123" });

      expect(result.id).toBe("benef-123");
      expect(result.name).toBe("Test Company GmbH");
    });

    it("should throw BadRequestError when id is not provided", async () => {
      await expect(benefactorsService.getBenefactor({})).rejects.toThrow("benefactor ID is required");
    });

    it("should throw NotFoundError when benefactor does not exist", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(null);

      await expect(benefactorsService.getBenefactor({ id: "nonexistent" })).rejects.toThrow(
        "Benefactor not found"
      );
    });
  });

  // ==========================================================================
  // createBenefactor Tests
  // ==========================================================================

  describe("createBenefactor", () => {
    it("should create a new benefactor", async () => {
      mockBenefactorFindFirst
        .mockResolvedValueOnce(null) // email check
        .mockResolvedValueOnce(null); // id check
      mockBenefactorCreate.mockResolvedValueOnce({
        ...mockBenefactor,
        id: "1234567890",
        name: mockCreateData.name,
      });

      const result = await benefactorsService.createBenefactor(mockCreateData);

      expect(result.name).toBe(mockCreateData.name);
      expect(mockBenefactorCreate).toHaveBeenCalled();
    });

    it("should throw ConflictError when benefactor with email already exists", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(mockBenefactor); // email exists

      await expect(benefactorsService.createBenefactor(mockCreateData)).rejects.toThrow(
        "Benefactor with this email already exists"
      );
    });

    it("should throw NotFoundError when branch does not exist", async () => {
      mockBenefactorFindFirst
        .mockResolvedValueOnce(null) // email check
        .mockResolvedValueOnce(null); // id check
      // Branch validation now uses batch query - return empty array to simulate missing branch
      mockBranchFindMany.mockResolvedValue([]);

      await expect(benefactorsService.createBenefactor(mockCreateData)).rejects.toThrow(
        "Branch not found"
      );
    });

    it("should set default credit limit from company settings", async () => {
      mockBenefactorFindFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      mockGetCompanySettings.mockResolvedValueOnce({ default_benefactor_credit_limit: 10000 });
      mockBenefactorCreate.mockResolvedValueOnce({
        ...mockBenefactor,
        credit_limit: 10000,
      });

      await benefactorsService.createBenefactor(mockCreateData);

      expect(mockBenefactorCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            credit_limit: 10000,
          }),
        })
      );
    });

    it("should connect students when provided", async () => {
      mockBenefactorFindFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      mockBenefactorCreate.mockResolvedValueOnce(mockBenefactor);

      await benefactorsService.createBenefactor({
        ...mockCreateData,
        students: ["student-1", "student-2"],
      });

      expect(mockBenefactorCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            students: {
              connect: [{ id: "student-1" }, { id: "student-2" }],
            },
          }),
        })
      );
    });

    it("should generate unique ID", async () => {
      mockBenefactorFindFirst
        .mockResolvedValueOnce(null) // email check
        .mockResolvedValueOnce(null); // id check (id doesn't exist)
      mockBenefactorCreate.mockResolvedValueOnce(mockBenefactor);

      await benefactorsService.createBenefactor(mockCreateData);

      expect(mockBenefactorCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            id: "1234567890",
          }),
        })
      );
    });
  });

  // ==========================================================================
  // updateBenefactor Tests
  // ==========================================================================

  describe("updateBenefactor", () => {
    it("should update an existing benefactor", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(mockBenefactor);
      mockBenefactorUpdate.mockResolvedValueOnce({
        ...mockBenefactor,
        name: "Updated Company",
      });

      const result = await benefactorsService.updateBenefactor("benef-123", {
        ...mockCreateData,
        name: "Updated Company",
      });

      expect(result.name).toBe("Updated Company");
    });

    it("should throw NotFoundError when benefactor does not exist", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(null);

      await expect(
        benefactorsService.updateBenefactor("nonexistent", mockCreateData)
      ).rejects.toThrow("Benefactor not found");
    });

    it("should throw NotFoundError when branch does not exist", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(mockBenefactor);
      // Branch validation now uses batch query - return empty array to simulate missing branch
      mockBranchFindMany.mockResolvedValue([]);

      await expect(
        benefactorsService.updateBenefactor("benef-123", mockCreateData)
      ).rejects.toThrow("Branch not found");
    });

    it("should throw NotFoundError when invalid student IDs provided", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(mockBenefactor);
      mockStudentFindMany.mockResolvedValueOnce([{ id: "student-1" }]); // Only 1 of 2 students exists

      await expect(
        benefactorsService.updateBenefactor("benef-123", {
          ...mockCreateData,
          students: ["student-1", "student-invalid"],
        })
      ).rejects.toThrow("Invalid student IDs: student-invalid");
    });

    it("should set students when provided", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(mockBenefactor);
      mockStudentFindMany.mockResolvedValueOnce([
        { id: "student-1" },
        { id: "student-2" },
      ]);
      mockBenefactorUpdate.mockResolvedValueOnce(mockBenefactor);

      await benefactorsService.updateBenefactor("benef-123", {
        ...mockCreateData,
        students: ["student-1", "student-2"],
      });

      expect(mockBenefactorUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            students: {
              set: [{ id: "student-1" }, { id: "student-2" }],
            },
          }),
        })
      );
    });
  });

  // ==========================================================================
  // deleteBenefactors Tests
  // ==========================================================================

  describe("deleteBenefactors", () => {
    it("should soft delete benefactors", async () => {
      mockBenefactorFindMany
        .mockResolvedValueOnce([{ id: "benef-1" }, { id: "benef-2" }]) // existence check
        .mockResolvedValueOnce([]); // balance check - no outstanding balance
      mockTrainingInvoiceCount.mockResolvedValueOnce(0);
      mockStudentCount.mockResolvedValueOnce(0);
      mockBenefactorUpdateMany.mockResolvedValueOnce({ count: 2 });

      const result = await benefactorsService.deleteBenefactors(["benef-1", "benef-2"]);

      expect(result.count).toBe(2);
      expect(mockBenefactorUpdateMany).toHaveBeenCalledWith({
        where: { id: { in: ["benef-1", "benef-2"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw BadRequestError when ids array is empty", async () => {
      await expect(benefactorsService.deleteBenefactors([])).rejects.toThrow(
        "benefactor IDs are required"
      );
    });

    it("should throw BadRequestError when ids is not provided", async () => {
      await expect(benefactorsService.deleteBenefactors(undefined as any)).rejects.toThrow(
        "benefactor IDs are required"
      );
    });

    it("should throw NotFoundError when invalid IDs provided", async () => {
      mockBenefactorFindMany.mockResolvedValueOnce([{ id: "benef-1" }]); // Only 1 of 2 exists

      await expect(
        benefactorsService.deleteBenefactors(["benef-1", "invalid-id"])
      ).rejects.toThrow("Invalid benefactor IDs: invalid-id");
    });
  });

  // ==========================================================================
  // checkBenefactorExist Tests
  // ==========================================================================

  describe("checkBenefactorExist", () => {
    it("should return true when benefactor exists by id", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(mockBenefactor);

      const result = await benefactorsService.checkBenefactorExist({ id: "benef-123" });

      expect(result).toBe(true);
    });

    it("should return true when benefactor exists by email", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(mockBenefactor);

      const result = await benefactorsService.checkBenefactorExist({ email: "test@company.de" });

      expect(result).toBe(true);
    });

    it("should return false when benefactor does not exist", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(null);

      const result = await benefactorsService.checkBenefactorExist({ id: "nonexistent" });

      expect(result).toBe(false);
    });

    it("should search by both id and email using OR condition", async () => {
      mockBenefactorFindFirst.mockResolvedValueOnce(null);

      await benefactorsService.checkBenefactorExist({ id: "test-id", email: "test@email.de" });

      expect(mockBenefactorFindFirst).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
          OR: [{ id: "test-id" }, { email: "test@email.de" }],
        },
      });
    });
  });
});
