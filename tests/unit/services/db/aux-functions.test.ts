import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock nanoid
const mockNanoid = jest.fn();

jest.unstable_mockModule("nanoid", () => ({
  customAlphabet: jest.fn().mockReturnValue(mockNanoid),
}));

// Import after mocking
let generateUniqueNumericalID: typeof import("../../../../src/services/db/auxFunctions").generateUniqueNumericalID;
let generateUniqueAlphabeticalID: typeof import("../../../../src/services/db/auxFunctions").generateUniqueAlphabeticalID;
let generateUniqueAlphanumericID: typeof import("../../../../src/services/db/auxFunctions").generateUniqueAlphanumericID;
let getFormattedDate: typeof import("../../../../src/services/db/auxFunctions").getFormattedDate;

beforeAll(async () => {
  const module = await import("../../../../src/services/db/auxFunctions.js");
  generateUniqueNumericalID = module.generateUniqueNumericalID;
  generateUniqueAlphabeticalID = module.generateUniqueAlphabeticalID;
  generateUniqueAlphanumericID = module.generateUniqueAlphanumericID;
  getFormattedDate = module.getFormattedDate;
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("auxFunctions", () => {
  // ==========================================================================
  // generateUniqueNumericalID tests
  // ==========================================================================
  describe("generateUniqueNumericalID", () => {
    it("should generate numerical ID of specified length", () => {
      mockNanoid.mockReturnValue("1234567890");

      const result = generateUniqueNumericalID(10);

      expect(result).toBe("1234567890");
    });

    it("should generate different length IDs", () => {
      mockNanoid.mockReturnValueOnce("123456");

      const result = generateUniqueNumericalID(6);

      expect(result).toBe("123456");
      expect(result).toHaveLength(6);
    });

    it("should use customAlphabet with only digits", async () => {
      const { customAlphabet } = await import("nanoid");

      generateUniqueNumericalID(8);

      expect(customAlphabet).toHaveBeenCalledWith("1234567890", 8);
    });
  });

  // ==========================================================================
  // generateUniqueAlphabeticalID tests
  // ==========================================================================
  describe("generateUniqueAlphabeticalID", () => {
    it("should generate alphabetical ID of specified length", () => {
      mockNanoid.mockReturnValue("abcDEFghij");

      const result = generateUniqueAlphabeticalID(10);

      expect(result).toBe("abcDEFghij");
    });

    it("should generate different length IDs", () => {
      mockNanoid.mockReturnValueOnce("AbCdEf");

      const result = generateUniqueAlphabeticalID(6);

      expect(result).toBe("AbCdEf");
      expect(result).toHaveLength(6);
    });

    it("should use customAlphabet with only letters", async () => {
      const { customAlphabet } = await import("nanoid");

      generateUniqueAlphabeticalID(12);

      expect(customAlphabet).toHaveBeenCalledWith(
        "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
        12
      );
    });
  });

  // ==========================================================================
  // generateUniqueAlphanumericID tests
  // ==========================================================================
  describe("generateUniqueAlphanumericID", () => {
    it("should generate alphanumeric ID of specified length", () => {
      mockNanoid.mockReturnValue("Abc123XyZ");

      const result = generateUniqueAlphanumericID(9);

      expect(result).toBe("Abc123XyZ");
    });

    it("should generate different length IDs", () => {
      mockNanoid.mockReturnValueOnce("aB1cD2");

      const result = generateUniqueAlphanumericID(6);

      expect(result).toBe("aB1cD2");
      expect(result).toHaveLength(6);
    });
  });

  // ==========================================================================
  // getFormattedDate tests
  // ==========================================================================
  describe("getFormattedDate", () => {
    it("should format Date object to yyyy-MM-dd", () => {
      const date = new Date(2024, 0, 15); // January 15, 2024

      const result = getFormattedDate(date);

      expect(result).toBe("2024-01-15");
    });

    it("should format ISO date string to yyyy-MM-dd", () => {
      const result = getFormattedDate("2024-03-20T10:30:00.000Z");

      expect(result).toBe("2024-03-20");
    });

    it("should format simple date string to yyyy-MM-dd", () => {
      const result = getFormattedDate("2024-06-15");

      expect(result).toBe("2024-06-15");
    });

    it("should handle end of year date", () => {
      const date = new Date(2024, 11, 31); // December 31, 2024

      const result = getFormattedDate(date);

      expect(result).toBe("2024-12-31");
    });

    it("should handle beginning of year date", () => {
      const date = new Date(2024, 0, 1); // January 1, 2024

      const result = getFormattedDate(date);

      expect(result).toBe("2024-01-01");
    });

    it("should handle leap year date", () => {
      const date = new Date(2024, 1, 29); // February 29, 2024

      const result = getFormattedDate(date);

      expect(result).toBe("2024-02-29");
    });

    it("should handle dates with timezone offset strings", () => {
      const result = getFormattedDate("2024-05-10T00:00:00+02:00");

      // Should extract just the date part
      expect(result).toMatch(/2024-05-\d{2}/);
    });

    it("should handle different date formats consistently", () => {
      // Date object
      const fromDateObj = getFormattedDate(new Date(2024, 5, 15));
      expect(fromDateObj).toBe("2024-06-15");

      // ISO string
      const fromIsoString = getFormattedDate("2024-06-15T12:00:00.000Z");
      expect(fromIsoString).toBe("2024-06-15");
    });
  });
});
