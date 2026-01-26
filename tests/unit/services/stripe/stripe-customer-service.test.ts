import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============================================================================
// Stripe Customer Service Tests
// Tests for customer creation and management
// ============================================================================

// Mock Prisma client
const mockStripeCustomer = {
  findUnique: jest.fn(),
  findFirst: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};
const mockStudent = {
  findUnique: jest.fn(),
};
const mockBenefactor = {
  findUnique: jest.fn(),
};
const mockCompanySettings = {
  findFirst: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    stripeCustomer: mockStripeCustomer,
    student: mockStudent,
    benefactor: mockBenefactor,
    companySettings: mockCompanySettings,
  },
}));

// Mock Stripe client service
const mockValidateStripeEnabled = jest.fn();
const mockGetStripeClient = jest.fn();

jest.unstable_mockModule("../../../../src/services/stripe/stripe-client.js", () => ({
  __esModule: true,
  validateStripeEnabled: mockValidateStripeEnabled,
  getStripeClient: mockGetStripeClient,
}));

// Mock AppError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  AppError: class AppError extends Error {
    constructor(
      message: string,
      public statusCode: number
    ) {
      super(message);
      this.name = "AppError";
    }
  },
}));

describe("Stripe Customer Service", () => {
  let customerService: typeof import("../../../../src/services/stripe/stripe-customer-service.js");
  let mockStripe: {
    customers: {
      create: jest.Mock<any>;
      update: jest.Mock<any>;
      retrieve: jest.Mock<any>;
      del: jest.Mock<any>;
    };
  };

  const mockStudentData = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    telephone: "+49123456789",
  };

  const mockBenefactorData = {
    id: "benefactor-1",
    name: "Mustermann GmbH",
    email: "company@example.com",
    telephone: "+49987654321",
    contact_person: "Hans Müller",
  };

  const mockExistingCustomer = {
    id: "cust-internal-1",
    stripe_customer_id: "cus_12345",
    student_id: "student-1",
    benefactor_id: null,
    email: "max@example.com",
    name: "Max Mustermann",
    default_payment_method_id: null,
  };

  beforeAll(async () => {
    customerService = await import("../../../../src/services/stripe/stripe-customer-service.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock Stripe client
    mockStripe = {
      customers: {
        create: jest.fn(),
        update: jest.fn(),
        retrieve: jest.fn(),
        del: jest.fn(),
      },
    };
    mockGetStripeClient.mockResolvedValue(mockStripe);
    mockValidateStripeEnabled.mockResolvedValue(undefined);

    // Setup default company settings for Stripe config
    mockCompanySettings.findFirst.mockResolvedValue({
      stripe_enabled: true,
      stripe_test_mode: true,
      stripe_publishable_key: "pk_test_123",
    });
  });

  // ==========================================================================
  // getOrCreateCustomerForStudent Tests
  // ==========================================================================

  describe("getOrCreateCustomerForStudent", () => {
    it("should return existing customer if already exists", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingCustomer);

      const result = await customerService.getOrCreateCustomerForStudent("student-1");

      expect(result).toEqual(mockExistingCustomer);
      expect(mockStripeCustomer.findUnique).toHaveBeenCalledWith({
        where: { student_id: "student-1" },
      });
      expect(mockStudent.findUnique).not.toHaveBeenCalled();
      expect(mockStripe.customers.create).not.toHaveBeenCalled();
    });

    it("should create new customer when none exists", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);
      mockStudent.findUnique.mockResolvedValueOnce(mockStudentData);
      mockStripe.customers.create.mockResolvedValueOnce({ id: "cus_new123" });
      mockStripeCustomer.create.mockResolvedValueOnce({
        id: "cust-new-1",
        stripe_customer_id: "cus_new123",
        student_id: "student-1",
        email: "max@example.com",
        name: "Max Mustermann",
      });

      const result = await customerService.getOrCreateCustomerForStudent("student-1");

      expect(mockStripe.customers.create).toHaveBeenCalledWith({
        email: "max@example.com",
        name: "Max Mustermann",
        phone: "+49123456789",
        metadata: {
          entity_type: "student",
          entity_id: "student-1",
          source: "babm",
        },
      });
      expect(result.stripe_customer_id).toBe("cus_new123");
    });

    it("should throw error when student not found", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);
      mockStudent.findUnique.mockResolvedValueOnce(null);

      await expect(customerService.getOrCreateCustomerForStudent("nonexistent")).rejects.toThrow(
        "Student not found"
      );
    });

    it("should validate Stripe is enabled before creating customer", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);
      mockStudent.findUnique.mockResolvedValueOnce(mockStudentData);
      mockStripe.customers.create.mockResolvedValueOnce({ id: "cus_new123" });
      mockStripeCustomer.create.mockResolvedValueOnce({ id: "cust-1" });

      await customerService.getOrCreateCustomerForStudent("student-1");

      expect(mockValidateStripeEnabled).toHaveBeenCalled();
    });

    it("should handle student with no telephone", async () => {
      const studentNoPhone = { ...mockStudentData, telephone: null };
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);
      mockStudent.findUnique.mockResolvedValueOnce(studentNoPhone);
      mockStripe.customers.create.mockResolvedValueOnce({ id: "cus_new123" });
      mockStripeCustomer.create.mockResolvedValueOnce({ id: "cust-1" });

      await customerService.getOrCreateCustomerForStudent("student-1");

      expect(mockStripe.customers.create).toHaveBeenCalledWith(
        expect.objectContaining({
          phone: undefined,
        })
      );
    });
  });

  // ==========================================================================
  // getOrCreateCustomerForBenefactor Tests
  // ==========================================================================

  describe("getOrCreateCustomerForBenefactor", () => {
    const mockExistingBenefactorCustomer = {
      id: "cust-internal-2",
      stripe_customer_id: "cus_benefactor123",
      student_id: null,
      benefactor_id: "benefactor-1",
      email: "company@example.com",
      name: "Hans Müller",
    };

    it("should return existing customer if already exists", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingBenefactorCustomer);

      const result = await customerService.getOrCreateCustomerForBenefactor("benefactor-1");

      expect(result).toEqual(mockExistingBenefactorCustomer);
      expect(mockBenefactor.findUnique).not.toHaveBeenCalled();
    });

    it("should create new customer when none exists", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);
      mockBenefactor.findUnique.mockResolvedValueOnce(mockBenefactorData);
      mockStripe.customers.create.mockResolvedValueOnce({ id: "cus_ben_new" });
      mockStripeCustomer.create.mockResolvedValueOnce({
        id: "cust-ben-1",
        stripe_customer_id: "cus_ben_new",
        benefactor_id: "benefactor-1",
      });

      const result = await customerService.getOrCreateCustomerForBenefactor("benefactor-1");

      expect(mockStripe.customers.create).toHaveBeenCalledWith({
        email: "company@example.com",
        name: "Hans Müller", // Uses contact_person when available
        phone: "+49987654321",
        metadata: {
          entity_type: "benefactor",
          entity_id: "benefactor-1",
          company_name: "Mustermann GmbH",
          source: "babm",
        },
      });
      expect(result.stripe_customer_id).toBe("cus_ben_new");
    });

    it("should use company name when no contact person", async () => {
      const benefactorNoContact = { ...mockBenefactorData, contact_person: null };
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);
      mockBenefactor.findUnique.mockResolvedValueOnce(benefactorNoContact);
      mockStripe.customers.create.mockResolvedValueOnce({ id: "cus_ben_new" });
      mockStripeCustomer.create.mockResolvedValueOnce({ id: "cust-1" });

      await customerService.getOrCreateCustomerForBenefactor("benefactor-1");

      expect(mockStripe.customers.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Mustermann GmbH",
        })
      );
    });

    it("should throw error when benefactor not found", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);
      mockBenefactor.findUnique.mockResolvedValueOnce(null);

      await expect(
        customerService.getOrCreateCustomerForBenefactor("nonexistent")
      ).rejects.toThrow("Benefactor not found");
    });
  });

  // ==========================================================================
  // getCustomerById Tests
  // ==========================================================================

  describe("getCustomerById", () => {
    it("should return customer when found", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingCustomer);

      const result = await customerService.getCustomerById("cust-internal-1");

      expect(result).toEqual(mockExistingCustomer);
      expect(mockStripeCustomer.findUnique).toHaveBeenCalledWith({
        where: { id: "cust-internal-1" },
      });
    });

    it("should return null when customer not found", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);

      const result = await customerService.getCustomerById("nonexistent");

      expect(result).toBeNull();
    });
  });

  // ==========================================================================
  // getCustomerByStripeId Tests
  // ==========================================================================

  describe("getCustomerByStripeId", () => {
    it("should return customer when found", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingCustomer);

      const result = await customerService.getCustomerByStripeId("cus_12345");

      expect(result).toEqual(mockExistingCustomer);
      expect(mockStripeCustomer.findUnique).toHaveBeenCalledWith({
        where: { stripe_customer_id: "cus_12345" },
      });
    });
  });

  // ==========================================================================
  // getCustomerForStudent Tests
  // ==========================================================================

  describe("getCustomerForStudent", () => {
    it("should return customer when found", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingCustomer);

      const result = await customerService.getCustomerForStudent("student-1");

      expect(result).toEqual(mockExistingCustomer);
      expect(mockStripeCustomer.findUnique).toHaveBeenCalledWith({
        where: { student_id: "student-1" },
      });
    });
  });

  // ==========================================================================
  // getCustomerForBenefactor Tests
  // ==========================================================================

  describe("getCustomerForBenefactor", () => {
    it("should return customer when found", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce({
        ...mockExistingCustomer,
        benefactor_id: "benefactor-1",
        student_id: null,
      });

      const result = await customerService.getCustomerForBenefactor("benefactor-1");

      expect(mockStripeCustomer.findUnique).toHaveBeenCalledWith({
        where: { benefactor_id: "benefactor-1" },
      });
    });
  });

  // ==========================================================================
  // updateDefaultPaymentMethod Tests
  // ==========================================================================

  describe("updateDefaultPaymentMethod", () => {
    it("should update default payment method", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingCustomer);
      mockStripe.customers.update.mockResolvedValueOnce({});
      mockStripeCustomer.update.mockResolvedValueOnce({
        ...mockExistingCustomer,
        default_payment_method_id: "pm_123",
      });

      const result = await customerService.updateDefaultPaymentMethod("cust-internal-1", "pm_123");

      expect(mockStripe.customers.update).toHaveBeenCalledWith("cus_12345", {
        invoice_settings: {
          default_payment_method: "pm_123",
        },
      });
      expect(result.default_payment_method_id).toBe("pm_123");
    });

    it("should throw error when customer not found", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);

      await expect(
        customerService.updateDefaultPaymentMethod("nonexistent", "pm_123")
      ).rejects.toThrow("Customer not found");
    });
  });

  // ==========================================================================
  // syncCustomerToStripe Tests
  // ==========================================================================

  describe("syncCustomerToStripe", () => {
    it("should sync student customer to Stripe", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce({
        ...mockExistingCustomer,
        student: mockStudentData,
        benefactor: null,
      });
      mockStripe.customers.update.mockResolvedValueOnce({});
      mockStripeCustomer.update.mockResolvedValueOnce(mockExistingCustomer);

      await customerService.syncCustomerToStripe("cust-internal-1");

      expect(mockStripe.customers.update).toHaveBeenCalledWith("cus_12345", {
        email: "max@example.com",
        name: "Max Mustermann",
        phone: "+49123456789",
      });
    });

    it("should sync benefactor customer to Stripe", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce({
        id: "cust-ben-1",
        stripe_customer_id: "cus_ben123",
        student: null,
        benefactor: mockBenefactorData,
      });
      mockStripe.customers.update.mockResolvedValueOnce({});
      mockStripeCustomer.update.mockResolvedValueOnce({ id: "cust-ben-1" });

      await customerService.syncCustomerToStripe("cust-ben-1");

      expect(mockStripe.customers.update).toHaveBeenCalledWith("cus_ben123", {
        email: "company@example.com",
        name: "Hans Müller",
        phone: "+49987654321",
      });
    });

    it("should throw error when customer has no linked entity", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce({
        ...mockExistingCustomer,
        student: null,
        benefactor: null,
      });

      await expect(customerService.syncCustomerToStripe("cust-internal-1")).rejects.toThrow(
        "Customer has no linked entity"
      );
    });
  });

  // ==========================================================================
  // getStripeCustomerDetails Tests
  // ==========================================================================

  describe("getStripeCustomerDetails", () => {
    it("should retrieve customer details from Stripe", async () => {
      const stripeCustomerData = {
        id: "cus_12345",
        email: "max@example.com",
        name: "Max Mustermann",
        deleted: false,
      };
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingCustomer);
      mockStripe.customers.retrieve.mockResolvedValueOnce(stripeCustomerData);

      const result = await customerService.getStripeCustomerDetails("cust-internal-1");

      expect(result).toEqual(stripeCustomerData);
      expect(mockStripe.customers.retrieve).toHaveBeenCalledWith("cus_12345");
    });

    it("should throw error when customer not found in database", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);

      await expect(customerService.getStripeCustomerDetails("nonexistent")).rejects.toThrow(
        "Customer not found"
      );
    });

    it("should throw error when customer deleted in Stripe", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingCustomer);
      mockStripe.customers.retrieve.mockResolvedValueOnce({ deleted: true });

      await expect(customerService.getStripeCustomerDetails("cust-internal-1")).rejects.toThrow(
        "Customer has been deleted in Stripe"
      );
    });
  });

  // ==========================================================================
  // deleteCustomer Tests
  // ==========================================================================

  describe("deleteCustomer", () => {
    it("should delete customer from Stripe and database", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingCustomer);
      mockStripe.customers.del.mockResolvedValueOnce({ deleted: true });
      mockStripeCustomer.delete.mockResolvedValueOnce(mockExistingCustomer);

      await customerService.deleteCustomer("cust-internal-1");

      expect(mockStripe.customers.del).toHaveBeenCalledWith("cus_12345");
      expect(mockStripeCustomer.delete).toHaveBeenCalledWith({
        where: { id: "cust-internal-1" },
      });
    });

    it("should throw error when customer not found", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(null);

      await expect(customerService.deleteCustomer("nonexistent")).rejects.toThrow(
        "Customer not found"
      );
    });

    it("should continue with database delete even if Stripe customer already deleted", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingCustomer);
      mockStripe.customers.del.mockRejectedValueOnce({ code: "resource_missing" });
      mockStripeCustomer.delete.mockResolvedValueOnce(mockExistingCustomer);

      await customerService.deleteCustomer("cust-internal-1");

      expect(mockStripeCustomer.delete).toHaveBeenCalled();
    });

    it("should rethrow non-resource_missing Stripe errors", async () => {
      mockStripeCustomer.findUnique.mockResolvedValueOnce(mockExistingCustomer);
      mockStripe.customers.del.mockRejectedValueOnce({ code: "some_other_error", message: "Error" });

      await expect(customerService.deleteCustomer("cust-internal-1")).rejects.toEqual({
        code: "some_other_error",
        message: "Error",
      });
    });
  });
});
