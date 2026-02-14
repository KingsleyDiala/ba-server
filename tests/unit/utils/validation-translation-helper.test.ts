import { jest } from "@jest/globals";
import type { Request } from "express";

// Mock translate module
const mockTranslateValidation = jest.fn<(key: string, language: string, options?: unknown) => string>();
const mockGetLanguageFromRequest = jest.fn<(req: Request) => "en" | "de">();

jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  translateValidation: mockTranslateValidation,
  getLanguageFromRequest: mockGetLanguageFromRequest,
  DEFAULT_LANGUAGE: "en",
}));

let createValidationTranslator: typeof import("../../../src/utils/validation-translation-helper").createValidationTranslator;
let getValidationMessage: typeof import("../../../src/utils/validation-translation-helper").getValidationMessage;
let createValidationMessages: typeof import("../../../src/utils/validation-translation-helper").createValidationMessages;

beforeAll(async () => {
  const module = await import("../../../src/utils/validation-translation-helper.js");
  createValidationTranslator = module.createValidationTranslator;
  getValidationMessage = module.getValidationMessage;
  createValidationMessages = module.createValidationMessages;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockTranslateValidation.mockImplementation((key) => `validation:${key}`);
  mockGetLanguageFromRequest.mockReturnValue("en");
});

describe("validation-translation-helper", () => {
  // ==========================================================================
  // createValidationTranslator tests
  // ==========================================================================
  describe("createValidationTranslator", () => {
    it("should create translator with default language when no request provided", () => {
      const translator = createValidationTranslator();

      expect(translator.language).toBe("en");
    });

    it("should create translator with language from request", () => {
      mockGetLanguageFromRequest.mockReturnValue("de");
      const mockRequest = { headers: {} } as Request;

      const translator = createValidationTranslator(mockRequest);

      expect(translator.language).toBe("de");
      expect(mockGetLanguageFromRequest).toHaveBeenCalledWith(mockRequest);
    });

    it("should translate validation messages correctly", () => {
      const translator = createValidationTranslator();

      const result = translator.t("email.required");

      expect(mockTranslateValidation).toHaveBeenCalledWith("email.required", "en", undefined);
      expect(result).toBe("validation:email.required");
    });

    it("should pass options to translate function", () => {
      const translator = createValidationTranslator();
      const options = { min: 8 };

      translator.t("password.min_length", options);

      expect(mockTranslateValidation).toHaveBeenCalledWith("password.min_length", "en", options);
    });
  });

  // ==========================================================================
  // getValidationMessage tests
  // ==========================================================================
  describe("getValidationMessage", () => {
    it("should translate validation message with default language", () => {
      const result = getValidationMessage("email.invalid");

      expect(mockTranslateValidation).toHaveBeenCalledWith("email.invalid", "en", undefined);
      expect(result).toBe("validation:email.invalid");
    });

    it("should translate validation message with specified language", () => {
      const result = getValidationMessage("password.required", undefined, "de");

      expect(mockTranslateValidation).toHaveBeenCalledWith("password.required", "de", undefined);
    });

    it("should pass options to translate function", () => {
      const options = { field: "email" };

      getValidationMessage("general.required_field", options, "en");

      expect(mockTranslateValidation).toHaveBeenCalledWith("general.required_field", "en", options);
    });
  });

  // ==========================================================================
  // createValidationMessages tests
  // ==========================================================================
  describe("createValidationMessages", () => {
    describe("email messages", () => {
      it("should return email required message", () => {
        const messages = createValidationMessages("en");
        messages.email.required();
        expect(mockTranslateValidation).toHaveBeenCalledWith("email.required", "en", undefined);
      });

      it("should return email invalid message", () => {
        const messages = createValidationMessages("en");
        messages.email.invalid();
        expect(mockTranslateValidation).toHaveBeenCalledWith("email.invalid", "en", undefined);
      });

      it("should return email must be valid message", () => {
        const messages = createValidationMessages("en");
        messages.email.mustBeValid();
        expect(mockTranslateValidation).toHaveBeenCalledWith("email.must_be_valid", "en", undefined);
      });

      it("should return alt email must be valid message", () => {
        const messages = createValidationMessages("en");
        messages.email.altEmailMustBeValid();
        expect(mockTranslateValidation).toHaveBeenCalledWith("email.alt_email_must_be_valid", "en", undefined);
      });
    });

    describe("password messages", () => {
      it("should return password required message", () => {
        const messages = createValidationMessages("en");
        messages.password.required();
        expect(mockTranslateValidation).toHaveBeenCalledWith("password.required", "en", undefined);
      });

      it("should return password min length message with parameter", () => {
        const messages = createValidationMessages("en");
        messages.password.minLength(8);
        expect(mockTranslateValidation).toHaveBeenCalledWith("password.min_length", "en", { min: 8 });
      });

      it("should return password max length message with parameter", () => {
        const messages = createValidationMessages("en");
        messages.password.maxLength(128);
        expect(mockTranslateValidation).toHaveBeenCalledWith("password.max_length", "en", { max: 128 });
      });

      it("should return password weak message", () => {
        const messages = createValidationMessages("en");
        messages.password.weak();
        expect(mockTranslateValidation).toHaveBeenCalledWith("password.weak", "en", undefined);
      });

      it("should return password mismatch message", () => {
        const messages = createValidationMessages("en");
        messages.password.mismatch();
        expect(mockTranslateValidation).toHaveBeenCalledWith("password.mismatch", "en", undefined);
      });
    });

    describe("name messages", () => {
      it("should return first name required message", () => {
        const messages = createValidationMessages("en");
        messages.name.firstNameRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("name.first_name_required", "en", undefined);
      });

      it("should return last name required message", () => {
        const messages = createValidationMessages("en");
        messages.name.lastNameRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("name.last_name_required", "en", undefined);
      });

      it("should return name too short message with parameter", () => {
        const messages = createValidationMessages("en");
        messages.name.tooShort(2);
        expect(mockTranslateValidation).toHaveBeenCalledWith("name.name_too_short", "en", { min: 2 });
      });

      it("should return name too long message with parameter", () => {
        const messages = createValidationMessages("en");
        messages.name.tooLong(100);
        expect(mockTranslateValidation).toHaveBeenCalledWith("name.name_too_long", "en", { max: 100 });
      });
    });

    describe("phone messages", () => {
      it("should return phone required message", () => {
        const messages = createValidationMessages("en");
        messages.phone.required();
        expect(mockTranslateValidation).toHaveBeenCalledWith("phone.required", "en", undefined);
      });

      it("should return phone invalid message", () => {
        const messages = createValidationMessages("en");
        messages.phone.invalid();
        expect(mockTranslateValidation).toHaveBeenCalledWith("phone.invalid", "en", undefined);
      });

      it("should return phone max length message", () => {
        const messages = createValidationMessages("en");
        messages.phone.maxLength(20);
        expect(mockTranslateValidation).toHaveBeenCalledWith("phone.max_length", "en", { max: 20 });
      });
    });

    describe("date messages", () => {
      it("should return date required message", () => {
        const messages = createValidationMessages("en");
        messages.date.required();
        expect(mockTranslateValidation).toHaveBeenCalledWith("date.required", "en", undefined);
      });

      it("should return date invalid message", () => {
        const messages = createValidationMessages("en");
        messages.date.invalid();
        expect(mockTranslateValidation).toHaveBeenCalledWith("date.invalid", "en", undefined);
      });

      it("should return valid date required message", () => {
        const messages = createValidationMessages("en");
        messages.date.validDateRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("date.valid_date_required", "en", undefined);
      });

      it("should return ISO date required message", () => {
        const messages = createValidationMessages("en");
        messages.date.isoDateRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("date.iso_date_required", "en", undefined);
      });
    });

    describe("id messages", () => {
      it("should return id required message", () => {
        const messages = createValidationMessages("en");
        messages.id.required();
        expect(mockTranslateValidation).toHaveBeenCalledWith("id.required", "en", undefined);
      });

      it("should return id invalid format message", () => {
        const messages = createValidationMessages("en");
        messages.id.invalidFormat();
        expect(mockTranslateValidation).toHaveBeenCalledWith("id.invalid_format", "en", undefined);
      });

      it("should return uuid required message", () => {
        const messages = createValidationMessages("en");
        messages.id.uuidRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("id.uuid_required", "en", undefined);
      });

      it("should return at least one required message", () => {
        const messages = createValidationMessages("en");
        messages.id.atLeastOneRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("id.at_least_one_required", "en", undefined);
      });

      it("should return max delete limit message", () => {
        const messages = createValidationMessages("en");
        messages.id.maxDeleteLimit(100);
        expect(mockTranslateValidation).toHaveBeenCalledWith("id.max_delete_limit", "en", { max: 100 });
      });
    });

    describe("file messages", () => {
      it("should return file name required message", () => {
        const messages = createValidationMessages("en");
        messages.file.nameRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("file.name_required", "en", undefined);
      });

      it("should return file type required message", () => {
        const messages = createValidationMessages("en");
        messages.file.typeRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("file.type_required", "en", undefined);
      });

      it("should return file too large message", () => {
        const messages = createValidationMessages("en");
        messages.file.tooLarge(10);
        expect(mockTranslateValidation).toHaveBeenCalledWith("file.too_large", "en", { max: 10 });
      });

      it("should return invalid image type message", () => {
        const messages = createValidationMessages("en");
        messages.file.invalidImageType();
        expect(mockTranslateValidation).toHaveBeenCalledWith("file.invalid_image_type", "en", undefined);
      });
    });

    describe("url messages", () => {
      it("should return url invalid message", () => {
        const messages = createValidationMessages("en");
        messages.url.invalid();
        expect(mockTranslateValidation).toHaveBeenCalledWith("url.invalid", "en", undefined);
      });

      it("should return app url invalid message", () => {
        const messages = createValidationMessages("en");
        messages.url.appUrlInvalid();
        expect(mockTranslateValidation).toHaveBeenCalledWith("url.app_url_invalid", "en", undefined);
      });
    });

    describe("general messages", () => {
      it("should return required field message", () => {
        const messages = createValidationMessages("en");
        messages.general.requiredField();
        expect(mockTranslateValidation).toHaveBeenCalledWith("general.required_field", "en", undefined);
      });

      it("should return invalid format message", () => {
        const messages = createValidationMessages("en");
        messages.general.invalidFormat();
        expect(mockTranslateValidation).toHaveBeenCalledWith("general.invalid_format", "en", undefined);
      });

      it("should return max length message", () => {
        const messages = createValidationMessages("en");
        messages.general.maxLength(255);
        expect(mockTranslateValidation).toHaveBeenCalledWith("general.max_length", "en", { max: 255 });
      });

      it("should return min length message", () => {
        const messages = createValidationMessages("en");
        messages.general.minLength(5);
        expect(mockTranslateValidation).toHaveBeenCalledWith("general.min_length", "en", { min: 5 });
      });

      it("should return numeric required message", () => {
        const messages = createValidationMessages("en");
        messages.general.numericRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("general.numeric_required", "en", undefined);
      });
    });

    describe("student messages", () => {
      it("should return gender max message", () => {
        const messages = createValidationMessages("en");
        messages.student.genderMax(10);
        expect(mockTranslateValidation).toHaveBeenCalledWith("student.gender_max", "en", { max: 10 });
      });

      it("should return address max message", () => {
        const messages = createValidationMessages("en");
        messages.student.addressMax(200);
        expect(mockTranslateValidation).toHaveBeenCalledWith("student.address_max", "en", { max: 200 });
      });
    });

    describe("payment messages", () => {
      it("should return unit required message", () => {
        const messages = createValidationMessages("en");
        messages.payment.unitRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("payment.unit_required", "en", undefined);
      });

      it("should return amount positive message", () => {
        const messages = createValidationMessages("en");
        messages.payment.amountPositive();
        expect(mockTranslateValidation).toHaveBeenCalledWith("payment.amount_positive", "en", undefined);
      });
    });

    describe("query messages", () => {
      it("should return page must be number message", () => {
        const messages = createValidationMessages("en");
        messages.query.pageMustBeNumber();
        expect(mockTranslateValidation).toHaveBeenCalledWith("query.page_must_be_number", "en", undefined);
      });

      it("should return limit must be number message", () => {
        const messages = createValidationMessages("en");
        messages.query.limitMustBeNumber();
        expect(mockTranslateValidation).toHaveBeenCalledWith("query.limit_must_be_number", "en", undefined);
      });
    });

    describe("token messages", () => {
      it("should return reset token required message", () => {
        const messages = createValidationMessages("en");
        messages.token.resetTokenRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("token.reset_token_required", "en", undefined);
      });

      it("should return verification token required message", () => {
        const messages = createValidationMessages("en");
        messages.token.verificationTokenRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("token.verification_token_required", "en", undefined);
      });
    });

    describe("attendance messages", () => {
      it("should return status invalid message", () => {
        const messages = createValidationMessages("en");
        messages.attendance.statusInvalid("PRESENT, ABSENT");
        expect(mockTranslateValidation).toHaveBeenCalledWith("attendance.status_invalid", "en", { statuses: "PRESENT, ABSENT" });
      });

      it("should return at least one update required message", () => {
        const messages = createValidationMessages("en");
        messages.attendance.atLeastOneUpdateRequired();
        expect(mockTranslateValidation).toHaveBeenCalledWith("attendance.at_least_one_update_required", "en", undefined);
      });
    });

    describe("language handling", () => {
      it("should use English by default", () => {
        const messages = createValidationMessages();
        messages.email.required();
        expect(mockTranslateValidation).toHaveBeenCalledWith("email.required", "en", undefined);
      });

      it("should use German when specified", () => {
        const messages = createValidationMessages("de");
        messages.email.required();
        expect(mockTranslateValidation).toHaveBeenCalledWith("email.required", "de", undefined);
      });
    });
  });
});
