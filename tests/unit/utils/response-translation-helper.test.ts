import { jest } from "@jest/globals";
import type { Request } from "express";

// Mock translate module
const mockTranslateSuccess = jest.fn<(key: string, language: string, options?: Record<string, unknown>) => string>();
const mockTranslateError = jest.fn<(key: string, language: string, options?: Record<string, unknown>) => string>();
const mockGetLanguageFromRequest = jest.fn<(req: Request) => "en" | "de">();

jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  translateSuccess: mockTranslateSuccess,
  translateError: mockTranslateError,
  getLanguageFromRequest: mockGetLanguageFromRequest,
  DEFAULT_LANGUAGE: "en",
  PRIMARY_LANGUAGE: "de",
}));

let createResponseTranslator: typeof import("../../../src/utils/response-translation-helper").createResponseTranslator;
let createResponseMessages: typeof import("../../../src/utils/response-translation-helper").createResponseMessages;
let getLanguageFromReq: typeof import("../../../src/utils/response-translation-helper").getLanguageFromReq;

beforeAll(async () => {
  const module = await import("../../../src/utils/response-translation-helper.js");
  createResponseTranslator = module.createResponseTranslator;
  createResponseMessages = module.createResponseMessages;
  getLanguageFromReq = module.getLanguageFromReq;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockTranslateSuccess.mockImplementation((key) => `success:${key}`);
  mockTranslateError.mockImplementation((key) => `error:${key}`);
  mockGetLanguageFromRequest.mockReturnValue("en");
});

describe("response-translation-helper", () => {
  // ==========================================================================
  // createResponseTranslator tests
  // ==========================================================================
  describe("createResponseTranslator", () => {
    it("should create translator with default language when no request provided", () => {
      const translator = createResponseTranslator();

      expect(translator.language).toBe("en");
    });

    it("should create translator with language from request", () => {
      mockGetLanguageFromRequest.mockReturnValue("de");
      const mockRequest = { headers: {} } as Request;

      const translator = createResponseTranslator(mockRequest);

      expect(translator.language).toBe("de");
      expect(mockGetLanguageFromRequest).toHaveBeenCalledWith(mockRequest);
    });

    it("should translate success messages correctly", () => {
      const translator = createResponseTranslator();

      const result = translator.success("auth.login_success");

      expect(mockTranslateSuccess).toHaveBeenCalledWith("auth.login_success", "en", undefined);
      expect(result).toBe("success:auth.login_success");
    });

    it("should translate error messages correctly", () => {
      const translator = createResponseTranslator();

      const result = translator.error("auth.invalid_credentials");

      expect(mockTranslateError).toHaveBeenCalledWith("auth.invalid_credentials", "en", undefined);
      expect(result).toBe("error:auth.invalid_credentials");
    });

    it("should pass options to translate functions", () => {
      const translator = createResponseTranslator();
      const options = { count: 5, name: "test" };

      translator.success("user.created", options);
      translator.error("validation.field_required", options);

      expect(mockTranslateSuccess).toHaveBeenCalledWith("user.created", "en", options);
      expect(mockTranslateError).toHaveBeenCalledWith("validation.field_required", "en", options);
    });
  });

  // ==========================================================================
  // createResponseMessages tests
  // ==========================================================================
  describe("createResponseMessages", () => {
    describe("auth messages", () => {
      it("should return login success message", () => {
        const messages = createResponseMessages("en");
        messages.auth.loginSuccess();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("auth.login_success", "en", undefined);
      });

      it("should return logout success message", () => {
        const messages = createResponseMessages("en");
        messages.auth.logoutSuccess();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("auth.logout_success", "en", undefined);
      });

      it("should return registration success message", () => {
        const messages = createResponseMessages("en");
        messages.auth.registrationSuccess();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("auth.registration_success", "en", undefined);
      });

      it("should return email verified message", () => {
        const messages = createResponseMessages("en");
        messages.auth.emailVerified();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("auth.email_verified", "en", undefined);
      });

      it("should return two factor required message", () => {
        const messages = createResponseMessages("en");
        messages.auth.twoFactorRequired();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("auth.two_factor_required", "en", undefined);
      });

      it("should return session not found error", () => {
        const messages = createResponseMessages("en");
        messages.auth.sessionNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.session_not_found", "en", undefined);
      });
    });

    describe("user messages", () => {
      it("should return profile updated message", () => {
        const messages = createResponseMessages("en");
        messages.user.profileUpdated();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("user.profile_updated", "en", undefined);
      });

      it("should return user created message", () => {
        const messages = createResponseMessages("en");
        messages.user.userCreated();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("user.user_created", "en", undefined);
      });

      it("should return user deleted message", () => {
        const messages = createResponseMessages("en");
        messages.user.userDeleted();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("user.user_deleted", "en", undefined);
      });
    });

    describe("student messages", () => {
      it("should return students retrieved message", () => {
        const messages = createResponseMessages("en");
        messages.student.studentsRetrieved();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("student.students_retrieved", "en", undefined);
      });

      it("should return student registered message", () => {
        const messages = createResponseMessages("en");
        messages.student.studentRegistered();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("student.student_registered", "en", undefined);
      });

      it("should return classes assigned message with count", () => {
        const messages = createResponseMessages("en");
        messages.student.classesAssigned(3);
        expect(mockTranslateSuccess).toHaveBeenCalledWith("student.classes_assigned", "en", { count: 3 });
      });

      it("should return class removed message with class name", () => {
        const messages = createResponseMessages("en");
        messages.student.classRemoved("B");
        expect(mockTranslateSuccess).toHaveBeenCalledWith("student.class_removed", "en", { className: "B" });
      });

      it("should return student not found error", () => {
        const messages = createResponseMessages("en");
        messages.student.notFound();
        expect(mockTranslateError).toHaveBeenCalledWith("student.not_found", "en", undefined);
      });
    });

    describe("document messages", () => {
      it("should return template created message", () => {
        const messages = createResponseMessages("en");
        messages.document.templateCreated();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("document.template_created", "en", undefined);
      });

      it("should return document generated message", () => {
        const messages = createResponseMessages("en");
        messages.document.documentGenerated();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("document.document_generated", "en", undefined);
      });
    });

    describe("general messages", () => {
      it("should return operation completed message", () => {
        const messages = createResponseMessages("en");
        messages.general.operationCompleted();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("general.operation_completed", "en", undefined);
      });

      it("should return data saved message", () => {
        const messages = createResponseMessages("en");
        messages.general.dataSaved();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("general.data_saved", "en", undefined);
      });

      it("should return email sent message", () => {
        const messages = createResponseMessages("en");
        messages.general.emailSent();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("general.email_sent", "en", undefined);
      });
    });

    describe("role messages", () => {
      it("should return role assigned message", () => {
        const messages = createResponseMessages("en");
        messages.role.assigned();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("role.assigned", "en", undefined);
      });

      it("should return role created message", () => {
        const messages = createResponseMessages("en");
        messages.role.created();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("role.created", "en", undefined);
      });
    });

    describe("file messages", () => {
      it("should return file uploaded message", () => {
        const messages = createResponseMessages("en");
        messages.file.fileUploaded();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("file.fileUploaded", "en", undefined);
      });

      it("should return files uploaded message", () => {
        const messages = createResponseMessages("en");
        messages.file.filesUploaded();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("file.filesUploaded", "en", undefined);
      });

      it("should return legacy uploaded alias", () => {
        const messages = createResponseMessages("en");
        messages.file.uploaded();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("file.fileUploaded", "en", undefined);
      });
    });

    describe("appointment messages", () => {
      it("should return appointment created message", () => {
        const messages = createResponseMessages("en");
        messages.appointment.created();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("appointment.created", "en", undefined);
      });

      it("should return appointment cancelled message", () => {
        const messages = createResponseMessages("en");
        messages.appointment.cancelled();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("appointment.cancelled", "en", undefined);
      });
    });

    describe("lesson messages", () => {
      it("should return lesson created message", () => {
        const messages = createResponseMessages("en");
        messages.lesson.created();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("lesson.created", "en", undefined);
      });

      it("should return lessons retrieved message", () => {
        const messages = createResponseMessages("en");
        messages.lesson.lessonsRetrieved();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("lesson.lessons_retrieved", "en", undefined);
      });
    });

    describe("notification messages", () => {
      it("should return notification retrieved message", () => {
        const messages = createResponseMessages("en");
        messages.notification.retrieved();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("notification.retrieved", "en", undefined);
      });

      it("should return marked all read message", () => {
        const messages = createResponseMessages("en");
        messages.notification.markedAllRead();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("notification.marked_all_read", "en", undefined);
      });
    });

    describe("retention messages", () => {
      it("should return configs retrieved message", () => {
        const messages = createResponseMessages("en");
        messages.retention.configsRetrieved();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("retention.configs_retrieved", "en", undefined);
      });

      it("should return entities deleted message with params", () => {
        const messages = createResponseMessages("en");
        const params = { hardDeleted: 5, softDeleted: 3, blocked: 1 };
        messages.retention.entitiesDeleted(params);
        expect(mockTranslateSuccess).toHaveBeenCalledWith("retention.entities_deleted", "en", params);
      });

      it("should return config not found error", () => {
        const messages = createResponseMessages("en");
        messages.retention.configNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("retention.config_not_found", "en", undefined);
      });
    });

    describe("license messages", () => {
      it("should return existing licenses retrieved message", () => {
        const messages = createResponseMessages("en");
        messages.license.existingLicensesRetrieved();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("license.existing_licenses_retrieved", "en", undefined);
      });

      it("should return exam created message", () => {
        const messages = createResponseMessages("en");
        messages.license.examCreated();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("license.exam_created", "en", undefined);
      });
    });

    describe("error messages", () => {
      it("should return invalid credentials error", () => {
        const messages = createResponseMessages("en");
        messages.error.auth.invalidCredentials();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.invalid_credentials", "en", undefined);
      });

      it("should return account not found error", () => {
        const messages = createResponseMessages("en");
        messages.error.auth.accountNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.account_not_found", "en", undefined);
      });

      it("should return role mismatch error with params", () => {
        const messages = createResponseMessages("en");
        messages.error.auth.roleMismatch("admin", "user");
        expect(mockTranslateError).toHaveBeenCalledWith("auth.role_mismatch", "en", {
          expected: "admin",
          actual: "user",
        });
      });

      it("should return account locked error with minutes", () => {
        const messages = createResponseMessages("en");
        messages.error.auth.accountLocked({ minutes: 15 });
        expect(mockTranslateError).toHaveBeenCalledWith("auth.account_locked", "en", { minutes: 15 });
      });

      it("should return too many failed attempts error", () => {
        const messages = createResponseMessages("en");
        messages.error.auth.tooManyFailedAttempts({ remaining: 3 });
        expect(mockTranslateError).toHaveBeenCalledWith("auth.too_many_failed_attempts", "en", { remaining: 3 });
      });

      it("should return unauthorized error", () => {
        const messages = createResponseMessages("en");
        messages.error.unauthorized();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.authentication_required", "en", undefined);
      });

      it("should return validation ids required error", () => {
        const messages = createResponseMessages("en");
        messages.error.validation.idsRequired();
        expect(mockTranslateError).toHaveBeenCalledWith("validation.ids_required", "en", undefined);
      });

      it("should return two factor not enabled error", () => {
        const messages = createResponseMessages("en");
        messages.error.twoFactor.notEnabled();
        expect(mockTranslateError).toHaveBeenCalledWith("twoFactor.not_enabled", "en", undefined);
      });

      it("should return user not found error", () => {
        const messages = createResponseMessages("en");
        messages.error.user.userNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("user.user_not_found", "en", undefined);
      });

      it("should return student not found error", () => {
        const messages = createResponseMessages("en");
        messages.error.student.studentNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("student.student_not_found", "en", undefined);
      });

      it("should return document template not found error", () => {
        const messages = createResponseMessages("en");
        messages.error.document.templateNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("document.template_not_found", "en", undefined);
      });

      it("should return file upload failed error", () => {
        const messages = createResponseMessages("en");
        messages.error.file.uploadFailed();
        expect(mockTranslateError).toHaveBeenCalledWith("file.upload_failed", "en", undefined);
      });

      it("should return license cannot delete with dependents error", () => {
        const messages = createResponseMessages("en");
        messages.error.license.cannotDeleteLicenseHasDependents("Class A, Class B");
        expect(mockTranslateError).toHaveBeenCalledWith("license.cannot_delete_license_has_dependents", "en", {
          dependentClasses: "Class A, Class B",
        });
      });

      it("should return cannot reapply error with reason", () => {
        const messages = createResponseMessages("en");
        messages.error.license.cannotReapply("Already approved");
        expect(mockTranslateError).toHaveBeenCalledWith("license.cannot_reapply", "en", { reason: "Already approved" });
      });

      it("should return general error with custom key", () => {
        const messages = createResponseMessages("en");
        messages.error.general("custom.error.key", { customParam: "value" });
        expect(mockTranslateError).toHaveBeenCalledWith("custom.error.key", "en", { customParam: "value" });
      });

      it("should return role system protected error", () => {
        const messages = createResponseMessages("en");
        messages.error.role.systemRoleProtected();
        expect(mockTranslateError).toHaveBeenCalledWith("role.system_role_protected", "en", undefined);
      });

      it("should return student request not found error", () => {
        const messages = createResponseMessages("en");
        messages.error.studentRequest.notFound();
        expect(mockTranslateError).toHaveBeenCalledWith("studentRequest.not_found", "en", undefined);
      });
    });

    describe("language handling", () => {
      it("should default to English when no language provided", () => {
        const messages = createResponseMessages();
        messages.auth.loginSuccess();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("auth.login_success", "en", undefined);
      });

      it("should use German language when specified", () => {
        const messages = createResponseMessages("de");
        messages.auth.loginSuccess();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("auth.login_success", "de", undefined);
      });
    });
  });

  // ==========================================================================
  // getLanguageFromReq tests
  // ==========================================================================
  describe("getLanguageFromReq", () => {
    it("should return German for Accept-Language header de", () => {
      const req = { headers: { "accept-language": "de" } };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });

    it("should return English for Accept-Language header en", () => {
      const req = { headers: { "accept-language": "en" } };
      const result = getLanguageFromReq(req);
      expect(result).toBe("en");
    });

    it("should parse Accept-Language with region code", () => {
      const req = { headers: { "accept-language": "de-DE,en;q=0.9" } };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });

    it("should parse Accept-Language with multiple languages", () => {
      const req = { headers: { "accept-language": "en-US,en;q=0.9,de;q=0.8" } };
      const result = getLanguageFromReq(req);
      expect(result).toBe("en");
    });

    it("should use i18next getLanguage method if available", () => {
      const req = {
        headers: {},
        getLanguage: () => "de",
      };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });

    it("should use language property if set", () => {
      const req = {
        headers: {},
        language: "en",
      };
      const result = getLanguageFromReq(req);
      expect(result).toBe("en");
    });

    it("should use language cookie if available", () => {
      const req = {
        headers: {},
        cookies: { language: "de" },
      };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });

    it("should prioritize Accept-Language header over other sources", () => {
      const req = {
        headers: { "accept-language": "en" },
        getLanguage: () => "de",
        language: "de",
        cookies: { language: "de" },
      };
      const result = getLanguageFromReq(req);
      expect(result).toBe("en");
    });

    it("should fall back to German (primary language) when no language found", () => {
      const req = { headers: {} };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });

    it("should fall back to German for unsupported Accept-Language", () => {
      const req = { headers: { "accept-language": "fr-FR" } };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });

    it("should handle undefined request", () => {
      const result = getLanguageFromReq(undefined);
      expect(result).toBe("de");
    });

    it("should handle null headers", () => {
      const req = { headers: null };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });

    it("should handle invalid getLanguage return value", () => {
      const req = {
        headers: {},
        getLanguage: () => "invalid",
      };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });

    it("should handle invalid language property", () => {
      const req = {
        headers: {},
        language: "fr",
      };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });

    it("should handle invalid cookie language", () => {
      const req = {
        headers: {},
        cookies: { language: "es" },
      };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });

    it("should handle Accept-Language header case insensitively", () => {
      const req = { headers: { "accept-language": "DE-de" } };
      const result = getLanguageFromReq(req);
      expect(result).toBe("de");
    });
  });
});
