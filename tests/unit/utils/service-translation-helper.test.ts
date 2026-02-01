import { jest } from "@jest/globals";

// Mock translate module
const mockTranslateError = jest.fn<(key: string, language: string, options?: Record<string, unknown>) => string>();
const mockTranslateSuccess = jest.fn<(key: string, language: string, options?: Record<string, unknown>) => string>();

jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  translateError: mockTranslateError,
  translateSuccess: mockTranslateSuccess,
  DEFAULT_LANGUAGE: "en",
}));

let createServiceMessages: typeof import("../../../src/utils/service-translation-helper").createServiceMessages;
let serviceMessages: typeof import("../../../src/utils/service-translation-helper").serviceMessages;

beforeAll(async () => {
  const module = await import("../../../src/utils/service-translation-helper.js");
  createServiceMessages = module.createServiceMessages;
  serviceMessages = module.serviceMessages;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockTranslateError.mockImplementation((key) => `error:${key}`);
  mockTranslateSuccess.mockImplementation((key) => `success:${key}`);
});

describe("service-translation-helper", () => {
  // ==========================================================================
  // createServiceMessages tests
  // ==========================================================================
  describe("createServiceMessages", () => {
    describe("server errors", () => {
      it("should return internal error message", () => {
        const sm = createServiceMessages("en");
        sm.server.internalError();
        expect(mockTranslateError).toHaveBeenCalledWith("server.internal_error", "en", undefined);
      });

      it("should return not found message", () => {
        const sm = createServiceMessages("en");
        sm.server.notFound();
        expect(mockTranslateError).toHaveBeenCalledWith("server.not_found", "en", undefined);
      });

      it("should return unauthorized message", () => {
        const sm = createServiceMessages("en");
        sm.server.unauthorized();
        expect(mockTranslateError).toHaveBeenCalledWith("server.unauthorized", "en", undefined);
      });

      it("should return forbidden message", () => {
        const sm = createServiceMessages("en");
        sm.server.forbidden();
        expect(mockTranslateError).toHaveBeenCalledWith("server.forbidden", "en", undefined);
      });
    });

    describe("auth errors", () => {
      it("should return account not found message", () => {
        const sm = createServiceMessages("en");
        sm.auth.accountNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.account_not_found", "en", undefined);
      });

      it("should return invalid credentials message", () => {
        const sm = createServiceMessages("en");
        sm.auth.invalidCredentials();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.invalid_credentials", "en", undefined);
      });

      it("should return account inactive message", () => {
        const sm = createServiceMessages("en");
        sm.auth.accountInactive();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.account_inactive", "en", undefined);
      });

      it("should return session expired message", () => {
        const sm = createServiceMessages("en");
        sm.auth.sessionExpired();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.session_expired", "en", undefined);
      });

      it("should return insufficient permissions message", () => {
        const sm = createServiceMessages("en");
        sm.auth.insufficientPermissions();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.insufficient_permissions", "en", undefined);
      });

      it("should return invalid token message", () => {
        const sm = createServiceMessages("en");
        sm.auth.invalidToken();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.invalid_token", "en", undefined);
      });

      it("should return password must be different message", () => {
        const sm = createServiceMessages("en");
        sm.auth.passwordMustBeDifferent();
        expect(mockTranslateError).toHaveBeenCalledWith("auth.password_must_be_different", "en", undefined);
      });
    });

    describe("validation errors", () => {
      it("should return id required message with entity", () => {
        const sm = createServiceMessages("en");
        sm.validation.idRequired("Student");
        expect(mockTranslateError).toHaveBeenCalledWith("validation.id_required", "en", { entity: "Student" });
      });

      it("should return field required message with field", () => {
        const sm = createServiceMessages("en");
        sm.validation.fieldRequired("email");
        expect(mockTranslateError).toHaveBeenCalledWith("validation.field_required", "en", { field: "email" });
      });

      it("should return invalid value message", () => {
        const sm = createServiceMessages("en");
        sm.validation.invalidValue("status");
        expect(mockTranslateError).toHaveBeenCalledWith("validation.invalid_value", "en", { field: "status" });
      });

      it("should return record not found message with entity", () => {
        const sm = createServiceMessages("en");
        sm.validation.recordNotFound("Course");
        expect(mockTranslateError).toHaveBeenCalledWith("validation.record_not_found", "en", { entity: "Course" });
      });

      it("should return already exists message with entity", () => {
        const sm = createServiceMessages("en");
        sm.validation.alreadyExists("User");
        expect(mockTranslateError).toHaveBeenCalledWith("validation.already_exists", "en", { entity: "User" });
      });

      it("should return email already in use message", () => {
        const sm = createServiceMessages("en");
        sm.validation.emailAlreadyInUse();
        expect(mockTranslateError).toHaveBeenCalledWith("validation.email_already_in_use", "en", undefined);
      });

      it("should return cannot modify signed attendance message", () => {
        const sm = createServiceMessages("en");
        sm.validation.cannotModifySignedAttendance();
        expect(mockTranslateError).toHaveBeenCalledWith("validation.cannot_modify_signed_attendance", "en", undefined);
      });

      it("should return cannot delete lesson with signatures message", () => {
        const sm = createServiceMessages("en");
        sm.validation.cannotDeleteLessonWithSignatures(3);
        expect(mockTranslateError).toHaveBeenCalledWith("validation.cannot_delete_lesson_with_signatures", "en", { count: 3 });
      });
    });

    describe("file errors", () => {
      it("should return upload failed message", () => {
        const sm = createServiceMessages("en");
        sm.file.uploadFailed();
        expect(mockTranslateError).toHaveBeenCalledWith("file.upload_failed", "en", undefined);
      });

      it("should return file too large message", () => {
        const sm = createServiceMessages("en");
        sm.file.fileTooLarge();
        expect(mockTranslateError).toHaveBeenCalledWith("file.file_too_large", "en", undefined);
      });

      it("should return invalid file type message", () => {
        const sm = createServiceMessages("en");
        sm.file.invalidFileType();
        expect(mockTranslateError).toHaveBeenCalledWith("file.invalid_file_type", "en", undefined);
      });

      it("should return file not found message", () => {
        const sm = createServiceMessages("en");
        sm.file.fileNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("file.file_not_found", "en", undefined);
      });
    });

    describe("document errors and success", () => {
      it("should return template creation failed message", () => {
        const sm = createServiceMessages("en");
        sm.document.templateCreationFailed();
        expect(mockTranslateError).toHaveBeenCalledWith("document.template_creation_failed", "en", undefined);
      });

      it("should return template not found message", () => {
        const sm = createServiceMessages("en");
        sm.document.templateNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("document.template_not_found", "en", undefined);
      });

      it("should return document not found message", () => {
        const sm = createServiceMessages("en");
        sm.document.documentNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("document.document_not_found", "en", undefined);
      });

      it("should return no signature placeholder message", () => {
        const sm = createServiceMessages("en");
        sm.document.noSignaturePlaceholder("student");
        expect(mockTranslateError).toHaveBeenCalledWith("document.no_signature_placeholder", "en", { signatureType: "student" });
      });

      it("should return template created success message", () => {
        const sm = createServiceMessages("en");
        sm.document.templateCreated();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("document.template_created", "en", undefined);
      });

      it("should return bulk status updated success message", () => {
        const sm = createServiceMessages("en");
        sm.document.bulkStatusUpdated(5);
        expect(mockTranslateSuccess).toHaveBeenCalledWith("document.bulk_status_updated", "en", { count: 5 });
      });
    });

    describe("booking errors", () => {
      it("should return theory only day message", () => {
        const sm = createServiceMessages("en");
        sm.booking.theoryOnlyDay();
        expect(mockTranslateError).toHaveBeenCalledWith("booking.theory_only_day", "en", undefined);
      });

      it("should return lesson type blocked message", () => {
        const sm = createServiceMessages("en");
        sm.booking.lessonTypeBlocked("Highway Drive");
        expect(mockTranslateError).toHaveBeenCalledWith("booking.lesson_type_blocked", "en", { lessonType: "Highway Drive" });
      });

      it("should return student has conflict message", () => {
        const sm = createServiceMessages("en");
        sm.booking.studentHasConflict({ date: "2024-01-15", time: "10:00" });
        expect(mockTranslateError).toHaveBeenCalledWith("booking.student_has_conflict", "en", { date: "2024-01-15", time: "10:00" });
      });

      it("should return reschedule not found message", () => {
        const sm = createServiceMessages("en");
        sm.booking.rescheduleNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("booking.reschedule_not_found", "en", undefined);
      });

      it("should return lesson started success message", () => {
        const sm = createServiceMessages("en");
        sm.booking.lessonStarted();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("appointment.lesson_started", "en", undefined);
      });

      it("should return lesson completed success message", () => {
        const sm = createServiceMessages("en");
        sm.booking.lessonCompleted();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("appointment.lesson_completed", "en", undefined);
      });
    });

    describe("license errors and success", () => {
      it("should return class not found message", () => {
        const sm = createServiceMessages("en");
        sm.license.classNotFound();
        expect(mockTranslateError).toHaveBeenCalledWith("license.class_not_found", "en", undefined);
      });

      it("should return age requirement not met message", () => {
        const sm = createServiceMessages("en");
        sm.license.ageRequirementNotMet(18, 16);
        expect(mockTranslateError).toHaveBeenCalledWith("license.age_requirement_not_met", "en", { minAge: 18, studentAge: 16 });
      });

      it("should return missing prerequisites message", () => {
        const sm = createServiceMessages("en");
        sm.license.missingPrerequisites("B, BE");
        expect(mockTranslateError).toHaveBeenCalledWith("license.missing_prerequisites", "en", { classes: "B, BE" });
      });

      it("should return can start training success message", () => {
        const sm = createServiceMessages("en");
        sm.license.canStartTraining("A2");
        expect(mockTranslateSuccess).toHaveBeenCalledWith("license.can_start_training", "en", { className: "A2" });
      });
    });

    describe("role errors", () => {
      it("should return role not found message", () => {
        const sm = createServiceMessages("en");
        sm.role.notFound();
        expect(mockTranslateError).toHaveBeenCalledWith("role.not_found", "en", undefined);
      });

      it("should return system role protected message", () => {
        const sm = createServiceMessages("en");
        sm.role.systemRoleProtected();
        expect(mockTranslateError).toHaveBeenCalledWith("role.system_role_protected", "en", undefined);
      });

      it("should return name exists message", () => {
        const sm = createServiceMessages("en");
        sm.role.nameExists();
        expect(mockTranslateError).toHaveBeenCalledWith("role.name_exists", "en", undefined);
      });
    });

    describe("two factor errors", () => {
      it("should return not enabled message", () => {
        const sm = createServiceMessages("en");
        sm.twoFactor.notEnabled();
        expect(mockTranslateError).toHaveBeenCalledWith("twoFactor.not_enabled", "en", undefined);
      });

      it("should return already enabled message", () => {
        const sm = createServiceMessages("en");
        sm.twoFactor.alreadyEnabled();
        expect(mockTranslateError).toHaveBeenCalledWith("twoFactor.already_enabled", "en", undefined);
      });

      it("should return invalid code message", () => {
        const sm = createServiceMessages("en");
        sm.twoFactor.invalidCode();
        expect(mockTranslateError).toHaveBeenCalledWith("twoFactor.invalid_code", "en", undefined);
      });

      it("should return too many attempts message", () => {
        const sm = createServiceMessages("en");
        sm.twoFactor.tooManyAttempts();
        expect(mockTranslateError).toHaveBeenCalledWith("twoFactor.too_many_attempts", "en", undefined);
      });
    });

    describe("instructor success messages", () => {
      it("should return students assigned success message", () => {
        const sm = createServiceMessages("en");
        sm.instructor.studentsAssigned(3);
        expect(mockTranslateSuccess).toHaveBeenCalledWith("instructor.students_assigned", "en", { count: 3 });
      });

      it("should return student unassigned success message", () => {
        const sm = createServiceMessages("en");
        sm.instructor.studentUnassigned();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("instructor.student_unassigned", "en", undefined);
      });

      it("should return vehicles assigned success message", () => {
        const sm = createServiceMessages("en");
        sm.instructor.vehiclesAssigned(2);
        expect(mockTranslateSuccess).toHaveBeenCalledWith("instructor.vehicles_assigned", "en", { count: 2 });
      });
    });

    describe("payment messages", () => {
      it("should return not found message", () => {
        const sm = createServiceMessages("en");
        sm.payment.notFound();
        expect(mockTranslateError).toHaveBeenCalledWith("payment.not_found", "en", undefined);
      });

      it("should return below minimum message", () => {
        const sm = createServiceMessages("en");
        sm.payment.belowMinimum("10.00 EUR");
        expect(mockTranslateError).toHaveBeenCalledWith("payment.below_minimum", "en", { minAmount: "10.00 EUR" });
      });

      it("should return payment recorded success message", () => {
        const sm = createServiceMessages("en");
        sm.payment.recorded();
        expect(mockTranslateSuccess).toHaveBeenCalledWith("payment.recorded", "en", undefined);
      });

      it("should return credit applied success message", () => {
        const sm = createServiceMessages("en");
        sm.payment.creditApplied("50.00 EUR");
        expect(mockTranslateSuccess).toHaveBeenCalledWith("payment.credit_applied", "en", { amount: "50.00 EUR" });
      });
    });

    describe("custom translations", () => {
      it("should translate custom error key", () => {
        const sm = createServiceMessages("en");
        sm.custom("custom.error.key", { customParam: "value" });
        expect(mockTranslateError).toHaveBeenCalledWith("custom.error.key", "en", { customParam: "value" });
      });

      it("should translate custom success key", () => {
        const sm = createServiceMessages("en");
        sm.customSuccess("custom.success.key", { data: "info" });
        expect(mockTranslateSuccess).toHaveBeenCalledWith("custom.success.key", "en", { data: "info" });
      });
    });

    describe("language handling", () => {
      it("should use English by default", () => {
        const sm = createServiceMessages();
        sm.server.internalError();
        expect(mockTranslateError).toHaveBeenCalledWith("server.internal_error", "en", undefined);
      });

      it("should use German when specified", () => {
        const sm = createServiceMessages("de");
        sm.server.internalError();
        expect(mockTranslateError).toHaveBeenCalledWith("server.internal_error", "de", undefined);
      });
    });
  });

  // ==========================================================================
  // serviceMessages (default instance) tests
  // ==========================================================================
  describe("serviceMessages (default instance)", () => {
    it("should be a pre-created instance with English language", () => {
      serviceMessages.server.internalError();
      expect(mockTranslateError).toHaveBeenCalledWith("server.internal_error", "en", undefined);
    });

    it("should provide all message categories", () => {
      expect(serviceMessages.server).toBeDefined();
      expect(serviceMessages.auth).toBeDefined();
      expect(serviceMessages.validation).toBeDefined();
      expect(serviceMessages.file).toBeDefined();
      expect(serviceMessages.document).toBeDefined();
      expect(serviceMessages.booking).toBeDefined();
      expect(serviceMessages.license).toBeDefined();
      expect(serviceMessages.role).toBeDefined();
      expect(serviceMessages.twoFactor).toBeDefined();
      expect(serviceMessages.instructor).toBeDefined();
      expect(serviceMessages.payment).toBeDefined();
      expect(serviceMessages.custom).toBeDefined();
      expect(serviceMessages.customSuccess).toBeDefined();
    });
  });
});
