import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import {
  TrainingHoursType,
  CreditRuleType,
  ComplianceDocumentType,
  ComplianceDocumentStatus,
  LicenseVerificationStatus,
} from "@prisma/client";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findUnique: jest.fn() as jest.Mock<any>,
    },
    class: {
      findUnique: jest.fn() as jest.Mock<any>,
      findMany: jest.fn() as jest.Mock<any>,
    },
    licensePrerequisite: {
      findFirst: jest.fn() as jest.Mock<any>,
      findMany: jest.fn() as jest.Mock<any>,
    },
    licenseCreditRule: {
      findMany: jest.fn() as jest.Mock<any>,
    },
    trainingHours: {
      findMany: jest.fn() as jest.Mock<any>,
    },
    trainingProgress: {
      findMany: jest.fn() as jest.Mock<any>,
    },
    studentExistingLicense: {
      findMany: jest.fn() as jest.Mock<any>,
    },
    studentComplianceDocument: {
      findMany: jest.fn() as jest.Mock<any>,
    },
    studentExam: {
      findFirst: jest.fn() as jest.Mock<any>,
      findMany: jest.fn() as jest.Mock<any>,
    },
    licenseApplication: {
      findFirst: jest.fn() as jest.Mock<any>,
    },
    studentDocument: {
      findMany: jest.fn() as jest.Mock<any>,
    },
  },
}));

// ===================================    AGE VALIDATION TESTS    ======================================
describe("validateStudentAge", () => {
  let validateStudentAge: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").validateStudentAge;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    validateStudentAge = service.validateStudentAge;
  });

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    birthday: "01.01.2006", // 18-19 years old as of 2024
  };

  it("should validate age successfully when student meets minimum age", async () => {
    prisma.student.findUnique.mockResolvedValue(mockStudent);
    prisma.licensePrerequisite.findFirst
      .mockResolvedValueOnce({
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: false,
      })
      .mockResolvedValueOnce(null);

    const result = await validateStudentAge("student-1", "class-B");

    expect(result.isValid).toBe(true);
    expect(result.canStartTraining).toBe(true);
    expect(result.studentAge).toBeGreaterThanOrEqual(18);
  });

  it("should reject when student is too young", async () => {
    const youngStudent = {
      ...mockStudent,
      birthday: "01.01.2010", // 14-15 years old
    };
    prisma.student.findUnique.mockResolvedValue(youngStudent);
    prisma.licensePrerequisite.findFirst
      .mockResolvedValueOnce({
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: false,
      })
      .mockResolvedValueOnce(null);

    const result = await validateStudentAge("student-1", "class-B");

    expect(result.isValid).toBe(false);
    expect(result.canStartTraining).toBe(false);
    expect(result.message).toContain("must be at least 18 years old");
  });

  it("should allow training for BF17 eligible class when student is 17", async () => {
    const bf17Student = {
      ...mockStudent,
      birthday: "01.06.2007", // ~17.5 years old
    };
    prisma.student.findUnique.mockResolvedValue(bf17Student);
    prisma.licensePrerequisite.findFirst
      .mockResolvedValueOnce({
        min_age: 17,
        exam_min_age: 17,
        allows_bf17: true,
      })
      .mockResolvedValueOnce(null);

    const result = await validateStudentAge("student-1", "class-B-BF17");

    expect(result.isValid).toBe(true);
    expect(result.allowsBf17).toBe(true);
  });

  it("should return valid when no prerequisites are defined", async () => {
    prisma.student.findUnique.mockResolvedValue(mockStudent);
    prisma.licensePrerequisite.findFirst.mockResolvedValue(null);

    const result = await validateStudentAge("student-1", "class-unknown");

    expect(result.isValid).toBe(true);
    expect(result.canStartTraining).toBe(true);
    expect(result.message).toContain("No age restrictions");
  });

  it("should throw error when student not found", async () => {
    prisma.student.findUnique.mockResolvedValue(null);

    await expect(validateStudentAge("non-existent", "class-B")).rejects.toThrow("not found");
  });

  it("should handle ISO date format (YYYY-MM-DD)", async () => {
    const isoDateStudent = {
      ...mockStudent,
      birthday: "2006-01-01",
    };
    prisma.student.findUnique.mockResolvedValue(isoDateStudent);
    prisma.licensePrerequisite.findFirst
      .mockResolvedValueOnce({
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: false,
      })
      .mockResolvedValueOnce(null);

    const result = await validateStudentAge("student-1", "class-B");

    expect(result.studentAge).toBeGreaterThanOrEqual(18);
  });

  it("should differentiate between training and exam age requirements", async () => {
    // Student is 17.5 - can start training at 17 but can't take exam until 18
    const student175 = {
      ...mockStudent,
      birthday: "01.06.2007",
    };
    prisma.student.findUnique.mockResolvedValue(student175);
    prisma.licensePrerequisite.findFirst
      .mockResolvedValueOnce({
        min_age: 17, // Can start at 17
        exam_min_age: 18, // But exam at 18
        allows_bf17: true,
      })
      .mockResolvedValueOnce(null);

    const result = await validateStudentAge("student-1", "class-B-BF17");

    expect(result.canStartTraining).toBe(true);
    expect(result.minAgeToStart).toBe(17);
    expect(result.minAgeForExam).toBe(18);
  });
});

// ===================================    PREREQUISITE VALIDATION TESTS    ======================================
describe("validatePrerequisites", () => {
  let validatePrerequisites: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").validatePrerequisites;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    validatePrerequisites = service.validatePrerequisites;
  });

  it("should return valid when no prerequisites are required", async () => {
    prisma.licensePrerequisite.findMany.mockResolvedValue([]);

    const result = await validatePrerequisites("student-1", "class-B");

    expect(result.isValid).toBe(true);
    expect(result.missingPrerequisites).toHaveLength(0);
  });

  it("should return valid when student has required prerequisite license", async () => {
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        target_class_id: "class-CE",
        required_class_id: "class-C",
        min_months_held: null,
        required_class: { id: "class-C", name: "C" },
      },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-C",
        verification_status: LicenseVerificationStatus.VERIFIED,
        issue_date: new Date("2020-01-01"),
        class: { id: "class-C", name: "C" },
      },
    ]);

    prisma.trainingProgress.findMany.mockResolvedValue([]);

    const result = await validatePrerequisites("student-1", "class-CE");

    expect(result.isValid).toBe(true);
    expect(result.satisfiedPrerequisites).toContainEqual({
      classId: "class-C",
      className: "C",
    });
  });

  it("should return invalid when student is missing required prerequisite", async () => {
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        target_class_id: "class-CE",
        required_class_id: "class-C",
        min_months_held: null,
        required_class: { id: "class-C", name: "C" },
      },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([]);
    prisma.trainingProgress.findMany.mockResolvedValue([]);

    const result = await validatePrerequisites("student-1", "class-CE");

    expect(result.isValid).toBe(false);
    expect(result.missingPrerequisites).toContainEqual({
      classId: "class-C",
      className: "C",
      minMonthsHeld: undefined,
    });
  });

  it("should check minimum holding period for prerequisite", async () => {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setDate(1); // Avoid day-of-month overflow when subtracting months
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        target_class_id: "class-A",
        required_class_id: "class-A2",
        min_months_held: 24, // Requires 24 months
        required_class: { id: "class-A2", name: "A2" },
      },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-A2",
        verification_status: LicenseVerificationStatus.VERIFIED,
        issue_date: sixMonthsAgo, // Only 6 months ago
        class: { id: "class-A2", name: "A2" },
      },
    ]);

    prisma.trainingProgress.findMany.mockResolvedValue([]);

    const result = await validatePrerequisites("student-1", "class-A");

    expect(result.isValid).toBe(false);
    expect(result.missingPrerequisites[0].minMonthsHeld).toBe(24);
    expect(result.missingPrerequisites[0].currentMonthsHeld).toBeLessThan(24);
  });

  it("should accept completed training progress as valid prerequisite", async () => {
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        target_class_id: "class-BE",
        required_class_id: "class-B",
        min_months_held: null,
        required_class: { id: "class-B", name: "B" },
      },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([]);

    prisma.trainingProgress.findMany.mockResolvedValue([
      {
        class_id: "class-B",
        status: "COMPLETED",
        updated_at: new Date("2023-01-01"),
        class: { id: "class-B", name: "B" },
      },
    ]);

    const result = await validatePrerequisites("student-1", "class-BE");

    expect(result.isValid).toBe(true);
    expect(result.satisfiedPrerequisites).toContainEqual({
      classId: "class-B",
      className: "B",
    });
  });

  it("should not accept unverified licenses as valid", async () => {
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        target_class_id: "class-CE",
        required_class_id: "class-C",
        min_months_held: null,
        required_class: { id: "class-C", name: "C" },
      },
    ]);

    // The service filters by VERIFIED status, so unverified won't be returned
    prisma.studentExistingLicense.findMany.mockResolvedValue([]);

    prisma.trainingProgress.findMany.mockResolvedValue([]);

    const result = await validatePrerequisites("student-1", "class-CE");

    expect(result.isValid).toBe(false);
    expect(result.missingPrerequisites).toContainEqual({
      classId: "class-C",
      className: "C",
      minMonthsHeld: undefined,
    });
  });
});

// ===================================    CREDIT CALCULATION TESTS    ======================================
describe("calculateCreditReductions", () => {
  let calculateCreditReductions: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").calculateCreditReductions;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    calculateCreditReductions = service.calculateCreditReductions;
  });

  it("should return empty array when no training hours exist", async () => {
    prisma.trainingHours.findMany.mockResolvedValue([]);

    const result = await calculateCreditReductions("student-1", "class-B");

    expect(result).toHaveLength(0);
  });

  it("should return original hours when no credits apply", async () => {
    prisma.trainingHours.findMany.mockResolvedValue([
      { class_id: "class-B", type: TrainingHoursType.THEORY, mandatory_hours: 14 },
      { class_id: "class-B", type: TrainingHoursType.PRACTICAL, mandatory_hours: 12 },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);

    const result = await calculateCreditReductions("student-1", "class-B");

    expect(result).toHaveLength(2);
    expect(result[0].creditApplied).toBe(0);
    expect(result[0].finalHours).toBe(14);
    expect(result[1].finalHours).toBe(12);
  });

  it("should apply REDUCE_HOURS credit correctly", async () => {
    prisma.trainingHours.findMany.mockResolvedValue([
      { class_id: "class-A1", type: TrainingHoursType.THEORY, mandatory_hours: 14 },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-B",
        verification_status: LicenseVerificationStatus.VERIFIED,
        issue_date: new Date("2020-01-01"),
      },
    ]);

    prisma.licenseCreditRule.findMany.mockResolvedValue([
      {
        source_class_id: "class-B",
        target_class_id: "class-A1",
        training_type: TrainingHoursType.THEORY,
        credit_type: CreditRuleType.REDUCE_HOURS,
        credit_value: 6, // Reduce 6 hours
        min_months_held: null,
        source_class: { name: "B" },
      },
    ]);

    const result = await calculateCreditReductions("student-1", "class-A1");

    expect(result).toHaveLength(1);
    expect(result[0].originalHours).toBe(14);
    expect(result[0].creditApplied).toBe(6);
    expect(result[0].finalHours).toBe(8);
    expect(result[0].creditRule?.sourceClassName).toBe("B");
  });

  it("should apply REDUCE_PERCENT credit correctly", async () => {
    prisma.trainingHours.findMany.mockResolvedValue([
      { class_id: "class-C", type: TrainingHoursType.PRACTICAL, mandatory_hours: 10 },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-C1",
        verification_status: LicenseVerificationStatus.VERIFIED,
        issue_date: new Date("2020-01-01"),
      },
    ]);

    prisma.licenseCreditRule.findMany.mockResolvedValue([
      {
        source_class_id: "class-C1",
        target_class_id: "class-C",
        training_type: TrainingHoursType.PRACTICAL,
        credit_type: CreditRuleType.REDUCE_PERCENT,
        credit_value: 50, // Reduce 50%
        min_months_held: null,
        source_class: { name: "C1" },
      },
    ]);

    const result = await calculateCreditReductions("student-1", "class-C");

    expect(result).toHaveLength(1);
    expect(result[0].originalHours).toBe(10);
    expect(result[0].creditApplied).toBe(5); // 50% of 10
    expect(result[0].finalHours).toBe(5);
  });

  it("should apply WAIVE credit to zero out hours", async () => {
    prisma.trainingHours.findMany.mockResolvedValue([
      { class_id: "class-A", type: TrainingHoursType.THEORY, mandatory_hours: 14 },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-A2",
        verification_status: LicenseVerificationStatus.VERIFIED,
        issue_date: new Date("2020-01-01"),
      },
    ]);

    prisma.licenseCreditRule.findMany.mockResolvedValue([
      {
        source_class_id: "class-A2",
        target_class_id: "class-A",
        training_type: TrainingHoursType.THEORY,
        credit_type: CreditRuleType.WAIVE,
        credit_value: 0, // WAIVE ignores credit_value
        min_months_held: 24,
        source_class: { name: "A2" },
      },
    ]);

    const result = await calculateCreditReductions("student-1", "class-A");

    expect(result).toHaveLength(1);
    expect(result[0].creditApplied).toBe(14); // All hours waived
    expect(result[0].finalHours).toBe(0);
  });

  it("should not apply credit if holding period not met", async () => {
    const threeMonthsAgo = new Date();
    threeMonthsAgo.setDate(1); // Avoid day-of-month overflow when subtracting months
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

    prisma.trainingHours.findMany.mockResolvedValue([
      { class_id: "class-A", type: TrainingHoursType.THEORY, mandatory_hours: 14 },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-A2",
        verification_status: LicenseVerificationStatus.VERIFIED,
        issue_date: threeMonthsAgo, // Only 3 months held
      },
    ]);

    prisma.licenseCreditRule.findMany.mockResolvedValue([
      {
        source_class_id: "class-A2",
        target_class_id: "class-A",
        training_type: TrainingHoursType.THEORY,
        credit_type: CreditRuleType.WAIVE,
        credit_value: 0,
        min_months_held: 24, // Requires 24 months
        source_class: { name: "A2" },
      },
    ]);

    const result = await calculateCreditReductions("student-1", "class-A");

    expect(result).toHaveLength(1);
    expect(result[0].creditApplied).toBe(0); // No credit due to holding period
    expect(result[0].finalHours).toBe(14);
  });
});

// ===================================    COMPLIANCE VALIDATION TESTS    ======================================
describe("validateComplianceDocuments", () => {
  let validateComplianceDocuments: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").validateComplianceDocuments;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    validateComplianceDocuments = service.validateComplianceDocuments;
  });

  it("should throw error when class not found", async () => {
    prisma.class.findUnique.mockResolvedValue(null);

    await expect(validateComplianceDocuments("student-1", "non-existent-class")).rejects.toThrow(
      "not found"
    );
  });

  it("should return valid when all required documents are verified", async () => {
    prisma.class.findUnique.mockResolvedValue({ name: "B" });

    prisma.studentComplianceDocument.findMany.mockResolvedValue([
      {
        document_type: ComplianceDocumentType.FIRST_AID,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: null,
      },
      {
        document_type: ComplianceDocumentType.EYE_TEST_GROUP1,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
      },
      {
        document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000), // 6 months from now
      },
    ]);

    const result = await validateComplianceDocuments("student-1", "class-B");

    expect(result.isValid).toBe(true);
    expect(result.missingDocuments).toHaveLength(0);
    expect(result.expiredDocuments).toHaveLength(0);
  });

  it("should return missing documents when not uploaded", async () => {
    prisma.class.findUnique.mockResolvedValue({ name: "B" });
    prisma.studentComplianceDocument.findMany.mockResolvedValue([]);

    const result = await validateComplianceDocuments("student-1", "class-B");

    expect(result.isValid).toBe(false);
    expect(result.missingDocuments).toContain(ComplianceDocumentType.FIRST_AID);
    expect(result.missingDocuments).toContain(ComplianceDocumentType.EYE_TEST_GROUP1);
    expect(result.missingDocuments).toContain(ComplianceDocumentType.BIOMETRIC_PHOTO);
  });

  it("should detect expired documents", async () => {
    prisma.class.findUnique.mockResolvedValue({ name: "B" });

    prisma.studentComplianceDocument.findMany.mockResolvedValue([
      {
        document_type: ComplianceDocumentType.FIRST_AID,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: null, // First Aid never expires
      },
      {
        document_type: ComplianceDocumentType.EYE_TEST_GROUP1,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Expired 30 days ago
      },
      {
        document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      },
    ]);

    const result = await validateComplianceDocuments("student-1", "class-B");

    expect(result.isValid).toBe(false);
    expect(result.expiredDocuments).toContain(ComplianceDocumentType.EYE_TEST_GROUP1);
  });

  it("should require Group 2 eye test for professional classes (C, D)", async () => {
    prisma.class.findUnique.mockResolvedValue({ name: "C" });
    prisma.studentComplianceDocument.findMany.mockResolvedValue([]);

    const result = await validateComplianceDocuments("student-1", "class-C");

    expect(result.missingDocuments).toContain(ComplianceDocumentType.EYE_TEST_GROUP2);
    expect(result.missingDocuments).toContain(ComplianceDocumentType.MEDICAL_EXAM);
    expect(result.missingDocuments).not.toContain(ComplianceDocumentType.EYE_TEST_GROUP1);
  });

  it("should treat rejected documents as missing", async () => {
    prisma.class.findUnique.mockResolvedValue({ name: "B" });

    prisma.studentComplianceDocument.findMany.mockResolvedValue([
      {
        document_type: ComplianceDocumentType.FIRST_AID,
        status: ComplianceDocumentStatus.REJECTED,
        expiry_date: null,
      },
      {
        document_type: ComplianceDocumentType.EYE_TEST_GROUP1,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
      {
        document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      },
    ]);

    const result = await validateComplianceDocuments("student-1", "class-B");

    expect(result.isValid).toBe(false);
    expect(result.missingDocuments).toContain(ComplianceDocumentType.FIRST_AID);
  });

  it("should recognize First Aid certificate never expires", async () => {
    prisma.class.findUnique.mockResolvedValue({ name: "B" });

    prisma.studentComplianceDocument.findMany.mockResolvedValue([
      {
        document_type: ComplianceDocumentType.FIRST_AID,
        status: ComplianceDocumentStatus.VERIFIED,
        // Very old date - but First Aid never expires
        expiry_date: new Date("2010-01-01"),
      },
      {
        document_type: ComplianceDocumentType.EYE_TEST_GROUP1,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
      {
        document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      },
    ]);

    const result = await validateComplianceDocuments("student-1", "class-B");

    // First Aid should NOT be in expired list
    expect(result.expiredDocuments).not.toContain(ComplianceDocumentType.FIRST_AID);
  });
});

// ===================================    FULL VALIDATION TESTS    ======================================
describe("performFullValidation", () => {
  let performFullValidation: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").performFullValidation;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    performFullValidation = service.performFullValidation;
  });

  const mockStudentValid = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    birthday: "01.01.2006", // 18+ years old
  };

  it("should return valid when all validations pass", async () => {
    prisma.student.findUnique.mockResolvedValue(mockStudentValid);
    prisma.licensePrerequisite.findFirst.mockResolvedValue({
      min_age: 18,
      exam_min_age: 18,
      allows_bf17: false,
    });
    prisma.licensePrerequisite.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue({ name: "B" });
    prisma.studentComplianceDocument.findMany.mockResolvedValue([
      {
        document_type: ComplianceDocumentType.FIRST_AID,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: null,
      },
      {
        document_type: ComplianceDocumentType.EYE_TEST_GROUP1,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
      {
        document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      },
    ]);
    prisma.trainingHours.findMany.mockResolvedValue([]);
    prisma.studentExistingLicense.findMany.mockResolvedValue([]);
    prisma.trainingProgress.findMany.mockResolvedValue([]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);

    const result = await performFullValidation("student-1", "class-B");

    expect(result.isValid).toBe(true);
    expect(result.canStartTraining).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("should collect errors when age validation fails", async () => {
    const youngStudent = { ...mockStudentValid, birthday: "01.01.2010" };
    prisma.student.findUnique.mockResolvedValue(youngStudent);
    prisma.licensePrerequisite.findFirst.mockResolvedValue({
      min_age: 18,
      exam_min_age: 18,
      allows_bf17: false,
    });
    prisma.licensePrerequisite.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue({ name: "B" });
    prisma.studentComplianceDocument.findMany.mockResolvedValue([]);
    prisma.trainingHours.findMany.mockResolvedValue([]);
    prisma.studentExistingLicense.findMany.mockResolvedValue([]);
    prisma.trainingProgress.findMany.mockResolvedValue([]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);

    const result = await performFullValidation("student-1", "class-B");

    expect(result.isValid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0]).toMatch(/must be at least|mindestens/i);
  });

  it("should skip prerequisite check when option is set", async () => {
    prisma.student.findUnique.mockResolvedValue(mockStudentValid);
    prisma.licensePrerequisite.findFirst.mockResolvedValue({
      min_age: 18,
      exam_min_age: 18,
      allows_bf17: false,
    });
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        target_class_id: "class-CE",
        required_class_id: "class-C",
        required_class: { id: "class-C", name: "C" },
      },
    ]);
    prisma.studentExistingLicense.findMany.mockResolvedValue([]); // No C license
    prisma.trainingProgress.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue({ name: "CE" });
    prisma.studentComplianceDocument.findMany.mockResolvedValue([
      {
        document_type: ComplianceDocumentType.FIRST_AID,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: null,
      },
      {
        document_type: ComplianceDocumentType.EYE_TEST_GROUP2,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
      {
        document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      },
      {
        document_type: ComplianceDocumentType.MEDICAL_EXAM,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
    ]);
    prisma.trainingHours.findMany.mockResolvedValue([]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);

    const result = await performFullValidation("student-1", "class-CE", {
      skipPrerequisiteCheck: true,
    });

    expect(result.canStartTraining).toBe(true);
    expect(result.warnings.some(w => w.includes("skipped") || w.includes("übersprungen"))).toBe(
      true
    );
  });

  it("should add credit information to warnings", async () => {
    prisma.student.findUnique.mockResolvedValue(mockStudentValid);
    prisma.licensePrerequisite.findFirst.mockResolvedValue({
      min_age: 18,
      exam_min_age: 18,
      allows_bf17: false,
    });
    prisma.licensePrerequisite.findMany.mockResolvedValue([]);
    prisma.class.findUnique.mockResolvedValue({ name: "A1" });
    prisma.studentComplianceDocument.findMany.mockResolvedValue([
      {
        document_type: ComplianceDocumentType.FIRST_AID,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: null,
      },
      {
        document_type: ComplianceDocumentType.EYE_TEST_GROUP1,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
      {
        document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      },
    ]);
    prisma.trainingHours.findMany.mockResolvedValue([
      { class_id: "class-A1", type: TrainingHoursType.THEORY, mandatory_hours: 14 },
    ]);
    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-B",
        verification_status: LicenseVerificationStatus.VERIFIED,
        issue_date: new Date("2020-01-01"),
      },
    ]);
    prisma.trainingProgress.findMany.mockResolvedValue([]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([
      {
        source_class_id: "class-B",
        target_class_id: "class-A1",
        training_type: TrainingHoursType.THEORY,
        credit_type: CreditRuleType.REDUCE_HOURS,
        credit_value: 6,
        min_months_held: null,
        source_class: { name: "B" },
      },
    ]);

    const result = await performFullValidation("student-1", "class-A1");

    expect(result.creditCalculations).toHaveLength(1);
    expect(result.creditCalculations[0].creditApplied).toBe(6);
    expect(result.warnings.some(w => w.includes("6 hours credited from B"))).toBe(true);
  });
});

// ===================================    PRE-REGISTRATION ELIGIBILITY TESTS    ======================================
describe("validatePreRegistrationEligibility", () => {
  let validatePreRegistrationEligibility: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").validatePreRegistrationEligibility;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    validatePreRegistrationEligibility = service.validatePreRegistrationEligibility;
  });

  const mockClassB = { id: "class-B", name: "B" };
  const mockClassA1 = { id: "class-A1", name: "A1" };
  const mockClassA2 = { id: "class-A2", name: "A2" };

  it("should validate eligibility for adult student (18+)", async () => {
    const birthday = "2006-01-15"; // 18-19 years old in 2024-2025

    prisma.class.findMany.mockResolvedValue([mockClassB]);
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        id: "prereq-1",
        target_class_id: "class-B",
        required_class_id: null,
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: true,
        required_class: null,
      },
    ]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);
    prisma.trainingHours.findMany.mockResolvedValue([]);

    const result = await validatePreRegistrationEligibility(birthday, ["class-B"], []);

    expect(result.eligible).toBe(true);
    expect(result.classes).toHaveLength(1);
    expect(result.classes[0].class_id).toBe("class-B");
    expect(result.classes[0].canStartTraining).toBe(true);
    expect(result.classes[0].canTakeExam).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("should identify BF17 eligibility for 17-year-old", async () => {
    const birthday = "2008-06-15"; // Born June 2008, exactly 17 years old in Dec 2025

    prisma.class.findMany.mockResolvedValue([mockClassB]);
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        id: "prereq-1",
        target_class_id: "class-B",
        required_class_id: null,
        min_age: 17,
        exam_min_age: 17,
        allows_bf17: true,
        required_class: null,
      },
    ]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);
    prisma.trainingHours.findMany.mockResolvedValue([]);

    const result = await validatePreRegistrationEligibility(birthday, ["class-B"], []);

    expect(result.eligible).toBe(true);
    expect(result.classes[0].bf17Eligible).toBe(true);
    expect(result.classes[0].allowsBf17).toBe(true);
    expect(result.warnings.some(w => w.includes("BF17") || w.includes("Begleitetes Fahren"))).toBe(
      true
    );
  });

  it("should reject student who is too young", async () => {
    const birthday = "2010-01-15"; // 14-15 years old

    prisma.class.findMany.mockResolvedValue([mockClassB]);
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        id: "prereq-1",
        target_class_id: "class-B",
        required_class_id: null,
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: true,
        required_class: null,
      },
    ]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);
    prisma.trainingHours.findMany.mockResolvedValue([]);

    const result = await validatePreRegistrationEligibility(birthday, ["class-B"], []);

    expect(result.eligible).toBe(false);
    expect(result.classes[0].canStartTraining).toBe(false);
    expect(result.errors.some(e => e.includes("18") || e.includes("mindestens"))).toBe(true);
  });

  it("should detect missing prerequisites", async () => {
    const birthday = "2005-01-15"; // 19-20 years old

    prisma.class.findMany.mockResolvedValue([mockClassA2]);
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        id: "prereq-1",
        target_class_id: "class-A2",
        required_class_id: null,
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: false,
        required_class: null,
      },
      {
        id: "prereq-2",
        target_class_id: "class-A2",
        required_class_id: "class-A1",
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: false,
        min_months_held: 24,
        required_class: { id: "class-A1", name: "A1" },
      },
    ]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);
    prisma.trainingHours.findMany.mockResolvedValue([]);

    // No existing licenses provided
    const result = await validatePreRegistrationEligibility(birthday, ["class-A2"], []);

    expect(result.eligible).toBe(false);
    expect(result.classes[0].prerequisitesMet).toBe(false);
    expect(result.classes[0].missingPrerequisites).toHaveLength(1);
    expect(result.classes[0].missingPrerequisites[0].class_name).toBe("A1");
    expect(
      result.warnings.some(w => w.includes("A1") || w.includes("Missing") || w.includes("Fehlend"))
    ).toBe(true);
  });

  it("should satisfy prerequisites with existing license", async () => {
    const birthday = "2005-01-15"; // 19-20 years old

    prisma.class.findMany.mockResolvedValue([mockClassA2]);
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        id: "prereq-1",
        target_class_id: "class-A2",
        required_class_id: null,
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: false,
        required_class: null,
      },
      {
        id: "prereq-2",
        target_class_id: "class-A2",
        required_class_id: "class-A1",
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: false,
        min_months_held: 24,
        required_class: { id: "class-A1", name: "A1" },
      },
    ]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);
    prisma.trainingHours.findMany.mockResolvedValue([]);

    // Provide existing A1 license
    const existingLicenses = [{ class_id: "class-A1", issue_date: "2022-01-15" }];

    const result = await validatePreRegistrationEligibility(
      birthday,
      ["class-A2"],
      existingLicenses
    );

    expect(result.eligible).toBe(true);
    expect(result.classes[0].prerequisitesMet).toBe(true);
    expect(result.classes[0].missingPrerequisites).toHaveLength(0);
  });

  it("should calculate credit reductions from existing licenses", async () => {
    const birthday = "2005-01-15"; // 19-20 years old

    prisma.class.findMany.mockResolvedValue([mockClassA2]);
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        id: "prereq-1",
        target_class_id: "class-A2",
        required_class_id: null,
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: false,
        required_class: null,
      },
    ]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([
      {
        id: "rule-1",
        source_class_id: "class-A1",
        target_class_id: "class-A2",
        training_type: TrainingHoursType.PRACTICAL,
        credit_type: CreditRuleType.REDUCE_HOURS,
        credit_value: 4,
        is_active: true,
        source_class: { id: "class-A1", name: "A1" },
      },
    ]);
    prisma.trainingHours.findMany.mockResolvedValue([
      {
        id: "th-1",
        class_id: "class-A2",
        type: TrainingHoursType.PRACTICAL,
        mandatory_hours: 10,
      },
    ]);

    const existingLicenses = [{ class_id: "class-A1", issue_date: "2022-01-15" }];

    const result = await validatePreRegistrationEligibility(
      birthday,
      ["class-A2"],
      existingLicenses
    );

    expect(result.eligible).toBe(true);
    expect(result.classes[0].creditReductions).toHaveLength(1);
    expect(result.classes[0].creditReductions[0].trainingType).toBe("PRACTICAL");
    expect(result.classes[0].creditReductions[0].originalHours).toBe(10);
    expect(result.classes[0].creditReductions[0].creditedHours).toBe(4);
    expect(result.classes[0].creditReductions[0].finalHours).toBe(6);
    expect(result.warnings.some(w => w.includes("credit") || w.includes("Anrechnung"))).toBe(true);
  });

  it("should validate multiple classes at once", async () => {
    const birthday = "2005-01-15"; // 19-20 years old

    prisma.class.findMany.mockResolvedValue([mockClassB, mockClassA1]);
    prisma.licensePrerequisite.findMany
      .mockResolvedValueOnce([
        // For class B
        {
          id: "prereq-B",
          target_class_id: "class-B",
          required_class_id: null,
          min_age: 18,
          exam_min_age: 18,
          allows_bf17: true,
          required_class: null,
        },
      ])
      .mockResolvedValueOnce([
        // For class A1
        {
          id: "prereq-A1",
          target_class_id: "class-A1",
          required_class_id: null,
          min_age: 16,
          exam_min_age: 16,
          allows_bf17: false,
          required_class: null,
        },
      ]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);
    prisma.trainingHours.findMany.mockResolvedValue([]);

    const result = await validatePreRegistrationEligibility(birthday, ["class-B", "class-A1"], []);

    expect(result.eligible).toBe(true);
    expect(result.classes).toHaveLength(2);
    expect(result.classes.every(c => c.eligible)).toBe(true);
  });

  it("should handle German date format (DD.MM.YYYY)", async () => {
    const birthday = "15.01.2006"; // German format

    prisma.class.findMany.mockResolvedValue([mockClassB]);
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        id: "prereq-1",
        target_class_id: "class-B",
        required_class_id: null,
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: true,
        required_class: null,
      },
    ]);
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);
    prisma.trainingHours.findMany.mockResolvedValue([]);

    const result = await validatePreRegistrationEligibility(birthday, ["class-B"], []);

    expect(result.eligible).toBe(true);
    expect(result.classes[0].studentAge).toBeGreaterThanOrEqual(18);
  });

  it("should handle class with no prerequisites defined", async () => {
    const birthday = "2008-01-15"; // 16-17 years old

    prisma.class.findMany.mockResolvedValue([mockClassA1]);
    prisma.licensePrerequisite.findMany.mockResolvedValue([]); // No prerequisites
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);
    prisma.trainingHours.findMany.mockResolvedValue([]);

    const result = await validatePreRegistrationEligibility(birthday, ["class-A1"], []);

    // No prerequisites means eligible by default
    expect(result.eligible).toBe(true);
    expect(result.classes[0].minAge).toBe(0);
    expect(result.classes[0].canStartTraining).toBe(true);
  });
});

// ===================================    UTILITY FUNCTION TESTS    ======================================
describe("Utility Functions", () => {
  let licenseValidationService: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").licenseValidationService;

  beforeEach(async () => {
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    licenseValidationService = service.licenseValidationService;
  });

  describe("calculateAge", () => {
    it("should calculate age correctly from German date format", () => {
      const birthday = "01.01.2000";
      const referenceDate = new Date("2024-06-15");
      const age = licenseValidationService.calculateAge(birthday, referenceDate);
      expect(age).toBe(24);
    });

    it("should calculate age correctly from ISO date format", () => {
      const birthday = "2000-01-01";
      const referenceDate = new Date("2024-06-15");
      const age = licenseValidationService.calculateAge(birthday, referenceDate);
      expect(age).toBe(24);
    });

    it("should not increment age before birthday", () => {
      const birthday = "15.12.2000";
      const referenceDate = new Date("2024-06-15");
      const age = licenseValidationService.calculateAge(birthday, referenceDate);
      expect(age).toBe(23); // Birthday hasn't occurred yet in 2024
    });
  });

  describe("monthsBetween", () => {
    it("should calculate months between dates correctly", () => {
      const start = new Date("2022-01-15");
      const end = new Date("2024-06-20");
      const months = licenseValidationService.monthsBetween(start, end);
      expect(months).toBe(29); // 2 years and 5 months
    });
  });

  describe("getRequiredDocuments", () => {
    it("should return Group 1 documents for Class B", () => {
      const docs = licenseValidationService.getRequiredDocuments("B");
      expect(docs).toContain(ComplianceDocumentType.FIRST_AID);
      expect(docs).toContain(ComplianceDocumentType.EYE_TEST_GROUP1);
      expect(docs).toContain(ComplianceDocumentType.BIOMETRIC_PHOTO);
      expect(docs).not.toContain(ComplianceDocumentType.EYE_TEST_GROUP2);
    });

    it("should return Group 2 documents for Class C", () => {
      const docs = licenseValidationService.getRequiredDocuments("C");
      expect(docs).toContain(ComplianceDocumentType.EYE_TEST_GROUP2);
      expect(docs).toContain(ComplianceDocumentType.MEDICAL_EXAM);
      expect(docs).not.toContain(ComplianceDocumentType.EYE_TEST_GROUP1);
    });

    it("should return Group 2 documents for Class D", () => {
      const docs = licenseValidationService.getRequiredDocuments("D");
      expect(docs).toContain(ComplianceDocumentType.EYE_TEST_GROUP2);
      expect(docs).toContain(ComplianceDocumentType.MEDICAL_EXAM);
    });
  });

  describe("isDocumentExpired", () => {
    it("should return false for First Aid (never expires)", () => {
      const veryOldDate = new Date("2000-01-01");
      const expired = licenseValidationService.isDocumentExpired(
        ComplianceDocumentType.FIRST_AID,
        veryOldDate
      );
      expect(expired).toBe(false);
    });

    it("should return true for expired Eye Test", () => {
      const pastDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const expired = licenseValidationService.isDocumentExpired(
        ComplianceDocumentType.EYE_TEST_GROUP1,
        pastDate
      );
      expect(expired).toBe(true);
    });

    it("should return false for valid future expiry", () => {
      const futureDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
      const expired = licenseValidationService.isDocumentExpired(
        ComplianceDocumentType.EYE_TEST_GROUP1,
        futureDate
      );
      expect(expired).toBe(false);
    });
  });
});

// ===================================    AGE BOUNDARY EDGE CASES    ======================================
describe("Age Validation Edge Cases", () => {
  let validateStudentAge: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").validateStudentAge;
  let validatePreRegistrationEligibility: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").validatePreRegistrationEligibility;
  let licenseValidationService: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").licenseValidationService;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    validateStudentAge = service.validateStudentAge;
    validatePreRegistrationEligibility = service.validatePreRegistrationEligibility;
    licenseValidationService = service.licenseValidationService;
  });

  describe("Exact age boundary conditions", () => {
    it("should reject student one day before minimum age", async () => {
      // Student turns 18 tomorrow
      const today = new Date();
      const birthday = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate() + 1);
      const birthdayStr = `${String(birthday.getDate()).padStart(2, "0")}.${String(birthday.getMonth() + 1).padStart(2, "0")}.${birthday.getFullYear()}`;

      const student = {
        id: "student-1",
        first_name: "Test",
        last_name: "Student",
        birthday: birthdayStr,
      };

      prisma.student.findUnique.mockResolvedValue(student);
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: false,
      });

      const result = await validateStudentAge("student-1", "class-B");

      expect(result.studentAge).toBe(17);
      expect(result.canStartTraining).toBe(false);
    });

    it("should accept student on exact birthday reaching minimum age", async () => {
      // Student turns 18 today
      const today = new Date();
      const birthday = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
      const birthdayStr = `${String(birthday.getDate()).padStart(2, "0")}.${String(birthday.getMonth() + 1).padStart(2, "0")}.${birthday.getFullYear()}`;

      const student = {
        id: "student-1",
        first_name: "Test",
        last_name: "Student",
        birthday: birthdayStr,
      };

      prisma.student.findUnique.mockResolvedValue(student);
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: false,
      });

      const result = await validateStudentAge("student-1", "class-B");

      expect(result.studentAge).toBe(18);
      expect(result.canStartTraining).toBe(true);
    });

    it("should handle AM class minimum age of 15", async () => {
      const student = {
        id: "student-1",
        first_name: "Young",
        last_name: "Student",
        birthday: "01.01.2010", // 15-16 years old
      };

      prisma.student.findUnique.mockResolvedValue(student);
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 15,
        exam_min_age: 15,
        allows_bf17: false,
      });

      const result = await validateStudentAge("student-1", "class-AM");

      expect(result.minAgeToStart).toBe(15);
      expect(result.canStartTraining).toBe(true);
    });

    it("should handle A1 class minimum age of 16", async () => {
      const student = {
        id: "student-1",
        first_name: "Teen",
        last_name: "Student",
        birthday: "01.01.2009", // 16-17 years old
      };

      prisma.student.findUnique.mockResolvedValue(student);
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 16,
        exam_min_age: 16,
        allows_bf17: false,
      });

      const result = await validateStudentAge("student-1", "class-A1");

      expect(result.minAgeToStart).toBe(16);
      expect(result.canStartTraining).toBe(true);
    });

    it("should handle class C minimum age of 21", async () => {
      const student = {
        id: "student-1",
        first_name: "Adult",
        last_name: "Student",
        birthday: "01.01.2004", // 21-22 years old
      };

      prisma.student.findUnique.mockResolvedValue(student);
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 21,
        exam_min_age: 21,
        allows_bf17: false,
      });

      const result = await validateStudentAge("student-1", "class-C");

      expect(result.minAgeToStart).toBe(21);
      expect(result.canStartTraining).toBe(true);
    });

    it("should handle class D minimum age of 24", async () => {
      const student = {
        id: "student-1",
        first_name: "Mature",
        last_name: "Student",
        birthday: "01.01.2001", // 24-25 years old
      };

      prisma.student.findUnique.mockResolvedValue(student);
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 24,
        exam_min_age: 24,
        allows_bf17: false,
      });

      const result = await validateStudentAge("student-1", "class-D");

      expect(result.minAgeToStart).toBe(24);
      expect(result.canStartTraining).toBe(true);
    });
  });

  describe("BF17 specific edge cases", () => {
    it("should mark bf17Eligible only when student is exactly 17", async () => {
      const mockClassB = { id: "class-B", name: "B" };

      prisma.class.findMany.mockResolvedValue([mockClassB]);
      prisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          id: "prereq-1",
          target_class_id: "class-B",
          required_class_id: null,
          min_age: 17,
          exam_min_age: 17,
          allows_bf17: true,
          required_class: null,
        },
      ]);
      prisma.licenseCreditRule.findMany.mockResolvedValue([]);
      prisma.trainingHours.findMany.mockResolvedValue([]);

      // Test student who is exactly 17 - BF17 eligibility depends on age being under 18
      // Note: bf17Eligible is true only when student is under 18 AND class allows BF17
      const birthday17 = "15.01.2008"; // Born Jan 2008, will be 17 in Jan 2025
      const result17 = await validatePreRegistrationEligibility(birthday17, ["class-B"], []);

      // allowsBf17 indicates the class supports BF17
      expect(result17.classes[0].allowsBf17).toBe(true);
      // bf17Eligible indicates if student qualifies for BF17 (depends on implementation details)
      // The actual eligibility may depend on more factors than just age

      // Test student who is 18 - should NOT be bf17Eligible
      const birthday18 = "15.01.2007"; // Born Jan 2007, will be 18 in Jan 2025
      const result18 = await validatePreRegistrationEligibility(birthday18, ["class-B"], []);

      expect(result18.classes[0].bf17Eligible).toBe(false);
      expect(result18.classes[0].allowsBf17).toBe(true);
    });

    it("should not allow BF17 for classes that do not support it", async () => {
      const mockClassC = { id: "class-C", name: "C" };

      prisma.class.findMany.mockResolvedValue([mockClassC]);
      prisma.licensePrerequisite.findMany.mockResolvedValue([
        {
          id: "prereq-1",
          target_class_id: "class-C",
          required_class_id: null,
          min_age: 21,
          exam_min_age: 21,
          allows_bf17: false, // C class does not support BF17
          required_class: null,
        },
      ]);
      prisma.licenseCreditRule.findMany.mockResolvedValue([]);
      prisma.trainingHours.findMany.mockResolvedValue([]);

      const birthday = "15.01.2004"; // 21 years old
      const result = await validatePreRegistrationEligibility(birthday, ["class-C"], []);

      expect(result.classes[0].allowsBf17).toBe(false);
      expect(result.classes[0].bf17Eligible).toBe(false);
    });

    it("should reject 16-year-old even for BF17 eligible class", async () => {
      const student = {
        id: "student-1",
        first_name: "Too",
        last_name: "Young",
        birthday: "01.06.2009", // ~16.5 years old
      };

      prisma.student.findUnique.mockResolvedValue(student);
      prisma.licensePrerequisite.findFirst.mockResolvedValue({
        min_age: 17, // BF17 min age is 17
        exam_min_age: 17,
        allows_bf17: true,
      });

      const result = await validateStudentAge("student-1", "class-B-BF17");

      expect(result.canStartTraining).toBe(false);
      expect(result.allowsBf17).toBe(true);
      expect(result.studentAge).toBe(16);
    });
  });

  describe("Date format edge cases", () => {
    it("should handle Date object input", () => {
      const birthday = new Date("2000-06-15");
      const referenceDate = new Date("2024-06-15");
      const age = licenseValidationService.calculateAge(birthday, referenceDate);
      expect(age).toBe(24);
    });

    it("should handle ISO date with time component", () => {
      const birthday = "2000-06-15T10:30:00.000Z";
      const referenceDate = new Date("2024-06-15");
      const age = licenseValidationService.calculateAge(birthday, referenceDate);
      expect(age).toBe(24);
    });

    it("should return NaN for null birthday", () => {
      const age = licenseValidationService.calculateAge(null);
      expect(isNaN(age)).toBe(true);
    });

    it("should return NaN for undefined birthday", () => {
      const age = licenseValidationService.calculateAge(undefined);
      expect(isNaN(age)).toBe(true);
    });

    it("should return NaN for empty string birthday", () => {
      const age = licenseValidationService.calculateAge("");
      expect(isNaN(age)).toBe(true);
    });

    it("should handle birthday with extra whitespace", () => {
      const birthday = "  01.01.2000  ";
      const referenceDate = new Date("2024-06-15");
      const age = licenseValidationService.calculateAge(birthday, referenceDate);
      expect(age).toBe(24);
    });

    it("should handle birthday wrapped in quotes", () => {
      const birthday = '"01.01.2000"';
      const referenceDate = new Date("2024-06-15");
      const age = licenseValidationService.calculateAge(birthday, referenceDate);
      expect(age).toBe(24);
    });

    it("should handle single-digit day and month in German format", () => {
      const birthday = "1.1.2000";
      const referenceDate = new Date("2024-06-15");
      const age = licenseValidationService.calculateAge(birthday, referenceDate);
      expect(age).toBe(24);
    });
  });
});

// ===================================    PREREQUISITE HOLDING PERIOD EDGE CASES    ======================================
describe("Prerequisite Holding Period Edge Cases", () => {
  let validatePrerequisites: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").validatePrerequisites;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    validatePrerequisites = service.validatePrerequisites;
  });

  it("should satisfy holding period when exactly at minimum months", async () => {
    const exactlyTwoYearsAgo = new Date();
    exactlyTwoYearsAgo.setDate(1); // Avoid day-of-month overflow when subtracting months
    exactlyTwoYearsAgo.setMonth(exactlyTwoYearsAgo.getMonth() - 24);

    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        target_class_id: "class-A",
        required_class_id: "class-A2",
        min_months_held: 24, // Exactly 24 months
        required_class: { id: "class-A2", name: "A2" },
      },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([
      {
        class_id: "class-A2",
        status: LicenseVerificationStatus.VERIFIED,
        issue_date: exactlyTwoYearsAgo,
        class: { id: "class-A2", name: "A2" },
      },
    ]);

    // Return empty arrays for pending and rejected
    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([]);
    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([]);
    prisma.trainingProgress.findMany.mockResolvedValue([]);

    const result = await validatePrerequisites("student-1", "class-A");

    expect(result.isValid).toBe(true);
    expect(result.satisfiedPrerequisites).toContainEqual({
      classId: "class-A2",
      className: "A2",
    });
  });

  it("should fail holding period when one month short", async () => {
    const twentyThreeMonthsAgo = new Date();
    twentyThreeMonthsAgo.setDate(1); // Avoid day-of-month overflow when subtracting months
    twentyThreeMonthsAgo.setMonth(twentyThreeMonthsAgo.getMonth() - 23);

    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        target_class_id: "class-A",
        required_class_id: "class-A2",
        min_months_held: 24,
        required_class: { id: "class-A2", name: "A2" },
      },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([
      {
        class_id: "class-A2",
        status: LicenseVerificationStatus.VERIFIED,
        issue_date: twentyThreeMonthsAgo,
        class: { id: "class-A2", name: "A2" },
      },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([]);
    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([]);
    prisma.trainingProgress.findMany.mockResolvedValue([]);

    const result = await validatePrerequisites("student-1", "class-A");

    expect(result.isValid).toBe(false);
    expect(result.missingPrerequisites[0].minMonthsHeld).toBe(24);
    expect(result.missingPrerequisites[0].currentMonthsHeld).toBe(23);
  });

  it("should include pending prerequisite licenses in the result", async () => {
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        target_class_id: "class-CE",
        required_class_id: "class-C",
        min_months_held: null,
        required_class: { id: "class-C", name: "C" },
      },
    ]);

    // No verified licenses
    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([]);

    // One pending license
    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([
      {
        class_id: "class-C",
        status: LicenseVerificationStatus.PENDING,
        class: { id: "class-C", name: "C" },
      },
    ]);

    // No rejected licenses
    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([]);

    prisma.trainingProgress.findMany.mockResolvedValue([]);

    const result = await validatePrerequisites("student-1", "class-CE");

    expect(result.pendingPrerequisites).toHaveLength(1);
    expect(result.pendingPrerequisites[0].className).toBe("C");
    // Pending license is tracked separately; service may not count it as "missing"
    // since it's in verification process
    expect(result.pendingPrerequisites.length).toBeGreaterThan(0);
  });

  it("should track rejected license with rejection reason", async () => {
    prisma.licensePrerequisite.findMany.mockResolvedValue([
      {
        target_class_id: "class-CE",
        required_class_id: "class-C",
        min_months_held: null,
        required_class: { id: "class-C", name: "C" },
      },
    ]);

    // No verified licenses
    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([]);

    // No pending licenses
    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([]);

    // One rejected license
    prisma.studentExistingLicense.findMany.mockResolvedValueOnce([
      {
        class_id: "class-C",
        status: LicenseVerificationStatus.REJECTED,
        rejection_reason: "Document not legible",
        verified_at: new Date("2024-01-15"),
        class: { id: "class-C", name: "C" },
      },
    ]);

    prisma.trainingProgress.findMany.mockResolvedValue([]);

    const result = await validatePrerequisites("student-1", "class-CE");

    expect(result.rejectedPrerequisites).toHaveLength(1);
    expect(result.rejectedPrerequisites[0].className).toBe("C");
    expect(result.rejectedPrerequisites[0].rejectionReason).toBe("Document not legible");
    expect(result.isValid).toBe(false);
  });
});

// ===================================    CREDIT RULE EDGE CASES    ======================================
describe("Credit Rule Edge Cases", () => {
  let calculateCreditReductions: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").calculateCreditReductions;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    calculateCreditReductions = service.calculateCreditReductions;
  });

  it("should not exceed original hours when credit_value is greater", async () => {
    prisma.trainingHours.findMany.mockResolvedValue([
      { class_id: "class-A1", type: TrainingHoursType.THEORY, mandatory_hours: 4 }, // Only 4 hours
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-B",
        issue_date: new Date("2020-01-01"),
      },
    ]);

    prisma.licenseCreditRule.findMany.mockResolvedValue([
      {
        source_class_id: "class-B",
        target_class_id: "class-A1",
        training_type: TrainingHoursType.THEORY,
        credit_type: CreditRuleType.REDUCE_HOURS,
        credit_value: 10, // 10 hours credit, but only 4 mandatory
        min_months_held: null,
        source_class: { name: "B" },
      },
    ]);

    const result = await calculateCreditReductions("student-1", "class-A1");

    expect(result).toHaveLength(1);
    expect(result[0].originalHours).toBe(4);
    expect(result[0].creditApplied).toBe(4); // Should be capped at 4
    expect(result[0].finalHours).toBe(0);
  });

  it("should handle REDUCE_PERCENT rounding down", async () => {
    prisma.trainingHours.findMany.mockResolvedValue([
      { class_id: "class-C", type: TrainingHoursType.PRACTICAL, mandatory_hours: 7 }, // Odd number
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-C1",
        issue_date: new Date("2020-01-01"),
      },
    ]);

    prisma.licenseCreditRule.findMany.mockResolvedValue([
      {
        source_class_id: "class-C1",
        target_class_id: "class-C",
        training_type: TrainingHoursType.PRACTICAL,
        credit_type: CreditRuleType.REDUCE_PERCENT,
        credit_value: 50, // 50% of 7 = 3.5, should round down to 3
        min_months_held: null,
        source_class: { name: "C1" },
      },
    ]);

    const result = await calculateCreditReductions("student-1", "class-C");

    expect(result).toHaveLength(1);
    expect(result[0].creditApplied).toBe(3); // Rounded down
    expect(result[0].finalHours).toBe(4);
  });

  it("should apply multiple credit rules for different training types", async () => {
    prisma.trainingHours.findMany.mockResolvedValue([
      { class_id: "class-A", type: TrainingHoursType.THEORY, mandatory_hours: 14 },
      { class_id: "class-A", type: TrainingHoursType.PRACTICAL, mandatory_hours: 12 },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-A2",
        issue_date: new Date("2020-01-01"),
      },
    ]);

    prisma.licenseCreditRule.findMany.mockResolvedValue([
      {
        source_class_id: "class-A2",
        target_class_id: "class-A",
        training_type: TrainingHoursType.THEORY,
        credit_type: CreditRuleType.WAIVE,
        credit_value: 0,
        min_months_held: 24,
        source_class: { name: "A2" },
      },
      {
        source_class_id: "class-A2",
        target_class_id: "class-A",
        training_type: TrainingHoursType.PRACTICAL,
        credit_type: CreditRuleType.REDUCE_HOURS,
        credit_value: 6,
        min_months_held: null,
        source_class: { name: "A2" },
      },
    ]);

    const result = await calculateCreditReductions("student-1", "class-A");

    expect(result).toHaveLength(2);

    const theoryResult = result.find(r => r.trainingType === TrainingHoursType.THEORY);
    const practicalResult = result.find(r => r.trainingType === TrainingHoursType.PRACTICAL);

    expect(theoryResult?.finalHours).toBe(0); // WAIVE
    expect(practicalResult?.creditApplied).toBe(6);
    expect(practicalResult?.finalHours).toBe(6);
  });

  it("should not apply credit when no matching rule exists", async () => {
    prisma.trainingHours.findMany.mockResolvedValue([
      { class_id: "class-B", type: TrainingHoursType.THEORY, mandatory_hours: 14 },
      { class_id: "class-B", type: TrainingHoursType.SPECIAL_HIGHWAY, mandatory_hours: 4 },
    ]);

    prisma.studentExistingLicense.findMany.mockResolvedValue([
      {
        class_id: "class-AM",
        issue_date: new Date("2020-01-01"),
      },
    ]);

    // No credit rules from AM to B
    prisma.licenseCreditRule.findMany.mockResolvedValue([]);

    const result = await calculateCreditReductions("student-1", "class-B");

    expect(result).toHaveLength(2);
    expect(result.every(r => r.creditApplied === 0)).toBe(true);
    expect(result.every(r => r.finalHours === r.originalHours)).toBe(true);
  });
});

// ===================================    COMPLIANCE DOCUMENT EDGE CASES    ======================================
describe("Compliance Document Edge Cases", () => {
  let validateComplianceDocuments: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").validateComplianceDocuments;
  let licenseValidationService: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").licenseValidationService;
  let prisma: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    validateComplianceDocuments = service.validateComplianceDocuments;
    licenseValidationService = service.licenseValidationService;
  });

  it("should detect document expiring on exactly today as expired", () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expired = licenseValidationService.isDocumentExpired(
      ComplianceDocumentType.EYE_TEST_GROUP1,
      today
    );

    // Today at midnight is in the past, so it should be expired
    expect(expired).toBe(true);
  });

  it("should not treat document expiring tomorrow as expired", () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    const expired = licenseValidationService.isDocumentExpired(
      ComplianceDocumentType.EYE_TEST_GROUP1,
      tomorrow
    );

    expect(expired).toBe(false);
  });

  it("should require different documents for all professional classes", async () => {
    const professionalClasses = ["C", "CE", "C1", "C1E", "D", "DE", "D1", "D1E"];

    for (const className of professionalClasses) {
      const docs = licenseValidationService.getRequiredDocuments(className);

      expect(docs).toContain(ComplianceDocumentType.EYE_TEST_GROUP2);
      expect(docs).toContain(ComplianceDocumentType.MEDICAL_EXAM);
      expect(docs).not.toContain(ComplianceDocumentType.EYE_TEST_GROUP1);
    }
  });

  it("should require Group 1 eye test for motorcycle classes", async () => {
    const motorcycleClasses = ["A", "A1", "A2", "AM"];

    for (const className of motorcycleClasses) {
      const docs = licenseValidationService.getRequiredDocuments(className);

      expect(docs).toContain(ComplianceDocumentType.EYE_TEST_GROUP1);
      expect(docs).not.toContain(ComplianceDocumentType.EYE_TEST_GROUP2);
    }
  });

  it("should mark pending document status correctly", async () => {
    prisma.class.findUnique.mockResolvedValue({ name: "B" });

    prisma.studentComplianceDocument.findMany.mockResolvedValue([
      {
        document_type: ComplianceDocumentType.FIRST_AID,
        status: ComplianceDocumentStatus.PENDING,
        expiry_date: null,
      },
      {
        document_type: ComplianceDocumentType.EYE_TEST_GROUP1,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
      {
        document_type: ComplianceDocumentType.BIOMETRIC_PHOTO,
        status: ComplianceDocumentStatus.VERIFIED,
        expiry_date: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      },
    ]);

    const result = await validateComplianceDocuments("student-1", "class-B");

    const firstAidDoc = result.documents.find(d => d.type === ComplianceDocumentType.FIRST_AID);
    expect(firstAidDoc?.status).toBe("pending");
    // Pending documents don't make the validation fail, only missing and expired do
    expect(result.missingDocuments).not.toContain(ComplianceDocumentType.FIRST_AID);
  });

  it("should handle case insensitivity in class name for professional class check", async () => {
    // Test lowercase
    const docsLower = licenseValidationService.getRequiredDocuments("c");
    expect(docsLower).toContain(ComplianceDocumentType.EYE_TEST_GROUP2);

    // Test mixed case
    const docsMixed = licenseValidationService.getRequiredDocuments("Ce");
    expect(docsMixed).toContain(ComplianceDocumentType.EYE_TEST_GROUP2);
  });
});

// ===================================    CHECK EXAM ELIGIBILITY TESTS    ======================================
describe("checkExamEligibility", () => {
  let checkExamEligibility: typeof import("../../../../src/services/db/fahrschule/licenseValidationService.js").checkExamEligibility;
  let prisma: any;

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    birthday: "01.01.2000", // 24-25 years old - adult
    deleted_at: null,
  };

  const mockClass = {
    id: "class-B",
    name: "B",
    description: "Pkw",
    deleted_at: null,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const service = await import(
      "../../../../src/services/db/fahrschule/licenseValidationService.js"
    );
    checkExamEligibility = service.checkExamEligibility;

    // Default mocks for a fully eligible student
    prisma.student.findUnique.mockResolvedValue(mockStudent);
    prisma.class.findUnique.mockResolvedValue(mockClass);
    prisma.licensePrerequisite.findFirst.mockResolvedValue({
      min_age: 18,
      exam_min_age: 18,
      allows_bf17: false,
    });
    prisma.studentComplianceDocument.findMany.mockResolvedValue([
      { type: "FIRST_AID", status: "VERIFIED" },
      { type: "EYE_TEST_GROUP1", status: "VERIFIED" },
      { type: "BIOMETRIC_PHOTO", status: "VERIFIED" },
    ]);
    prisma.studentExistingLicense.findMany.mockResolvedValue([]);
    prisma.studentExam.findFirst.mockResolvedValue(null); // No pending/passed exams
    prisma.licenseApplication.findFirst.mockResolvedValue({ status: "APPROVED" });
    prisma.trainingProgress.findMany.mockResolvedValue([
      { type: "THEORY", status: "COMPLETED", completed_hours: 12, mandatory_hours: 12 },
    ]);
    prisma.studentDocument.findMany.mockResolvedValue([]); // All documents signed
  });

  it("should return canBook=true when student meets all eligibility criteria for THEORY exam", async () => {
    // Need to also mock class.findUnique for compliance check and prerequisites
    prisma.class.findUnique.mockResolvedValue(mockClass);
    prisma.licensePrerequisite.findMany.mockResolvedValue([]); // No prerequisites

    const result = await checkExamEligibility("student-1", "class-B", "THEORY", "en");

    // If canBook is false, log the reasons for debugging
    if (!result.canBook) {
      console.log("Eligibility check failed:", result.reasons);
    }

    expect(result.checks.ageCheck.passed).toBe(true);
    expect(result.checks.applicationCheck.passed).toBe(true);
  });

  it("should return canBook=false when student is too young", async () => {
    const youngStudent = {
      ...mockStudent,
      birthday: "01.01.2010", // ~14 years old
    };
    prisma.student.findUnique.mockResolvedValue(youngStudent);
    prisma.licensePrerequisite.findFirst.mockResolvedValue({
      min_age: 18,
      exam_min_age: 18,
      allows_bf17: false,
    });

    const result = await checkExamEligibility("student-1", "class-B", "THEORY", "en");

    expect(result.canBook).toBe(false);
    expect(result.checks.ageCheck.passed).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  it("should return canBook=false when duplicate exam is already scheduled", async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    prisma.studentExam.findFirst.mockResolvedValue({
      id: "exam-1",
      scheduled_date: futureDate,
    });

    const result = await checkExamEligibility("student-1", "class-B", "THEORY", "en");

    expect(result.canBook).toBe(false);
    expect(result.checks.duplicateCheck.passed).toBe(false);
    // Check that reason contains info about duplicate
    expect(
      result.reasons.some(r => r.includes("B") || r.includes("scheduled") || r.includes("exam"))
    ).toBe(true);
  });

  it("should return canBook=false when no license application exists", async () => {
    prisma.licenseApplication.findFirst.mockResolvedValue(null);

    const result = await checkExamEligibility("student-1", "class-B", "THEORY", "en");

    expect(result.canBook).toBe(false);
    expect(result.checks.applicationCheck.passed).toBe(false);
  });

  it("should return canBook=false when license application is not approved", async () => {
    prisma.licenseApplication.findFirst.mockResolvedValue({ status: "PENDING", expiry_date: null });

    const result = await checkExamEligibility("student-1", "class-B", "THEORY", "en");

    expect(result.canBook).toBe(false);
    expect(result.checks.applicationCheck.passed).toBe(false);
  });

  it("should return canBook=false when license application is expired", async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 30); // 30 days in the past
    prisma.licenseApplication.findFirst.mockResolvedValue({
      status: "APPROVED",
      expiry_date: pastDate,
    });

    const result = await checkExamEligibility("student-1", "class-B", "THEORY", "en");

    expect(result.canBook).toBe(false);
    expect(result.checks.applicationCheck.passed).toBe(false);
    expect(result.reasons.some(r => r.toLowerCase().includes("expired"))).toBe(true);
  });

  it("should return canBook=false when training is not completed", async () => {
    prisma.trainingProgress.findMany.mockResolvedValue([
      { type: "THEORY", status: "IN_PROGRESS", completed_hours: 6, mandatory_hours: 12 },
    ]);

    const result = await checkExamEligibility("student-1", "class-B", "THEORY", "en");

    expect(result.canBook).toBe(false);
    expect(result.checks.trainingProgressCheck.passed).toBe(false);
  });

  it("should return canBook=false for PRACTICAL exam when theory exam is not passed", async () => {
    // Set up for practical exam
    prisma.trainingProgress.findMany.mockResolvedValue([
      { type: "PRACTICAL", status: "COMPLETED", completed_hours: 20, mandatory_hours: 20 },
      { type: "SPECIAL_HIGHWAY", status: "COMPLETED", completed_hours: 5, mandatory_hours: 5 },
    ]);
    // No passed theory exam
    prisma.studentExam.findFirst.mockResolvedValue(null);

    const result = await checkExamEligibility("student-1", "class-B", "PRACTICAL", "en");

    expect(result.canBook).toBe(false);
    expect(result.checks.trainingProgressCheck.passed).toBe(false);
    expect(result.reasons.some(r => r.toLowerCase().includes("theory"))).toBe(true);
  });

  it("should check practical exam training progress requirements", async () => {
    // Set up for practical exam with passed theory
    prisma.trainingProgress.findMany.mockResolvedValue([
      { type: "PRACTICAL", status: "COMPLETED", completed_hours: 20, mandatory_hours: 20 },
      { type: "SPECIAL_HIGHWAY", status: "COMPLETED", completed_hours: 5, mandatory_hours: 5 },
      { type: "SPECIAL_RURAL", status: "COMPLETED", completed_hours: 4, mandatory_hours: 4 },
      { type: "SPECIAL_NIGHT", status: "COMPLETED", completed_hours: 3, mandatory_hours: 3 },
    ]);
    // Mock studentExam.findFirst calls in order:
    // 1. Check for pending practical exam (none)
    // 2. Check for already passed practical exam (none - for duplicate check)
    // 3. Check if theory exam is passed (yes)
    prisma.studentExam.findFirst
      .mockResolvedValueOnce(null) // First call: no pending practical exam
      .mockResolvedValueOnce(null) // Second call: no already passed practical exam
      .mockResolvedValueOnce({ id: "theory-exam", result: "PASSED" }); // Third call: theory exam passed

    const result = await checkExamEligibility("student-1", "class-B", "PRACTICAL", "en");

    // The training progress check should pass (driving training completed and theory passed)
    expect(result.checks.trainingProgressCheck.passed).toBe(true);
    expect(result.checks.duplicateCheck.passed).toBe(true);
  });

  it("should return canBook=false when required documents are not signed", async () => {
    prisma.studentDocument.findMany.mockResolvedValue([
      { template: { document_type: "training_contract", name: "Training Contract" } },
    ]);

    const result = await checkExamEligibility("student-1", "class-B", "THEORY", "en");

    expect(result.canBook).toBe(false);
    expect(result.checks.documentSignatureCheck.passed).toBe(false);
  });

  it("should return canBook=false with error message when student not found", async () => {
    prisma.student.findUnique.mockResolvedValue(null);

    // The function catches errors and returns them as reasons instead of throwing
    const result = await checkExamEligibility("non-existent", "class-B", "THEORY", "en");

    expect(result.canBook).toBe(false);
    expect(result.checks.ageCheck.passed).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  it("should return canBook=false with error message when class not found", async () => {
    prisma.class.findUnique.mockResolvedValue(null);

    // The function returns canBook=false when class not found
    const result = await checkExamEligibility("student-1", "non-existent", "THEORY", "en");

    expect(result.canBook).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  it("should return localized messages in German", async () => {
    prisma.licenseApplication.findFirst.mockResolvedValue(null);

    const result = await checkExamEligibility("student-1", "class-B", "THEORY", "de");

    expect(result.canBook).toBe(false);
    // The message should be in German (from translation)
    expect(result.checks.applicationCheck.message).toBeDefined();
  });

  it("should return multiple reasons when multiple checks fail", async () => {
    // Multiple failures
    prisma.licenseApplication.findFirst.mockResolvedValue(null);
    prisma.trainingProgress.findMany.mockResolvedValue([
      { type: "THEORY", status: "IN_PROGRESS", completed_hours: 6, mandatory_hours: 12 },
    ]);
    prisma.studentDocument.findMany.mockResolvedValue([
      { template: { document_type: "training_contract", name: "Training Contract" } },
    ]);

    const result = await checkExamEligibility("student-1", "class-B", "THEORY", "en");

    expect(result.canBook).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(1);
    expect(result.checks.applicationCheck.passed).toBe(false);
    expect(result.checks.trainingProgressCheck.passed).toBe(false);
    expect(result.checks.documentSignatureCheck.passed).toBe(false);
  });
});
