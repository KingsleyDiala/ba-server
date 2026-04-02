/**
 * Tax Utility Tests
 * Tests for calculateTax and calculateLineTax functions
 * covering extractive (prices include tax) and additive (prices exclude tax) models.
 */

import { jest, describe, it, expect } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock prismaClient to avoid DB connection during import
jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {},
}));

// Import after mocking (ESM requirement)
const { calculateTax, calculateLineTax, DEFAULT_TAX_RATE } = await import(
  "../../../src/utils/tax-utils.js"
);

// Helper to convert Decimal fields to numbers for easier assertion
function toNumbers(result: {
  netAmount: Decimal;
  taxAmount: Decimal;
  grossAmount: Decimal;
  taxRate: Decimal;
  lineTotal?: Decimal;
}) {
  return {
    net: Number(result.netAmount),
    tax: Number(result.taxAmount),
    gross: Number(result.grossAmount),
    rate: Number(result.taxRate),
    ...(result.lineTotal !== undefined && { lineTotal: Number(result.lineTotal) }),
  };
}

describe("Tax Utility Tests", () => {
  // ============================================================
  // calculateTax - extractive (prices include tax)
  // ============================================================
  describe("calculateTax - extractive (prices include tax)", () => {
    it("should extract tax from 130 EUR gross with 19%", () => {
      const result = calculateTax(new Decimal(130), new Decimal("0.19"), true);
      const { net, tax, gross } = toNumbers(result);

      expect(net).toBe(109.24);
      expect(tax).toBe(20.76);
      expect(gross).toBe(130.0);
    });

    it("should extract tax from 65 EUR gross with 19%", () => {
      const result = calculateTax(new Decimal(65), new Decimal("0.19"), true);
      const { net, tax, gross } = toNumbers(result);

      expect(net).toBe(54.62);
      expect(tax).toBe(10.38);
      expect(gross).toBe(65.0);
    });

    it("should maintain net + tax = gross for 449.82 EUR", () => {
      const result = calculateTax(new Decimal("449.82"), new Decimal("0.19"), true);
      const { net, tax, gross } = toNumbers(result);

      expect(net + tax).toBeCloseTo(449.82, 2);
      expect(gross).toBe(449.82);
    });

    it("should return all zeros for 0 EUR gross", () => {
      const result = calculateTax(new Decimal(0), new Decimal("0.19"), true);
      const { net, tax, gross } = toNumbers(result);

      expect(net).toBe(0);
      expect(tax).toBe(0);
      expect(gross).toBe(0);
    });

    it("should correctly extract tax from small amount 1.19 EUR", () => {
      const result = calculateTax(new Decimal("1.19"), new Decimal("0.19"), true);
      const { net, tax, gross } = toNumbers(result);

      expect(net).toBe(1.0);
      expect(tax).toBe(0.19);
      expect(gross).toBe(1.19);
    });
  });

  // ============================================================
  // calculateTax - additive (prices exclude tax)
  // ============================================================
  describe("calculateTax - additive (prices exclude tax)", () => {
    it("should add tax to 130 EUR net with 19%", () => {
      const result = calculateTax(new Decimal(130), new Decimal("0.19"), false);
      const { net, tax, gross } = toNumbers(result);

      expect(net).toBe(130.0);
      expect(tax).toBe(24.7);
      expect(gross).toBe(154.7);
    });

    it("should add tax to 65 EUR net with 19%", () => {
      const result = calculateTax(new Decimal(65), new Decimal("0.19"), false);
      const { net, tax, gross } = toNumbers(result);

      expect(net).toBe(65.0);
      expect(tax).toBe(12.35);
      expect(gross).toBe(77.35);
    });

    it("should return all zeros for 0 EUR net", () => {
      const result = calculateTax(new Decimal(0), new Decimal("0.19"), false);
      const { net, tax, gross } = toNumbers(result);

      expect(net).toBe(0);
      expect(tax).toBe(0);
      expect(gross).toBe(0);
    });
  });

  // ============================================================
  // calculateLineTax - extractive
  // ============================================================
  describe("calculateLineTax - extractive", () => {
    it("should calculate for 65 EUR/unit x 2 units with pricesIncludeTax=true", () => {
      const result = calculateLineTax(new Decimal(65), 2, new Decimal("0.19"), true);
      const nums = toNumbers(result);

      expect(nums.lineTotal).toBe(130);
      expect(nums.net).toBe(109.24);
      expect(nums.tax).toBe(20.76);
      expect(nums.gross).toBe(130);
    });

    it("should calculate for 65 EUR/unit x 1 unit with pricesIncludeTax=true", () => {
      const result = calculateLineTax(new Decimal(65), 1, new Decimal("0.19"), true);
      const nums = toNumbers(result);

      expect(nums.lineTotal).toBe(65);
      expect(nums.net).toBe(54.62);
      expect(nums.tax).toBe(10.38);
      expect(nums.gross).toBe(65);
    });
  });

  // ============================================================
  // calculateLineTax - additive
  // ============================================================
  describe("calculateLineTax - additive", () => {
    it("should calculate for 65 EUR/unit x 2 units with pricesIncludeTax=false", () => {
      const result = calculateLineTax(new Decimal(65), 2, new Decimal("0.19"), false);
      const nums = toNumbers(result);

      expect(nums.lineTotal).toBe(130);
      expect(nums.net).toBe(130);
      expect(nums.tax).toBe(24.7);
      expect(nums.gross).toBe(154.7);
    });
  });

  // ============================================================
  // Rounding consistency
  // ============================================================
  describe("rounding consistency", () => {
    it("should ensure net + tax = gross with no rounding gaps for various amounts", () => {
      const amounts = [
        new Decimal("99.99"),
        new Decimal("0.01"),
        new Decimal("1000.00"),
        new Decimal("33.33"),
        new Decimal("777.77"),
        new Decimal("0.50"),
      ];

      for (const amount of amounts) {
        // Extractive (prices include tax)
        const extractive = calculateTax(amount, new Decimal("0.19"), true);
        expect(Number(extractive.netAmount.plus(extractive.taxAmount))).toBe(
          Number(extractive.grossAmount)
        );

        // Additive (prices exclude tax)
        const additive = calculateTax(amount, new Decimal("0.19"), false);
        expect(Number(additive.netAmount.plus(additive.taxAmount))).toBe(
          Number(additive.grossAmount)
        );
      }
    });

    it("should produce consistent results for 99.99 EUR", () => {
      const extractive = calculateTax(new Decimal("99.99"), new Decimal("0.19"), true);
      expect(
        Number(extractive.netAmount) + Number(extractive.taxAmount)
      ).toBeCloseTo(99.99, 2);

      const additive = calculateTax(new Decimal("99.99"), new Decimal("0.19"), false);
      expect(
        Number(additive.netAmount) + Number(additive.taxAmount)
      ).toBeCloseTo(Number(additive.grossAmount), 2);
    });

    it("should produce consistent results for 0.01 EUR", () => {
      const extractive = calculateTax(new Decimal("0.01"), new Decimal("0.19"), true);
      expect(
        Number(extractive.netAmount) + Number(extractive.taxAmount)
      ).toBeCloseTo(0.01, 2);
    });

    it("should produce consistent results for 1000.00 EUR", () => {
      const additive = calculateTax(new Decimal("1000.00"), new Decimal("0.19"), false);
      expect(Number(additive.netAmount)).toBe(1000);
      expect(Number(additive.taxAmount)).toBe(190);
      expect(Number(additive.grossAmount)).toBe(1190);
    });
  });

  // ============================================================
  // Custom tax rates
  // ============================================================
  describe("custom tax rates", () => {
    it("should handle 7% reduced VAT rate (German food, books, etc.)", () => {
      const result = calculateTax(new Decimal(107), new Decimal("0.07"), true);
      const { net, tax, gross } = toNumbers(result);

      expect(net).toBe(100);
      expect(tax).toBe(7);
      expect(gross).toBe(107);
    });

    it("should handle 7% additive VAT rate", () => {
      const result = calculateTax(new Decimal(100), new Decimal("0.07"), false);
      const { net, tax, gross } = toNumbers(result);

      expect(net).toBe(100);
      expect(tax).toBe(7);
      expect(gross).toBe(107);
    });

    it("should handle 0% tax rate - tax is 0, net equals gross", () => {
      const extractive = calculateTax(new Decimal(100), new Decimal("0"), true);
      expect(Number(extractive.taxAmount)).toBe(0);
      expect(Number(extractive.netAmount)).toBe(100);
      expect(Number(extractive.grossAmount)).toBe(100);

      const additive = calculateTax(new Decimal(100), new Decimal("0"), false);
      expect(Number(additive.taxAmount)).toBe(0);
      expect(Number(additive.netAmount)).toBe(100);
      expect(Number(additive.grossAmount)).toBe(100);
    });
  });

  // ============================================================
  // Default behavior
  // ============================================================
  describe("default behavior", () => {
    it("should use 0.19 as default tax rate when no taxRate is provided", () => {
      const result = calculateTax(new Decimal(119));
      const { net, tax, gross, rate } = toNumbers(result);

      // Default: pricesIncludeTax = true, taxRate = 0.19
      expect(rate).toBe(0.19);
      expect(net).toBe(100);
      expect(tax).toBe(19);
      expect(gross).toBe(119);
    });

    it("should default pricesIncludeTax to true (extractive model)", () => {
      // Without the third argument, should use extractive
      const result = calculateTax(new Decimal(130), new Decimal("0.19"));
      const { net, tax, gross } = toNumbers(result);

      // Extractive: 130 is gross
      expect(net).toBe(109.24);
      expect(tax).toBe(20.76);
      expect(gross).toBe(130);
    });

    it("should export DEFAULT_TAX_RATE as Decimal 0.19", () => {
      expect(DEFAULT_TAX_RATE).toBeInstanceOf(Decimal);
      expect(Number(DEFAULT_TAX_RATE)).toBe(0.19);
    });
  });
});
