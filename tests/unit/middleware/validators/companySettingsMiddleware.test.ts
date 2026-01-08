/**
 * Company Settings Validation Middleware Tests
 *
 * Tests the validation middleware for company settings updates:
 * - Basic company info validation
 * - Address validation
 * - Legal information validation
 * - Social media URL validation
 * - Branding (hex color) validation
 * - Banking information validation
 * - Opening hours validation
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock validation translation helper
jest.unstable_mockModule("@/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn(() => ({
    general: {
      requiredField: () => "This field is required",
      maxLength: (max: number) => `Maximum ${max} characters allowed`,
      positiveNumber: () => "Value must be positive",
      invalidFormat: () => "Invalid format",
      validationFailed: () => "Validation failed",
    },
    email: {
      invalid: () => "Invalid email address",
    },
    url: {
      invalid: () => "Invalid URL format",
    },
  })),
}));

// Import after mocks
let updateCompanySettingsValidatorMiddleware: any;

describe("Company Settings Validation Middleware", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: any;

  beforeAll(async () => {
    const module = await import(
      "../../../../src/middleware/validators/fahrschule/companySettingsMiddleware.js"
    );
    updateCompanySettingsValidatorMiddleware = module.updateCompanySettingsValidatorMiddleware;
  });

  beforeEach(() => {
    mockReq = {
      body: {},
      getLanguage: jest.fn(() => "en"),
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();
  });

  // ==========================================================================
  // Basic Company Info
  // ==========================================================================

  describe("Basic Company Info", () => {
    it("should call next() for empty body (all fields optional)", async () => {
      mockReq.body = {};

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it("should call next() for valid company_name", async () => {
      mockReq.body = { company_name: "Test Fahrschule GmbH" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for company_name exceeding 200 chars", async () => {
      mockReq.body = { company_name: "a".repeat(201) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should call next() for valid company_email", async () => {
      mockReq.body = { company_email: "info@fahrschule.de" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for invalid company_email format", async () => {
      mockReq.body = { company_email: "not-an-email" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept empty string for company_email", async () => {
      mockReq.body = { company_email: "" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept null for company_email", async () => {
      mockReq.body = { company_email: null };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid company_website with https", async () => {
      mockReq.body = { company_website: "https://fahrschule.de" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid company_website without protocol", async () => {
      mockReq.body = { company_website: "fahrschule.de" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept empty string for company_website", async () => {
      mockReq.body = { company_website: "" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should call next() for valid phone numbers", async () => {
      mockReq.body = {
        company_phone_1: "+49 30 123456789",
        company_phone_2: "+49 30 987654321",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for phone exceeding 30 chars", async () => {
      mockReq.body = { company_phone_1: "1".repeat(31) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Address Fields
  // ==========================================================================

  describe("Address Fields", () => {
    it("should call next() for valid address fields", async () => {
      mockReq.body = {
        address: "Musterstraße 123",
        city: "Berlin",
        postcode: "10115",
        country: "Deutschland",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for address exceeding 200 chars", async () => {
      mockReq.body = { address: "a".repeat(201) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for city exceeding 100 chars", async () => {
      mockReq.body = { city: "a".repeat(101) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for postcode exceeding 20 chars", async () => {
      mockReq.body = { postcode: "1".repeat(21) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Legal Information
  // ==========================================================================

  describe("Legal Information", () => {
    it("should call next() for valid legal info", async () => {
      mockReq.body = {
        tax_id: "DE123456789",
        vat_number: "DE987654321",
        registration_number: "HRB 12345",
        registration_court: "Amtsgericht Berlin",
        managing_directors: "Max Mustermann, Erika Musterfrau",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for tax_id exceeding 50 chars", async () => {
      mockReq.body = { tax_id: "a".repeat(51) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for managing_directors exceeding 500 chars", async () => {
      mockReq.body = { managing_directors: "a".repeat(501) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Social Media URLs
  // ==========================================================================

  describe("Social Media URLs", () => {
    it("should call next() for valid social media URLs", async () => {
      mockReq.body = {
        facebook_url: "https://facebook.com/fahrschule",
        instagram_url: "https://instagram.com/fahrschule",
        twitter_url: "https://twitter.com/fahrschule",
        linkedin_url: "https://linkedin.com/company/fahrschule",
        youtube_url: "https://youtube.com/c/fahrschule",
        tiktok_url: "https://tiktok.com/@fahrschule",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept social media URLs without protocol", async () => {
      mockReq.body = {
        facebook_url: "facebook.com/fahrschule",
        instagram_url: "instagram.com/fahrschule",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept empty strings for social media URLs", async () => {
      mockReq.body = {
        facebook_url: "",
        instagram_url: "",
        twitter_url: "",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept null for social media URLs", async () => {
      mockReq.body = {
        facebook_url: null,
        instagram_url: null,
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for social media URL exceeding 300 chars", async () => {
      mockReq.body = { facebook_url: "https://facebook.com/" + "a".repeat(290) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Branding (Hex Colors)
  // ==========================================================================

  describe("Branding (Hex Colors)", () => {
    it("should call next() for valid hex colors", async () => {
      mockReq.body = {
        primary_color: "#007bff",
        secondary_color: "#6c757d",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept uppercase hex colors", async () => {
      mockReq.body = {
        primary_color: "#007BFF",
        secondary_color: "#6C757D",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for invalid hex color (missing #)", async () => {
      mockReq.body = { primary_color: "007bff" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid hex color (3-digit)", async () => {
      mockReq.body = { primary_color: "#fff" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid hex color (invalid chars)", async () => {
      mockReq.body = { primary_color: "#gggggg" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept empty string for hex colors", async () => {
      mockReq.body = { primary_color: "", secondary_color: "" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept null for hex colors", async () => {
      mockReq.body = { primary_color: null, secondary_color: null };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });

  // ==========================================================================
  // Credit Limits
  // ==========================================================================

  describe("Credit Limits", () => {
    it("should call next() for valid credit limits", async () => {
      mockReq.body = {
        default_student_credit_limit: 500,
        default_benefactor_credit_limit: 1000,
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept zero credit limit", async () => {
      mockReq.body = { default_student_credit_limit: 0 };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept null credit limit", async () => {
      mockReq.body = { default_student_credit_limit: null };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for negative credit limit", async () => {
      mockReq.body = { default_student_credit_limit: -100 };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for credit limit exceeding max", async () => {
      mockReq.body = { default_student_credit_limit: 1000000 };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept credit limit at max value", async () => {
      mockReq.body = { default_student_credit_limit: 999999.99 };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });

  // ==========================================================================
  // Banking Information
  // ==========================================================================

  describe("Banking Information", () => {
    it("should call next() for valid banking info", async () => {
      mockReq.body = {
        bank_name: "Deutsche Bank",
        bank_iban: "DE89370400440532013000",
        bank_bic: "COBADEFFXXX",
        bank_account_holder: "Test Fahrschule GmbH",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for bank_name exceeding 100 chars", async () => {
      mockReq.body = { bank_name: "a".repeat(101) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for bank_iban exceeding 34 chars", async () => {
      mockReq.body = { bank_iban: "a".repeat(35) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for bank_bic exceeding 11 chars", async () => {
      mockReq.body = { bank_bic: "a".repeat(12) };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Billing Configuration
  // ==========================================================================

  describe("Billing Configuration", () => {
    it("should accept IMMEDIATE billing timing", async () => {
      mockReq.body = { billing_timing: "IMMEDIATE" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept ON_COMPLETION billing timing", async () => {
      mockReq.body = { billing_timing: "ON_COMPLETION" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept null billing timing", async () => {
      mockReq.body = { billing_timing: null };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should return 400 for invalid billing timing", async () => {
      mockReq.body = { billing_timing: "MONTHLY" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Opening Hours
  // ==========================================================================

  describe("Opening Hours", () => {
    it("should call next() for valid opening hours", async () => {
      mockReq.body = {
        monday_is_open: true,
        monday_open_time: "08:00",
        monday_close_time: "18:00",
        tuesday_is_open: true,
        tuesday_open_time: "08:00",
        tuesday_close_time: "18:00",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept closed days", async () => {
      mockReq.body = {
        sunday_is_open: false,
        sunday_open_time: "",
        sunday_close_time: "",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept valid 24-hour time formats", async () => {
      const validTimes = ["00:00", "08:30", "12:00", "15:45", "23:59"];

      for (const time of validTimes) {
        mockReq.body = { monday_open_time: time };
        mockNext.mockClear();
        mockRes.status.mockClear();

        await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      }
    });

    it("should return 400 for invalid time format (12-hour)", async () => {
      mockReq.body = { monday_open_time: "8:00 AM" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid time format (missing leading zero)", async () => {
      mockReq.body = { monday_open_time: "8:00" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid hour (24+)", async () => {
      mockReq.body = { monday_open_time: "24:00" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should return 400 for invalid minutes (60+)", async () => {
      mockReq.body = { monday_open_time: "12:60" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should accept null for time fields", async () => {
      mockReq.body = {
        monday_open_time: null,
        monday_close_time: null,
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should accept empty string for time fields", async () => {
      mockReq.body = {
        monday_open_time: "",
        monday_close_time: "",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });

  // ==========================================================================
  // Comprehensive Update
  // ==========================================================================

  describe("Comprehensive Update", () => {
    it("should call next() for a full settings update", async () => {
      mockReq.body = {
        company_name: "Fahrschule Mustermann GmbH",
        company_email: "info@fahrschule-mustermann.de",
        company_website: "https://fahrschule-mustermann.de",
        company_phone_1: "+49 30 12345678",
        address: "Musterstraße 123",
        city: "Berlin",
        postcode: "10115",
        country: "Deutschland",
        tax_id: "DE123456789",
        primary_color: "#007bff",
        default_student_credit_limit: 500,
        bank_name: "Deutsche Bank",
        bank_iban: "DE89370400440532013000",
        billing_timing: "IMMEDIATE",
        monday_is_open: true,
        monday_open_time: "08:00",
        monday_close_time: "18:00",
      };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockRes.status).not.toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Language Support
  // ==========================================================================

  describe("Language Support", () => {
    it("should use language from request", async () => {
      mockReq.getLanguage = jest.fn(() => "de");
      mockReq.body = { company_name: "Test" };

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.getLanguage).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should default to English when no language function", async () => {
      mockReq.getLanguage = undefined;
      mockReq.body = { company_name: "" }; // Invalid to trigger error

      await updateCompanySettingsValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });
});
