import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// ============================================================================
// Appointment Pricing Service Tests
// Tests for verifying appointment prices against price lists
// ============================================================================

// Mock Prisma client
const mockFinancialDiscrepancy = {
  findFirst: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
};
const mockTrainingAppointment = {
  findMany: jest.fn(),
  findUnique: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    financialDiscrepancy: mockFinancialDiscrepancy,
    trainingAppointment: mockTrainingAppointment,
  },
}));

describe("Appointment Pricing Service", () => {
  let pricingService: typeof import("../../../../src/services/db/fahrschule/reconciliation/appointmentPricingService.js");

  const mockAppointmentBase = {
    id: "apt-1",
    price: new Decimal(50),
    units: 1,
    product_id: "prod-1",
    class_id: "class-1",
    start: new Date("2025-01-15T10:00:00"),
    end: new Date("2025-01-15T10:45:00"),
    class: { id: "class-1", name: "Class B" },
    student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
    instructor: { id: "instructor-1", first_name: "Hans", last_name: "Fahrer" },
    product: {
      id: "prod-1",
      name: "Normal Lesson",
      price_list_items: [
        { main_class_price: 50, class_id: "class-1" },
      ],
    },
  };

  beforeAll(async () => {
    pricingService = await import(
      "../../../../src/services/db/fahrschule/reconciliation/appointmentPricingService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ==========================================================================
  // verifyAppointmentPricing Tests
  // ==========================================================================

  describe("verifyAppointmentPricing", () => {
    it("should return no discrepancy when price matches", async () => {
      const result = await pricingService.verifyAppointmentPricing(mockAppointmentBase);

      expect(result.hasDiscrepancy).toBe(false);
      expect(mockFinancialDiscrepancy.create).not.toHaveBeenCalled();
    });

    it("should return no discrepancy when price is null", async () => {
      const appointment = { ...mockAppointmentBase, price: null };

      const result = await pricingService.verifyAppointmentPricing(appointment);

      expect(result.hasDiscrepancy).toBe(false);
    });

    it("should return no discrepancy when product is null", async () => {
      const appointment = { ...mockAppointmentBase, product: null };

      const result = await pricingService.verifyAppointmentPricing(appointment);

      expect(result.hasDiscrepancy).toBe(false);
    });

    it("should return no discrepancy when no price list item for class", async () => {
      const appointment = {
        ...mockAppointmentBase,
        product: {
          id: "prod-1",
          name: "Normal Lesson",
          price_list_items: [
            { main_class_price: 50, class_id: "other-class" }, // Different class
          ],
        },
      };

      const result = await pricingService.verifyAppointmentPricing(appointment);

      expect(result.hasDiscrepancy).toBe(false);
    });

    it("should detect discrepancy when price does not match", async () => {
      const appointment = {
        ...mockAppointmentBase,
        price: new Decimal(60), // Different from price list (50)
      };
      mockFinancialDiscrepancy.findFirst.mockResolvedValueOnce(null);
      mockFinancialDiscrepancy.create.mockResolvedValueOnce({ id: "disc-1" });

      const result = await pricingService.verifyAppointmentPricing(appointment);

      expect(result.hasDiscrepancy).toBe(true);
      expect(result.discrepancyId).toBe("disc-1");
      expect(mockFinancialDiscrepancy.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity_type: "APPOINTMENT",
          entity_id: "apt-1",
          discrepancy_type: "APPOINTMENT_PRICE_ERROR",
          status: "PENDING",
        }),
      });
    });

    it("should update existing pending discrepancy", async () => {
      const appointment = {
        ...mockAppointmentBase,
        price: new Decimal(60),
      };
      mockFinancialDiscrepancy.findFirst.mockResolvedValueOnce({
        id: "existing-disc",
      });
      mockFinancialDiscrepancy.update.mockResolvedValueOnce({ id: "existing-disc" });

      const result = await pricingService.verifyAppointmentPricing(appointment);

      expect(result.hasDiscrepancy).toBe(true);
      expect(result.discrepancyId).toBe("existing-disc");
      expect(mockFinancialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "existing-disc" },
        data: expect.objectContaining({
          stored_value: expect.any(Decimal),
          calculated_value: expect.any(Decimal),
        }),
      });
    });

    it("should allow small tolerance (0.009)", async () => {
      const appointment = {
        ...mockAppointmentBase,
        price: new Decimal(50.009), // Within tolerance
      };

      const result = await pricingService.verifyAppointmentPricing(appointment);

      expect(result.hasDiscrepancy).toBe(false);
    });

    it("should detect discrepancy just above tolerance", async () => {
      const appointment = {
        ...mockAppointmentBase,
        price: new Decimal(50.01), // Just above tolerance
      };
      mockFinancialDiscrepancy.findFirst.mockResolvedValueOnce(null);
      mockFinancialDiscrepancy.create.mockResolvedValueOnce({ id: "disc-1" });

      const result = await pricingService.verifyAppointmentPricing(appointment);

      expect(result.hasDiscrepancy).toBe(true);
    });

    it("should include reconciliation run ID when provided", async () => {
      const appointment = {
        ...mockAppointmentBase,
        price: new Decimal(70),
      };
      mockFinancialDiscrepancy.findFirst.mockResolvedValueOnce(null);
      mockFinancialDiscrepancy.create.mockResolvedValueOnce({ id: "disc-1" });

      await pricingService.verifyAppointmentPricing(appointment, "run-123");

      expect(mockFinancialDiscrepancy.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          reconciliation_run_id: "run-123",
        }),
      });
    });
  });

  // ==========================================================================
  // verifyAllAppointmentPricing Tests
  // ==========================================================================

  describe("verifyAllAppointmentPricing", () => {
    it("should verify all charged appointments", async () => {
      mockTrainingAppointment.findMany.mockResolvedValueOnce([
        mockAppointmentBase, // Matches - no discrepancy
        { ...mockAppointmentBase, id: "apt-2", price: new Decimal(50) }, // Matches
      ]);

      const result = await pricingService.verifyAllAppointmentPricing();

      expect(result.total).toBe(2);
      expect(result.verified).toBe(2);
      expect(result.discrepanciesFound).toBe(0);
    });

    it("should count discrepancies found", async () => {
      mockTrainingAppointment.findMany.mockResolvedValueOnce([
        mockAppointmentBase, // Matches
        { ...mockAppointmentBase, id: "apt-2", price: new Decimal(100) }, // Mismatch
      ]);
      mockFinancialDiscrepancy.findFirst.mockResolvedValueOnce(null);
      mockFinancialDiscrepancy.create.mockResolvedValueOnce({ id: "disc-1" });

      const result = await pricingService.verifyAllAppointmentPricing();

      expect(result.total).toBe(2);
      expect(result.verified).toBe(1);
      expect(result.discrepanciesFound).toBe(1);
    });

    it("should pass run ID to verification", async () => {
      mockTrainingAppointment.findMany.mockResolvedValueOnce([
        { ...mockAppointmentBase, price: new Decimal(100) },
      ]);
      mockFinancialDiscrepancy.findFirst.mockResolvedValueOnce(null);
      mockFinancialDiscrepancy.create.mockResolvedValueOnce({ id: "disc-1" });

      await pricingService.verifyAllAppointmentPricing("run-456");

      expect(mockFinancialDiscrepancy.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          reconciliation_run_id: "run-456",
        }),
      });
    });
  });

  // ==========================================================================
  // verifyAppointmentPricingById Tests
  // ==========================================================================

  describe("verifyAppointmentPricingById", () => {
    it("should verify single appointment by ID", async () => {
      mockTrainingAppointment.findUnique.mockResolvedValueOnce(mockAppointmentBase);

      const result = await pricingService.verifyAppointmentPricingById("apt-1");

      expect(result.hasDiscrepancy).toBe(false);
      expect(mockTrainingAppointment.findUnique).toHaveBeenCalledWith({
        where: { id: "apt-1" },
        select: expect.any(Object),
      });
    });

    it("should return no discrepancy when appointment not found", async () => {
      mockTrainingAppointment.findUnique.mockResolvedValueOnce(null);

      const result = await pricingService.verifyAppointmentPricingById("nonexistent");

      expect(result.hasDiscrepancy).toBe(false);
    });

    it("should detect discrepancy for mismatched appointment", async () => {
      mockTrainingAppointment.findUnique.mockResolvedValueOnce({
        ...mockAppointmentBase,
        price: new Decimal(80),
      });
      mockFinancialDiscrepancy.findFirst.mockResolvedValueOnce(null);
      mockFinancialDiscrepancy.create.mockResolvedValueOnce({ id: "disc-1" });

      const result = await pricingService.verifyAppointmentPricingById("apt-1", "run-789");

      expect(result.hasDiscrepancy).toBe(true);
      expect(result.discrepancyId).toBe("disc-1");
    });
  });
});
