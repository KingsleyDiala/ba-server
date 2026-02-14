import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../../helpers/app-error.mock.js";
import {
  ComplianceDocumentType,
  ComplianceDocumentStatus,
  LicenseVerificationStatus,
  CreditRuleType,
  TrainingHoursType,
} from "@prisma/client";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
    license: {
      noAgeRestrictions: () => "No age restrictions",
      ageRequirementNotMet: (required: number, current: number) =>
        `Age requirement not met: ${required} required, ${current} current`,
      noPrerequisitesRequired: () => "No prerequisites required",
      missingPrerequisites: (classes: string) => `Missing prerequisites: ${classes}`,
      missingOrExpiredDocuments: (docs: string) => `Missing or expired documents: ${docs}`,
      classNotFound: () => "License class not found",
      prerequisiteCheckSkipped: (msg: string) => `Prerequisite check skipped: ${msg}`,
      pendingLicenseVerification: (classes: string) => `Pending license verification: ${classes}`,
      rejectedLicenseVerification: (classes: string) => `Rejected license verification: ${classes}`,
      examAgeNotMet: (required: number, current: number) =>
        `Exam age not met: ${required} required, ${current} current`,
      duplicateExamBooking: (type: string, cls: string, date: string) =>
        `Duplicate ${type} exam for ${cls} on ${date}`,
      examAlreadyPassed: (type: string, cls: string, date: string) =>
        `${type} exam for ${cls} already passed on ${date}`,
      noLicenseApplication: () => "No license application found",
      applicationNotApproved: (status: string) => `Application status: ${status}`,
      applicationExpired: (date: string) => `Application expired on ${date}`,
      trainingNotCompleted: (info: string) => `Training not completed: ${info}`,
      theoryExamRequired: () => "Theory exam must be passed first",
      documentsNotSigned: (docs: string) => `Documents not signed: ${docs}`,
      bf17Eligible: () => "BF17 eligible",
      trainingCreditsApply: (info: string) => `Training credits apply: ${info}`,
    },
  },
  createServiceMessages: () => ({
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
    license: {
      noAgeRestrictions: () => "No age restrictions",
      ageRequirementNotMet: (required: number, current: number) =>
        `Age requirement not met: ${required} required, ${current} current`,
      noPrerequisitesRequired: () => "No prerequisites required",
      missingPrerequisites: (classes: string) => `Missing prerequisites: ${classes}`,
      missingOrExpiredDocuments: (docs: string) => `Missing or expired documents: ${docs}`,
      classNotFound: () => "License class not found",
      prerequisiteCheckSkipped: (msg: string) => `Prerequisite check skipped: ${msg}`,
      pendingLicenseVerification: (classes: string) => `Pending license verification: ${classes}`,
      rejectedLicenseVerification: (classes: string) => `Rejected license verification: ${classes}`,
      examAgeNotMet: (required: number, current: number) =>
        `Exam age not met: ${required} required, ${current} current`,
      duplicateExamBooking: (type: string, cls: string, date: string) =>
        `Duplicate ${type} exam for ${cls} on ${date}`,
      examAlreadyPassed: (type: string, cls: string, date: string) =>
        `${type} exam for ${cls} already passed on ${date}`,
      noLicenseApplication: () => "No license application found",
      applicationNotApproved: (status: string) => `Application status: ${status}`,
      applicationExpired: (date: string) => `Application expired on ${date}`,
      trainingNotCompleted: (info: string) => `Training not completed: ${info}`,
      theoryExamRequired: () => "Theory exam must be passed first",
      documentsNotSigned: (docs: string) => `Documents not signed: ${docs}`,
      bf17Eligible: () => "BF17 eligible",
      trainingCreditsApply: (info: string) => `Training credits apply: ${info}`,
    },
  }),
}));

// Mock enum localization
jest.unstable_mockModule("@/utils/enum-localization.js", () => ({
  __esModule: true,
  localizeComplianceDocumentType: (type: string, lang: string) => `${type}_${lang}`,
  localizeTrainingHoursType: (type: string, lang: string) => `${type}_${lang}`,
  localizeComplianceDocumentTypes: (types: string[], lang: string) =>
    types.map(t => `${t}_${lang}`),
  localizeDocumentType: (type: string, lang: string) => `${type}_${lang}`,
  normalizeLanguage: (lang?: string) => (lang === "de" ? "de" : "en"),
}));

// Mock format date
jest.unstable_mockModule("@/utils/format-date.js", () => ({
  __esModule: true,
  formatDate: (date: Date | string | null) => (date ? new Date(date).toISOString() : ""),
}));

// Mock prisma
const mockPrisma = {
  student: {
    findUnique: jest.fn(),
  },
  class: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
  },
  licensePrerequisite: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
  studentExistingLicense: {
    findMany: jest.fn(),
  },
  trainingProgress: {
    findMany: jest.fn(),
  },
  trainingHours: {
    findMany: jest.fn(),
  },
  licenseCreditRule: {
    findMany: jest.fn(),
  },
  studentComplianceDocument: {
    findMany: jest.fn(),
  },
  studentExam: {
    findFirst: jest.fn(),
  },
  licenseApplication: {
    findFirst: jest.fn(),
  },
  studentDocument: {
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("License Validation Service", () => {
  let validateStudentAge: typeof import("../../../../../src/services/db/fahrschule/licenseValidationService.js").validateStudentAge;
  let validatePrerequisites: typeof import("../../../../../src/services/db/fahrschule/licenseValidationService.js").validatePrerequisites;
  let calculateCreditReductions: typeof import("../../../../../src/services/db/fahrschule/licenseValidationService.js").calculateCreditReductions;
  let validateComplianceDocuments: typeof import("../../../../../src/services/db/fahrschule/licenseValidationService.js").validateComplianceDocuments;
  let performFullValidation: typeof import("../../../../../src/services/db/fahrschule/licenseValidationService.js").performFullValidation;
  let validatePreRegistrationEligibility: typeof import("../../../../../src/services/db/fahrschule/licenseValidationService.js").validatePreRegistrationEligibility;
  let checkExamEligibility: typeof import("../../../../../src/services/db/fahrschule/licenseValidationService.js").checkExamEligibility;

  // Helper to create birthday for specific age
  const getBirthdayForAge = (age: number): Date => {
    const date = new Date();
    date.setFullYear(date.getFullYear() - age);
    return date;
  };

  beforeAll(async () => {
    const module = await import(
      "../../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    validateStudentAge = module.validateStudentAge;
    validatePrerequisites = module.validatePrerequisites;
    calculateCreditReductions = module.calculateCreditReductions;
    validateComplianceDocuments = module.validateComplianceDocuments;
    performFullValidation = module.performFullValidation;
    validatePreRegistrationEligibility = module.validatePreRegistrationEligibility;
    checkExamEligibility = module.checkExamEligibility;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("validateStudentAge", () => {
    it("should validate age for student meeting requirements", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        birthday: getBirthdayForAge(18),
        first_name: "Max",
        last_name: "Mustermann",
      });
      mockPrisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 17,
        exam_min_age: 18,
        allows_bf17: true,
      });

      const result = await validateStudentAge("student-123", "class-B");

      expect(result.isValid).toBe(true);
      expect(result.canStartTraining).toBe(true);
      expect(result.canTakeExam).toBe(true);
      expect(result.studentAge).toBe(18);
    });

    it("should return invalid for student too young", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        birthday: getBirthdayForAge(15),
        first_name: "Max",
        last_name: "Mustermann",
      });
      mockPrisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 17,
        exam_min_age: 18,
        allows_bf17: true,
      });

      const result = await validateStudentAge("student-123", "class-B");

      expect(result.isValid).toBe(false);
      expect(result.canStartTraining).toBe(false);
      expect(result.studentAge).toBe(15);
    });

    it("should throw error when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(validateStudentAge("non-existent", "class-B")).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should allow training without prerequisites (no age restrictions)", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        birthday: getBirthdayForAge(20),
      });
      mockPrisma.licensePrerequisite.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);

      const result = await validateStudentAge("student-123", "class-B");

      expect(result.isValid).toBe(true);
      expect(result.minAgeToStart).toBe(0);
    });

    it("should indicate BF17 eligibility", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        birthday: getBirthdayForAge(17),
      });
      mockPrisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 17,
        exam_min_age: 18,
        allows_bf17: true,
      });

      const result = await validateStudentAge("student-123", "class-B");

      expect(result.allowsBf17).toBe(true);
      expect(result.canStartTraining).toBe(true);
      expect(result.canTakeExam).toBe(false);
    });
  });

  describe("validatePrerequisites", () => {
    it("should return valid when no prerequisites required", async () => {
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([]);

      const result = await validatePrerequisites("student-123", "class-B");

      expect(result.isValid).toBe(true);
      expect(result.missingPrerequisites).toHaveLength(0);
    });

    it("should validate satisfied prerequisites", async () => {
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          target_class_id: "class-A",
          required_class_id: "class-A2",
          required_class: { id: "class-A2", name: "Klasse A2" },
          min_months_held: null,
        },
      ]);
      mockPrisma.studentExistingLicense.findMany
        .mockResolvedValueOnce([
          // Verified licenses
          {
            class_id: "class-A2",
            status: LicenseVerificationStatus.VERIFIED,
            class: { id: "class-A2", name: "Klasse A2" },
            issue_date: new Date(),
          },
        ])
        .mockResolvedValueOnce([]) // Pending licenses
        .mockResolvedValueOnce([]); // Rejected licenses
      mockPrisma.trainingProgress.findMany.mockResolvedValue([]);

      const result = await validatePrerequisites("student-123", "class-A");

      expect(result.isValid).toBe(true);
      expect(result.satisfiedPrerequisites).toHaveLength(1);
    });

    it("should detect missing prerequisites", async () => {
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          target_class_id: "class-A",
          required_class_id: "class-A2",
          required_class: { id: "class-A2", name: "Klasse A2" },
          min_months_held: null,
        },
      ]);
      mockPrisma.studentExistingLicense.findMany
        .mockResolvedValueOnce([]) // No verified licenses
        .mockResolvedValueOnce([]) // No pending licenses
        .mockResolvedValueOnce([]); // No rejected licenses
      mockPrisma.trainingProgress.findMany.mockResolvedValue([]);

      const result = await validatePrerequisites("student-123", "class-A");

      expect(result.isValid).toBe(false);
      expect(result.missingPrerequisites).toHaveLength(1);
      expect(result.missingPrerequisites[0].className).toBe("Klasse A2");
    });

    it("should check minimum holding period", async () => {
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          target_class_id: "class-A",
          required_class_id: "class-A2",
          required_class: { id: "class-A2", name: "Klasse A2" },
          min_months_held: 24, // Requires 24 months
        },
      ]);
      mockPrisma.studentExistingLicense.findMany
        .mockResolvedValueOnce([
          {
            class_id: "class-A2",
            status: LicenseVerificationStatus.VERIFIED,
            class: { id: "class-A2", name: "Klasse A2" },
            issue_date: sixMonthsAgo, // Only held for 6 months
          },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      mockPrisma.trainingProgress.findMany.mockResolvedValue([]);

      const result = await validatePrerequisites("student-123", "class-A");

      expect(result.isValid).toBe(false);
      expect(result.missingPrerequisites[0].minMonthsHeld).toBe(24);
      expect(result.missingPrerequisites[0].currentMonthsHeld).toBeLessThan(24);
    });

    it("should identify pending license verifications", async () => {
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          target_class_id: "class-A",
          required_class_id: "class-A2",
          required_class: { id: "class-A2", name: "Klasse A2" },
        },
      ]);
      mockPrisma.studentExistingLicense.findMany
        .mockResolvedValueOnce([]) // No verified
        .mockResolvedValueOnce([
          {
            class_id: "class-A2",
            status: LicenseVerificationStatus.PENDING,
            class: { id: "class-A2", name: "Klasse A2" },
          },
        ]) // Pending
        .mockResolvedValueOnce([]); // No rejected
      mockPrisma.trainingProgress.findMany.mockResolvedValue([]);

      const result = await validatePrerequisites("student-123", "class-A");

      expect(result.pendingPrerequisites).toHaveLength(1);
      expect(result.pendingPrerequisites[0].className).toBe("Klasse A2");
    });
  });

  describe("calculateCreditReductions", () => {
    it("should return empty array when no training hours defined", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await calculateCreditReductions("student-123", "class-B");

      expect(result).toEqual([]);
    });

    it("should calculate percentage credit reduction", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 30 },
      ]);
      mockPrisma.studentExistingLicense.findMany.mockResolvedValue([
        { class_id: "class-A1", issue_date: new Date() },
      ]);
      mockPrisma.licenseCreditRule.findMany.mockResolvedValue([
        {
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.REDUCE_PERCENT,
          credit_value: 50, // 50% reduction
          source_class_id: "class-A1",
          source_class: { name: "Klasse A1" },
          min_months_held: null,
        },
      ]);

      const result = await calculateCreditReductions("student-123", "class-A2");

      expect(result).toHaveLength(1);
      expect(result[0].originalHours).toBe(30);
      expect(result[0].creditApplied).toBe(15); // 50% of 30
      expect(result[0].finalHours).toBe(15);
    });

    it("should calculate fixed hours credit reduction", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([
        { type: TrainingHoursType.THEORY, mandatory_hours: 14 },
      ]);
      mockPrisma.studentExistingLicense.findMany.mockResolvedValue([
        { class_id: "class-B", issue_date: new Date() },
      ]);
      mockPrisma.licenseCreditRule.findMany.mockResolvedValue([
        {
          training_type: TrainingHoursType.THEORY,
          credit_type: CreditRuleType.REDUCE_HOURS,
          credit_value: 6, // 6 hours reduction
          source_class_id: "class-B",
          source_class: { name: "Klasse B" },
          min_months_held: null,
        },
      ]);

      const result = await calculateCreditReductions("student-123", "class-BE");

      expect(result[0].creditApplied).toBe(6);
      expect(result[0].finalHours).toBe(8);
    });

    it("should waive training hours completely", async () => {
      mockPrisma.trainingHours.findMany.mockResolvedValue([
        { type: TrainingHoursType.THEORY, mandatory_hours: 12 },
      ]);
      mockPrisma.studentExistingLicense.findMany.mockResolvedValue([
        { class_id: "class-B", issue_date: new Date() },
      ]);
      mockPrisma.licenseCreditRule.findMany.mockResolvedValue([
        {
          training_type: TrainingHoursType.THEORY,
          credit_type: CreditRuleType.WAIVE,
          credit_value: 0,
          source_class_id: "class-B",
          source_class: { name: "Klasse B" },
          min_months_held: null,
        },
      ]);

      const result = await calculateCreditReductions("student-123", "class-BE");

      expect(result[0].creditApplied).toBe(12);
      expect(result[0].finalHours).toBe(0);
    });
  });

  describe("validateComplianceDocuments", () => {
    it("should validate all required documents present and verified", async () => {
      mockPrisma.class.findUnique.mockResolvedValue({ name: "B" });
      mockPrisma.studentComplianceDocument.findMany.mockResolvedValue([
        {
          document_type: ComplianceDocumentType.FIRST_AID,
          status: ComplianceDocumentStatus.VERIFIED,
          expiry_date: null,
        },
        {
          document_type: ComplianceDocumentType.EYE_TEST_GROUP1,
          status: ComplianceDocumentStatus.VERIFIED,
          expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // Future
        },
        {
          document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
          status: ComplianceDocumentStatus.VERIFIED,
          expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        },
      ]);

      const result = await validateComplianceDocuments("student-123", "class-B");

      expect(result.isValid).toBe(true);
      expect(result.missingDocuments).toHaveLength(0);
    });

    it("should detect missing documents", async () => {
      mockPrisma.class.findUnique.mockResolvedValue({ name: "B" });
      mockPrisma.studentComplianceDocument.findMany.mockResolvedValue([
        {
          document_type: ComplianceDocumentType.FIRST_AID,
          status: ComplianceDocumentStatus.VERIFIED,
        },
        // Missing EYE_TEST_GROUP1 and BIOMETRIC_PHOTO
      ]);

      const result = await validateComplianceDocuments("student-123", "class-B");

      expect(result.isValid).toBe(false);
      expect(result.missingDocuments).toContain(ComplianceDocumentType.EYE_TEST_GROUP1);
      expect(result.missingDocuments).toContain(ComplianceDocumentType.BIOMETRIC_PHOTO);
    });

    it("should detect expired documents", async () => {
      mockPrisma.class.findUnique.mockResolvedValue({ name: "B" });
      mockPrisma.studentComplianceDocument.findMany.mockResolvedValue([
        {
          document_type: ComplianceDocumentType.FIRST_AID,
          status: ComplianceDocumentStatus.VERIFIED,
          expiry_date: null,
        },
        {
          document_type: ComplianceDocumentType.EYE_TEST_GROUP1,
          status: ComplianceDocumentStatus.VERIFIED,
          expiry_date: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000), // Past - expired
        },
        {
          document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
          status: ComplianceDocumentStatus.VERIFIED,
          expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        },
      ]);

      const result = await validateComplianceDocuments("student-123", "class-B");

      expect(result.isValid).toBe(false);
      expect(result.expiredDocuments).toContain(ComplianceDocumentType.EYE_TEST_GROUP1);
    });

    it("should require Group 2 eye test for professional classes", async () => {
      mockPrisma.class.findUnique.mockResolvedValue({ name: "C" }); // Professional class
      mockPrisma.studentComplianceDocument.findMany.mockResolvedValue([]);

      const result = await validateComplianceDocuments("student-123", "class-C");

      expect(result.missingDocuments).toContain(ComplianceDocumentType.EYE_TEST_GROUP2);
      expect(result.missingDocuments).toContain(ComplianceDocumentType.MEDICAL_EXAM);
    });

    it("should throw error when class not found", async () => {
      mockPrisma.class.findUnique.mockResolvedValue(null);

      await expect(validateComplianceDocuments("student-123", "invalid")).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });
  });

  describe("performFullValidation", () => {
    it("should perform all validations and return combined result", async () => {
      // Mock age validation
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        birthday: getBirthdayForAge(18),
      });
      mockPrisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 17,
        exam_min_age: 18,
        allows_bf17: true,
      });

      // Mock prerequisites
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([]);

      // Mock compliance documents
      mockPrisma.class.findUnique.mockResolvedValue({ name: "B" });
      mockPrisma.studentComplianceDocument.findMany.mockResolvedValue([
        {
          document_type: ComplianceDocumentType.FIRST_AID,
          status: ComplianceDocumentStatus.VERIFIED,
        },
        {
          document_type: ComplianceDocumentType.EYE_TEST_GROUP1,
          status: ComplianceDocumentStatus.VERIFIED,
        },
        {
          document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
          status: ComplianceDocumentStatus.VERIFIED,
        },
      ]);

      // Mock credit calculations
      mockPrisma.trainingHours.findMany.mockResolvedValue([]);
      mockPrisma.studentExistingLicense.findMany.mockResolvedValue([]);
      mockPrisma.licenseCreditRule.findMany.mockResolvedValue([]);

      const result = await performFullValidation("student-123", "class-B");

      expect(result.isValid).toBe(true);
      expect(result.canStartTraining).toBe(true);
      expect(result.canTakeExam).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("should collect errors when validations fail", async () => {
      // Student too young
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        birthday: getBirthdayForAge(15),
      });
      mockPrisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 17,
        exam_min_age: 18,
        allows_bf17: false,
      });

      // Missing prerequisites
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          target_class_id: "class-B",
          required_class_id: "class-A",
          required_class: { id: "class-A", name: "Klasse A" },
        },
      ]);
      mockPrisma.studentExistingLicense.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      mockPrisma.trainingProgress.findMany.mockResolvedValue([]);

      // Missing documents
      mockPrisma.class.findUnique.mockResolvedValue({ name: "B" });
      mockPrisma.studentComplianceDocument.findMany.mockResolvedValue([]);

      // No credits
      mockPrisma.trainingHours.findMany.mockResolvedValue([]);
      mockPrisma.licenseCreditRule.findMany.mockResolvedValue([]);

      const result = await performFullValidation("student-123", "class-B");

      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.canStartTraining).toBe(false);
    });
  });

  describe("validatePreRegistrationEligibility", () => {
    it("should validate eligibility based on birthday and classes", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          target_class_id: "class-B",
          required_class_id: null,
          min_age: 17,
          exam_min_age: 18,
          allows_bf17: true,
        },
      ]);
      mockPrisma.licenseCreditRule.findMany.mockResolvedValue([]);
      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await validatePreRegistrationEligibility(
        getBirthdayForAge(18).toISOString(),
        ["class-B"],
        []
      );

      expect(result.eligible).toBe(true);
      expect(result.classes[0].canStartTraining).toBe(true);
      expect(result.classes[0].canTakeExam).toBe(true);
    });

    it("should detect ineligible age", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          target_class_id: "class-B",
          required_class_id: null,
          min_age: 17,
          exam_min_age: 18,
          allows_bf17: false,
        },
      ]);
      mockPrisma.licenseCreditRule.findMany.mockResolvedValue([]);
      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await validatePreRegistrationEligibility(
        getBirthdayForAge(15).toISOString(),
        ["class-B"],
        []
      );

      expect(result.eligible).toBe(false);
      expect(result.classes[0].canStartTraining).toBe(false);
    });

    it("should calculate credits from existing licenses", async () => {
      mockPrisma.class.findMany.mockResolvedValue([{ id: "class-A2", name: "Klasse A2" }]);
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([]);
      mockPrisma.licenseCreditRule.findMany.mockResolvedValue([
        {
          source_class_id: "class-A1",
          target_class_id: "class-A2",
          training_type: TrainingHoursType.PRACTICAL,
          credit_type: CreditRuleType.REDUCE_HOURS,
          credit_value: 5,
          source_class: { id: "class-A1", name: "Klasse A1" },
        },
      ]);
      mockPrisma.trainingHours.findMany.mockResolvedValue([
        { type: TrainingHoursType.PRACTICAL, mandatory_hours: 10 },
      ]);

      const result = await validatePreRegistrationEligibility(
        getBirthdayForAge(20).toISOString(),
        ["class-A2"],
        [{ class_id: "class-A1", issue_date: "2023-01-01" }]
      );

      expect(result.classes[0].creditReductions).toHaveLength(1);
      expect(result.classes[0].creditReductions[0].creditedHours).toBe(5);
    });
  });

  describe("checkExamEligibility", () => {
    it("should allow exam booking when all requirements met", async () => {
      // Class info
      mockPrisma.class.findUnique.mockResolvedValue({ id: "class-B", name: "Klasse B" });

      // Age check
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        birthday: getBirthdayForAge(18),
      });
      mockPrisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 17,
        exam_min_age: 18,
        allows_bf17: true,
      });

      // Compliance documents
      mockPrisma.studentComplianceDocument.findMany.mockResolvedValue([
        { document_type: ComplianceDocumentType.FIRST_AID, status: ComplianceDocumentStatus.VERIFIED },
        { document_type: ComplianceDocumentType.EYE_TEST_GROUP1, status: ComplianceDocumentStatus.VERIFIED },
        { document_type: ComplianceDocumentType.BIOMETRIC_PHOTO, status: ComplianceDocumentStatus.VERIFIED },
      ]);

      // Prerequisites
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([]);
      mockPrisma.studentExistingLicense.findMany.mockResolvedValue([]);
      mockPrisma.trainingProgress.findMany.mockResolvedValue([
        { type: TrainingHoursType.THEORY, status: "COMPLETED", completed_hours: 14, mandatory_hours: 14 },
      ]);

      // No duplicate exams
      mockPrisma.studentExam.findFirst.mockResolvedValue(null);

      // Approved application
      mockPrisma.licenseApplication.findFirst.mockResolvedValue({
        status: "APPROVED",
        expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      });

      // Documents signed
      mockPrisma.studentDocument.findMany.mockResolvedValue([]);

      const result = await checkExamEligibility("student-123", "class-B", "THEORY");

      expect(result.canBook).toBe(true);
      expect(result.reasons).toHaveLength(0);
    });

    it("should prevent duplicate exam booking", async () => {
      mockPrisma.class.findUnique.mockResolvedValue({ id: "class-B", name: "Klasse B" });
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        birthday: getBirthdayForAge(18),
      });
      mockPrisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 17,
        exam_min_age: 18,
        allows_bf17: true,
      });
      mockPrisma.studentComplianceDocument.findMany.mockResolvedValue([
        { document_type: ComplianceDocumentType.FIRST_AID, status: ComplianceDocumentStatus.VERIFIED },
        { document_type: ComplianceDocumentType.EYE_TEST_GROUP1, status: ComplianceDocumentStatus.VERIFIED },
        { document_type: ComplianceDocumentType.BIOMETRIC_PHOTO, status: ComplianceDocumentStatus.VERIFIED },
      ]);
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([]);
      mockPrisma.studentExistingLicense.findMany.mockResolvedValue([]);
      mockPrisma.trainingProgress.findMany.mockResolvedValue([]);

      // Existing pending exam
      mockPrisma.studentExam.findFirst.mockResolvedValue({
        id: "exam-123",
        scheduled_date: new Date(),
      });

      mockPrisma.licenseApplication.findFirst.mockResolvedValue({ status: "APPROVED" });
      mockPrisma.studentDocument.findMany.mockResolvedValue([]);

      const result = await checkExamEligibility("student-123", "class-B", "THEORY");

      expect(result.canBook).toBe(false);
      expect(result.checks.duplicateCheck.passed).toBe(false);
    });

    it("should require theory exam for practical exam", async () => {
      mockPrisma.class.findUnique.mockResolvedValue({ id: "class-B", name: "Klasse B" });
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        birthday: getBirthdayForAge(18),
      });
      mockPrisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 17,
        exam_min_age: 18,
        allows_bf17: true,
      });
      mockPrisma.studentComplianceDocument.findMany.mockResolvedValue([
        { document_type: ComplianceDocumentType.FIRST_AID, status: ComplianceDocumentStatus.VERIFIED },
        { document_type: ComplianceDocumentType.EYE_TEST_GROUP1, status: ComplianceDocumentStatus.VERIFIED },
        { document_type: ComplianceDocumentType.BIOMETRIC_PHOTO, status: ComplianceDocumentStatus.VERIFIED },
      ]);
      mockPrisma.licensePrerequisite.findMany.mockResolvedValue([]);
      mockPrisma.studentExistingLicense.findMany.mockResolvedValue([]);
      mockPrisma.trainingProgress.findMany.mockResolvedValue([
        { type: TrainingHoursType.PRACTICAL, status: "COMPLETED", completed_hours: 30, mandatory_hours: 30 },
      ]);

      // No pending exam
      mockPrisma.studentExam.findFirst.mockResolvedValue(null);

      mockPrisma.licenseApplication.findFirst.mockResolvedValue({ status: "APPROVED" });
      mockPrisma.studentDocument.findMany.mockResolvedValue([]);

      const result = await checkExamEligibility("student-123", "class-B", "PRACTICAL");

      expect(result.canBook).toBe(false);
      expect(result.checks.trainingProgressCheck.passed).toBe(false);
      expect(result.checks.trainingProgressCheck.message).toContain("Theory exam");
    });
  });

  describe("German Driving School Regulations (FeV)", () => {
    describe("BF17 (Begleitetes Fahren ab 17)", () => {
      it("should identify BF17 eligibility for 17-year-old", async () => {
        mockPrisma.class.findMany.mockResolvedValue([{ id: "class-B", name: "Klasse B" }]);
        mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
          {
            target_class_id: "class-B",
            required_class_id: null,
            min_age: 17,
            exam_min_age: 18,
            allows_bf17: true,
          },
        ]);
        mockPrisma.licenseCreditRule.findMany.mockResolvedValue([]);
        mockPrisma.trainingHours.findMany.mockResolvedValue([]);

        const result = await validatePreRegistrationEligibility(
          getBirthdayForAge(17).toISOString(),
          ["class-B"],
          []
        );

        expect(result.classes[0].bf17Eligible).toBe(true);
        expect(result.classes[0].canStartTraining).toBe(true);
        expect(result.classes[0].canTakeExam).toBe(false);
      });
    });

    describe("Professional License Classes (C/D)", () => {
      it("should require Group 2 eye test and medical exam for class C", async () => {
        mockPrisma.class.findUnique.mockResolvedValue({ name: "C" });
        mockPrisma.studentComplianceDocument.findMany.mockResolvedValue([
          { document_type: ComplianceDocumentType.FIRST_AID, status: ComplianceDocumentStatus.VERIFIED },
          { document_type: ComplianceDocumentType.BIOMETRIC_PHOTO, status: ComplianceDocumentStatus.VERIFIED },
          // Missing EYE_TEST_GROUP2 and MEDICAL_EXAM
        ]);

        const result = await validateComplianceDocuments("student-123", "class-C");

        expect(result.isValid).toBe(false);
        expect(result.missingDocuments).toContain(ComplianceDocumentType.EYE_TEST_GROUP2);
        expect(result.missingDocuments).toContain(ComplianceDocumentType.MEDICAL_EXAM);
      });
    });

    describe("Motorcycle License Progression (A1 -> A2 -> A)", () => {
      it("should validate A1 as prerequisite for A2", async () => {
        mockPrisma.licensePrerequisite.findMany.mockResolvedValue([
          {
            target_class_id: "class-A2",
            required_class_id: "class-A1",
            required_class: { id: "class-A1", name: "Klasse A1" },
            min_months_held: 24, // 2 years required
          },
        ]);

        const twoYearsAgo = new Date();
        twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);

        mockPrisma.studentExistingLicense.findMany
          .mockResolvedValueOnce([
            {
              class_id: "class-A1",
              status: LicenseVerificationStatus.VERIFIED,
              class: { id: "class-A1", name: "Klasse A1" },
              issue_date: twoYearsAgo,
            },
          ])
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([]);
        mockPrisma.trainingProgress.findMany.mockResolvedValue([]);

        const result = await validatePrerequisites("student-123", "class-A2");

        expect(result.isValid).toBe(true);
        expect(result.satisfiedPrerequisites).toHaveLength(1);
      });
    });
  });
});
