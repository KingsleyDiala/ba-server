/**
 * Benefactor Service Unit Tests
 *
 * Tests CRUD operations for benefactors:
 * - getAllBenefactors - Get all benefactors
 * - getBenefactor - Get single benefactor by ID
 * - createBenefactor - Create new benefactor
 * - updateBenefactor - Update existing benefactor
 * - deleteBenefactors - Soft delete benefactors
 * - checkBenefactorExist - Check if benefactor exists
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  benefactor: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  student: {
    findMany: jest.fn(),
    count: jest.fn(),
  },
  trainingInvoice: {
    count: jest.fn(),
  },
  branch: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
  },
  studentPaymentMethod: {
    findMany: jest.fn(),
  },
  companySettings: {
    findFirst: jest.fn(),
    create: jest.fn(),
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

// Mock aux functions
jest.unstable_mockModule("../../../../../src/services/db/auxFunctions.js", () => ({
  generateUniqueNumericalID: jest.fn(() => "1234567890"),
}));

// Mock branches service
const mockCheckBranchExist = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/branches.js", () => ({
  checkBranchExist: mockCheckBranchExist,
}));

// Mock company settings service
const mockGetCompanySettings = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getCompanySettings: mockGetCompanySettings,
}));

// Mock include objects
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/include-objects.js", () => ({
  benefactorInclude: {
    branches: true,
    students: {
      where: { deleted_at: null },
    },
    payment_methods: true,
    credit_transactions: {
      where: { deleted_at: null },
      orderBy: { created_at: "desc" },
    },
  },
  benefactorListInclude: {
    branches: { select: { id: true, name: true } },
    students: { where: { deleted_at: null }, select: { id: true, first_name: true, last_name: true } },
    payment_methods: { select: { id: true, name: true } },
  },
}));

describe("BenefactorService", () => {
  let benefactorService: any;

  const mockBenefactor = {
    id: "benefactor-1",
    name: "Max Mustermann",
    address: "Musterstraße 1",
    additional_address: null,
    city: "Berlin",
    postcode: "10115",
    telephone: "+49123456789",
    telephone_office: "+49987654321",
    email: "max@example.com",
    info: "Test benefactor",
    credit_limit: new Decimal(2000),
    deleted_at: null,
    branches: [{ id: "branch-1", name: "Main Branch" }],
    students: [],
    payment_methods: [{ id: "payment-1", name: "Bank Transfer" }],
    credit_transactions: [],
  };

  const mockCompanySettings = {
    id: "settings-1",
    company_name: "Test Fahrschule",
    default_benefactor_credit_limit: new Decimal(2000),
  };

  beforeAll(async () => {
    benefactorService = await import(
      "../../../../../src/services/db/fahrschule/benefactors.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mock implementations to clear any leftover mockResolvedValueOnce queue
    mockPrisma.benefactor.findMany.mockReset();
    mockPrisma.benefactor.findFirst.mockReset();
    mockPrisma.benefactor.findUnique.mockReset();
    mockPrisma.benefactor.create.mockReset();
    mockPrisma.benefactor.update.mockReset();
    mockPrisma.benefactor.updateMany.mockReset();
    mockPrisma.student.findMany.mockReset();
    mockPrisma.student.count.mockReset();
    mockPrisma.trainingInvoice.count.mockReset();
    mockPrisma.branch.findUnique.mockReset();
    mockPrisma.branch.findMany.mockReset();
    mockPrisma.studentPaymentMethod.findMany.mockReset();
    mockGetCompanySettings.mockResolvedValue(mockCompanySettings);
    mockCheckBranchExist.mockResolvedValue(true);
    // Default: all branch IDs and payment method IDs are valid
    mockPrisma.branch.findMany.mockResolvedValue([{ id: "branch-1" }]);
    mockPrisma.studentPaymentMethod.findMany.mockResolvedValue([{ id: "payment-1" }]);
  });

  // ===========================================================================
  // getAllBenefactors Tests
  // ===========================================================================
  describe("getAllBenefactors", () => {
    it("should return all non-deleted benefactors", async () => {
      const mockBenefactors = [mockBenefactor, { ...mockBenefactor, id: "benefactor-2" }];
      mockPrisma.benefactor.findMany.mockResolvedValue(mockBenefactors);

      const result = await benefactorService.getAllBenefactors();

      expect(result).toHaveLength(2);
      expect(mockPrisma.benefactor.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
        orderBy: { name: "asc" },
      });
    });

    it("should return empty array when no benefactors exist", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([]);

      const result = await benefactorService.getAllBenefactors();

      expect(result).toHaveLength(0);
      expect(result).toEqual([]);
    });

    it("should order benefactors by name ascending", async () => {
      const benefactorA = { ...mockBenefactor, id: "benefactor-a", name: "Anna" };
      const benefactorZ = { ...mockBenefactor, id: "benefactor-z", name: "Zara" };
      mockPrisma.benefactor.findMany.mockResolvedValue([benefactorA, benefactorZ]);

      await benefactorService.getAllBenefactors();

      expect(mockPrisma.benefactor.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { name: "asc" },
        })
      );
    });

    it("should include related branch, students, and payment_method", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([mockBenefactor]);

      await benefactorService.getAllBenefactors();

      expect(mockPrisma.benefactor.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.any(Object),
        })
      );
    });
  });

  // ===========================================================================
  // getBenefactor Tests
  // ===========================================================================
  describe("getBenefactor", () => {
    it("should return a benefactor by ID using findFirst with deleted_at filter", async () => {
      // checkBenefactorExist call
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(mockBenefactor) // checkBenefactorExist
        .mockResolvedValueOnce(mockBenefactor); // findFirst with deleted_at: null

      const result = await benefactorService.getBenefactor({ id: "benefactor-1" });

      expect(result).toEqual(mockBenefactor);
      // Second findFirst call should use deleted_at: null filter
      expect(mockPrisma.benefactor.findFirst).toHaveBeenCalledWith({
        where: { id: "benefactor-1", deleted_at: null },
        include: expect.any(Object),
      });
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(benefactorService.getBenefactor({})).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ID is undefined", async () => {
      await expect(benefactorService.getBenefactor({ id: undefined })).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError when benefactor does not exist", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);

      await expect(benefactorService.getBenefactor({ id: "non-existent" })).rejects.toThrow(
        /not found/i
      );
    });

    it("should not return soft-deleted benefactors", async () => {
      // checkBenefactorExist returns true (record exists but may be soft-deleted check is separate)
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(mockBenefactor) // checkBenefactorExist finds it
        .mockResolvedValueOnce(null); // findFirst with deleted_at: null returns nothing

      // This should still return null (the record is soft-deleted)
      const result = await benefactorService.getBenefactor({ id: "benefactor-1" });
      expect(result).toBeNull();
    });

    it("should include all related data in response", async () => {
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(mockBenefactor) // checkBenefactorExist
        .mockResolvedValueOnce(mockBenefactor); // findFirst

      await benefactorService.getBenefactor({ id: "benefactor-1" });

      expect(mockPrisma.benefactor.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.any(Object),
        })
      );
    });
  });

  // ===========================================================================
  // createBenefactor Tests
  // ===========================================================================
  describe("createBenefactor", () => {
    const createData = {
      name: "New Benefactor",
      address: "New Address 1",
      additional_address: null,
      city: "Munich",
      postcode: "80331",
      telephone: "+49111222333",
      telephone_office: "+49444555666",
      email: "new@example.com",
      info: "New benefactor info",
      branch_ids: ["branch-1"],
      payment_method_ids: ["payment-1"],
    };

    it("should create a new benefactor successfully", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);
      mockPrisma.benefactor.create.mockResolvedValue({
        ...mockBenefactor,
        ...createData,
      });

      const result = await benefactorService.createBenefactor(createData);

      expect(result.email).toBe(createData.email);
      expect(mockPrisma.benefactor.create).toHaveBeenCalled();
    });

    it("should throw ConflictError when benefactor with email already exists", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(mockBenefactor);

      await expect(
        benefactorService.createBenefactor({ ...createData, email: "max@example.com" })
      ).rejects.toThrow(/already exists/i);
    });

    it("should throw NotFoundError when branch does not exist", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);
      // Branch validation now uses batch query - return empty array to simulate missing branch
      mockPrisma.branch.findMany.mockResolvedValue([]);

      await expect(benefactorService.createBenefactor(createData)).rejects.toThrow(/not found/i);
    });

    it("should generate unique ID for new benefactor", async () => {
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(null) // Email check
        .mockResolvedValueOnce(null); // ID check
      mockPrisma.benefactor.create.mockResolvedValue({
        ...mockBenefactor,
        id: "1234567890",
      });

      const result = await benefactorService.createBenefactor(createData);

      expect(result.id).toBeDefined();
    });

    it("should set default credit limit from company settings", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.benefactor.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return { ...mockBenefactor, ...createData, credit_limit: new Decimal(2000) };
      });

      await benefactorService.createBenefactor(createData);

      expect(capturedCreateData.credit_limit.toString()).toBe("2000");
    });

    it("should connect students when provided", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.benefactor.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockBenefactor;
      });

      await benefactorService.createBenefactor({
        ...createData,
        students: ["student-1", "student-2"],
      });

      expect(capturedCreateData.students.connect).toEqual([
        { id: "student-1" },
        { id: "student-2" },
      ]);
    });

    it("should handle empty students array", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.benefactor.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockBenefactor;
      });

      await benefactorService.createBenefactor({
        ...createData,
        students: [],
      });

      expect(capturedCreateData.students.connect).toEqual([]);
    });

    it("should create benefactor without branch_ids", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);
      mockPrisma.benefactor.create.mockResolvedValue(mockBenefactor);

      const dataWithoutBranch = { ...createData, branch_ids: [] };
      await benefactorService.createBenefactor(dataWithoutBranch);

      // With empty branch_ids, branch.findMany should not be called for validation
      expect(mockPrisma.branch.findMany).not.toHaveBeenCalled();
    });

    it("should pass new business fields to Prisma create", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.benefactor.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockBenefactor;
      });

      await benefactorService.createBenefactor({
        ...createData,
        company_registration: "HRB 12345",
        contact_person: "Erika Musterfrau",
        vat_number: "DE123456789",
        send_monthly_statements: true,
        statement_email: "statements@example.com",
      });

      expect(capturedCreateData.company_registration).toBe("HRB 12345");
      expect(capturedCreateData.contact_person).toBe("Erika Musterfrau");
      expect(capturedCreateData.vat_number).toBe("DE123456789");
      expect(capturedCreateData.send_monthly_statements).toBe(true);
      expect(capturedCreateData.statement_email).toBe("statements@example.com");
    });

    it("should handle null values for new business fields", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);

      let capturedCreateData: any;
      mockPrisma.benefactor.create.mockImplementation(args => {
        capturedCreateData = args.data;
        return mockBenefactor;
      });

      await benefactorService.createBenefactor({
        ...createData,
        company_registration: null,
        contact_person: null,
        vat_number: null,
        statement_email: null,
      });

      expect(capturedCreateData.company_registration).toBeNull();
      expect(capturedCreateData.contact_person).toBeNull();
      expect(capturedCreateData.vat_number).toBeNull();
      expect(capturedCreateData.statement_email).toBeNull();
    });
  });

  // ===========================================================================
  // updateBenefactor Tests
  // ===========================================================================
  describe("updateBenefactor", () => {
    const updateData = {
      name: "Updated Name",
      address: "Updated Address",
      additional_address: "Floor 2",
      city: "Hamburg",
      postcode: "20095",
      telephone: "+49777888999",
      telephone_office: "+49111222333",
      email: "updated@example.com",
      info: "Updated info",
      branch_ids: ["branch-1"],
      payment_method_ids: ["payment-1"],
    };

    it("should update benefactor successfully", async () => {
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(mockBenefactor) // existence check
        .mockResolvedValueOnce(null); // email uniqueness check - no conflict
      mockPrisma.benefactor.update.mockResolvedValue({
        ...mockBenefactor,
        ...updateData,
      });

      const result = await benefactorService.updateBenefactor("benefactor-1", updateData);

      expect(result.name).toBe("Updated Name");
      expect(mockPrisma.benefactor.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "benefactor-1" },
        })
      );
    });

    it("should throw NotFoundError when benefactor does not exist", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);

      await expect(
        benefactorService.updateBenefactor("non-existent", updateData)
      ).rejects.toThrow(/not found/i);
    });

    it("should validate and update students when provided", async () => {
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(mockBenefactor) // existence check
        .mockResolvedValueOnce(null); // email uniqueness check - no conflict
      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-1" },
        { id: "student-2" },
      ]);
      mockPrisma.benefactor.update.mockResolvedValue(mockBenefactor);

      await benefactorService.updateBenefactor("benefactor-1", {
        ...updateData,
        students: ["student-1", "student-2"],
      });

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith({
        where: { id: { in: ["student-1", "student-2"] }, deleted_at: null },
        select: { id: true },
      });
    });

    it("should throw NotFoundError when student IDs are invalid", async () => {
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(mockBenefactor) // existence check
        .mockResolvedValueOnce(null); // email uniqueness check - no conflict
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);

      await expect(
        benefactorService.updateBenefactor("benefactor-1", {
          ...updateData,
          students: ["student-1", "invalid-student"],
        })
      ).rejects.toThrow(/invalid.*ids/i);
    });

    it("should throw NotFoundError when branch does not exist", async () => {
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(mockBenefactor) // existence check
        .mockResolvedValueOnce(null); // email uniqueness check - no conflict
      // Branch validation now uses batch query - return empty array to simulate missing branch
      mockPrisma.branch.findMany.mockResolvedValue([]);

      await expect(
        benefactorService.updateBenefactor("benefactor-1", updateData)
      ).rejects.toThrow(/not found/i);
    });

    it("should set students using set operation", async () => {
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(mockBenefactor) // existence check
        .mockResolvedValueOnce(null); // email uniqueness check - no conflict
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);

      let capturedUpdateData: any;
      mockPrisma.benefactor.update.mockImplementation(args => {
        capturedUpdateData = args.data;
        return mockBenefactor;
      });

      await benefactorService.updateBenefactor("benefactor-1", {
        ...updateData,
        students: ["student-1"],
      });

      expect(capturedUpdateData.students.set).toEqual([{ id: "student-1" }]);
    });

    it("should handle empty students array", async () => {
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(mockBenefactor) // existence check
        .mockResolvedValueOnce(null); // email uniqueness check - no conflict
      mockPrisma.benefactor.update.mockResolvedValue(mockBenefactor);

      await benefactorService.updateBenefactor("benefactor-1", {
        ...updateData,
        students: [],
      });

      expect(mockPrisma.student.findMany).not.toHaveBeenCalled();
    });

    it("should update without branch validation when branch_ids is empty", async () => {
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(mockBenefactor) // existence check
        .mockResolvedValueOnce(null); // email uniqueness check - no conflict
      mockPrisma.benefactor.update.mockResolvedValue(mockBenefactor);

      await benefactorService.updateBenefactor("benefactor-1", {
        ...updateData,
        branch_ids: [],
      });

      // With empty branch_ids, branch.findMany should not be called for validation
      expect(mockPrisma.branch.findMany).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // deleteBenefactors Tests
  // ===========================================================================
  describe("deleteBenefactors", () => {
    it("should soft delete multiple benefactors", async () => {
      const ids = ["benefactor-1", "benefactor-2"];
      mockPrisma.benefactor.findMany.mockResolvedValue([
        { id: "benefactor-1" },
        { id: "benefactor-2" },
      ]);
      mockPrisma.benefactor.updateMany.mockResolvedValue({ count: 2 });

      const result = await benefactorService.deleteBenefactors(ids);

      expect(result.count).toBe(2);
      expect(mockPrisma.benefactor.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ids } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw BadRequestError when ids is empty array", async () => {
      await expect(benefactorService.deleteBenefactors([])).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ids is null", async () => {
      await expect(benefactorService.deleteBenefactors(null)).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ids is undefined", async () => {
      await expect(benefactorService.deleteBenefactors(undefined)).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when ids is not an array", async () => {
      await expect(benefactorService.deleteBenefactors("benefactor-1" as any)).rejects.toThrow(
        /required/i
      );
    });

    it("should throw NotFoundError when some benefactor IDs are invalid", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([{ id: "benefactor-1" }]);

      await expect(
        benefactorService.deleteBenefactors(["benefactor-1", "invalid-id"])
      ).rejects.toThrow(/invalid.*ids/i);
    });

    it("should throw NotFoundError when all benefactor IDs are invalid", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([]);

      await expect(
        benefactorService.deleteBenefactors(["invalid-1", "invalid-2"])
      ).rejects.toThrow(/invalid.*ids/i);
    });

    it("should delete single benefactor", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([{ id: "benefactor-1" }]);
      mockPrisma.benefactor.updateMany.mockResolvedValue({ count: 1 });

      const result = await benefactorService.deleteBenefactors(["benefactor-1"]);

      expect(result.count).toBe(1);
    });

    it("should prevent deletion when benefactor has unpaid invoices", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([{ id: "benefactor-1" }]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(2); // 2 unpaid invoices

      await expect(
        benefactorService.deleteBenefactors(["benefactor-1"])
      ).rejects.toThrow(/unpaid invoices/i);
    });

    it("should prevent deletion when benefactor has active linked students", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([{ id: "benefactor-1" }]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);
      mockPrisma.student.count.mockResolvedValue(3); // 3 active students

      await expect(
        benefactorService.deleteBenefactors(["benefactor-1"])
      ).rejects.toThrow(/active students/i);
    });

    it("should prevent deletion when benefactor has outstanding balance", async () => {
      // First findMany for existence check returns valid IDs
      // Second findMany for balance check returns balance data
      mockPrisma.benefactor.findMany
        .mockResolvedValueOnce([{ id: "benefactor-1" }]) // existence check
        .mockResolvedValueOnce([{ to_pay: 150, balance: 50 }]); // balance check
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);
      mockPrisma.student.count.mockResolvedValue(0);

      await expect(
        benefactorService.deleteBenefactors(["benefactor-1"])
      ).rejects.toThrow(/outstanding balance/i);
    });

    it("should allow deletion when no blocking conditions exist", async () => {
      mockPrisma.benefactor.findMany
        .mockResolvedValueOnce([{ id: "benefactor-1" }]) // existence check
        .mockResolvedValueOnce([]); // balance check - no benefactors with balance
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);
      mockPrisma.student.count.mockResolvedValue(0);
      mockPrisma.benefactor.updateMany.mockResolvedValue({ count: 1 });

      const result = await benefactorService.deleteBenefactors(["benefactor-1"]);

      expect(result.count).toBe(1);
      expect(mockPrisma.trainingInvoice.count).toHaveBeenCalled();
      expect(mockPrisma.student.count).toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // checkBenefactorExist Tests
  // ===========================================================================
  describe("checkBenefactorExist", () => {
    it("should return true when benefactor exists by ID", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(mockBenefactor);

      const result = await benefactorService.checkBenefactorExist({ id: "benefactor-1" });

      expect(result).toBe(true);
      // Should only include id condition (no undefined email)
      expect(mockPrisma.benefactor.findFirst).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
          OR: [{ id: "benefactor-1" }],
        },
      });
    });

    it("should return true when benefactor exists by email", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(mockBenefactor);

      const result = await benefactorService.checkBenefactorExist({ email: "max@example.com" });

      expect(result).toBe(true);
      // Should only include email condition (no undefined id)
      expect(mockPrisma.benefactor.findFirst).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
          OR: [{ email: "max@example.com" }],
        },
      });
    });

    it("should return false when benefactor does not exist", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);

      const result = await benefactorService.checkBenefactorExist({ id: "non-existent" });

      expect(result).toBe(false);
    });

    it("should search by both ID and email when provided", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(mockBenefactor);

      await benefactorService.checkBenefactorExist({
        id: "benefactor-1",
        email: "max@example.com",
      });

      expect(mockPrisma.benefactor.findFirst).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
          OR: [{ id: "benefactor-1" }, { email: "max@example.com" }],
        },
      });
    });

    it("should return false with empty search criteria without calling DB", async () => {
      const result = await benefactorService.checkBenefactorExist({});

      expect(result).toBe(false);
      // Should NOT call findFirst when no conditions are provided
      expect(mockPrisma.benefactor.findFirst).not.toHaveBeenCalled();
    });

    it("should return false when both id and email are explicitly undefined", async () => {
      const result = await benefactorService.checkBenefactorExist({
        id: undefined,
        email: undefined,
      });

      expect(result).toBe(false);
      // Should NOT call findFirst — no valid conditions to build
      expect(mockPrisma.benefactor.findFirst).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // Integration Scenarios
  // ===========================================================================
  describe("Integration Scenarios", () => {
    it("should create and then update benefactor with students", async () => {
      // Create
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);
      mockPrisma.benefactor.create.mockResolvedValue({
        ...mockBenefactor,
        students: [],
      });

      const createData = {
        name: "Test Benefactor",
        address: "Test Address",
        additional_address: null,
        city: "Test City",
        postcode: "12345",
        telephone: "+49123456789",
        telephone_office: "+49987654321",
        email: "test@example.com",
        info: "Test info",
        branch_ids: ["branch-1"],
        payment_method_ids: ["payment-1"],
      };

      const created = await benefactorService.createBenefactor(createData);
      expect(created.id).toBeDefined();

      // Reset findFirst mock before update phase
      mockPrisma.benefactor.findFirst.mockReset();
      // Update with students
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(created) // existence check
        .mockResolvedValueOnce(null); // email uniqueness check - no conflict
      mockPrisma.student.findMany.mockResolvedValue([{ id: "student-1" }]);
      mockPrisma.benefactor.update.mockResolvedValue({
        ...created,
        students: [{ id: "student-1" }],
      });

      const updated = await benefactorService.updateBenefactor(created.id, {
        ...createData,
        students: ["student-1"],
      });

      expect(updated.students).toHaveLength(1);
    });

    it("should handle creating benefactor with null additional_address", async () => {
      mockPrisma.benefactor.findFirst.mockResolvedValue(null);
      mockPrisma.benefactor.create.mockResolvedValue({
        ...mockBenefactor,
        additional_address: null,
      });

      const result = await benefactorService.createBenefactor({
        name: "Test",
        address: "Address",
        additional_address: null,
        city: "City",
        postcode: "12345",
        telephone: "+49123456789",
        telephone_office: "+49987654321",
        email: "unique@example.com",
        info: "Info",
        branch_ids: ["branch-1"],
        payment_method_ids: ["payment-1"],
      });

      expect(result.additional_address).toBeNull();
    });

    it("should regenerate ID when first generated ID already exists", async () => {
      // First ID check returns existing, second returns null
      mockPrisma.benefactor.findFirst
        .mockResolvedValueOnce(null) // Email check
        .mockResolvedValueOnce(mockBenefactor) // First ID check - exists
        .mockResolvedValueOnce(null); // Second ID check - doesn't exist

      mockPrisma.benefactor.create.mockResolvedValue(mockBenefactor);

      await benefactorService.createBenefactor({
        name: "Test",
        address: "Address",
        additional_address: null,
        city: "City",
        postcode: "12345",
        telephone: "+49123456789",
        telephone_office: "+49987654321",
        email: "unique@example.com",
        info: "Info",
        branch_ids: ["branch-1"],
        payment_method_ids: ["payment-1"],
      });

      // Should have called findFirst at least 3 times
      expect(mockPrisma.benefactor.findFirst.mock.calls.length).toBeGreaterThanOrEqual(3);
    });
  });
});
