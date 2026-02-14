/**
 * License Validation Service
 *
 * Handles all validation logic for German driving license training:
 * - Age requirements (minimum age to start training, minimum age for exam)
 * - Prerequisites (required existing licenses)
 * - Credit rules (training hour reductions when upgrading)
 * - Compliance documents (First Aid, Eye Test, Biometric Photo)
 *
 * Based on German Fahrerlaubnisverordnung (FeV) regulations.
 */

import {
  TrainingHoursType,
  CreditRuleType,
  ComplianceDocumentType,
  ComplianceDocumentStatus,
  LicenseVerificationStatus,
  DocumentType,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError } from "@/middleware/appError.js";
import {
  serviceMessages,
  createServiceMessages,
} from "../../../utils/service-translation-helper.js";
import {
  localizeComplianceDocumentType,
  localizeTrainingHoursType,
  localizeComplianceDocumentTypes,
  localizeDocumentType,
  normalizeLanguage,
} from "@/utils/enum-localization.js";
import { formatDate } from "@/utils/format-date.js";

// ============================================================================
// Types
// ============================================================================

export interface AgeValidationResult {
  isValid: boolean;
  studentAge: number;
  minAgeToStart: number;
  minAgeForExam: number;
  canStartTraining: boolean;
  canTakeExam: boolean;
  allowsBf17: boolean;
  message?: string;
}

export interface PrerequisiteValidationResult {
  isValid: boolean;
  missingPrerequisites: {
    classId: string;
    className: string;
    minMonthsHeld?: number;
    currentMonthsHeld?: number;
  }[];
  satisfiedPrerequisites: {
    classId: string;
    className: string;
  }[];
  pendingPrerequisites: {
    classId: string;
    className: string;
  }[];
  rejectedPrerequisites: {
    classId: string;
    className: string;
    rejectionReason?: string | null;
    rejectedAt?: Date | null;
  }[];
  message?: string;
}

export interface CreditCalculationResult {
  trainingType: TrainingHoursType;
  trainingTypeName: string; // Localized name
  originalHours: number;
  creditApplied: number;
  finalHours: number;
  creditRule?: {
    sourceClassName: string;
    creditType: CreditRuleType;
    creditValue: number;
    description?: string;
  };
}

export interface ComplianceValidationResult {
  isValid: boolean;
  documents: {
    type: ComplianceDocumentType;
    typeName: string; // Localized name
    required: boolean;
    status: "missing" | "pending" | "verified" | "expired" | "rejected";
    expiryDate?: Date | null;
    isExpired?: boolean;
  }[];
  missingDocuments: ComplianceDocumentType[];
  missingDocumentNames: string[]; // Localized names
  expiredDocuments: ComplianceDocumentType[];
  expiredDocumentNames: string[]; // Localized names
  message?: string;
}

export interface FullValidationResult {
  isValid: boolean;
  canStartTraining: boolean;
  canTakeExam: boolean;
  ageValidation: AgeValidationResult;
  prerequisiteValidation: PrerequisiteValidationResult;
  complianceValidation: ComplianceValidationResult;
  creditCalculations: CreditCalculationResult[];
  warnings: string[];
  errors: string[];
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Calculate age in years from birthday (supports Date object, ISO string, or DD.MM.YYYY format)
 */
function calculateAge(
  birthday: string | Date | null | undefined,
  referenceDate: Date = new Date()
): number {
  if (birthday === null || birthday === undefined) {
    return NaN;
  }

  let birthDate: Date;

  if (birthday instanceof Date) {
    birthDate = birthday;
  } else if (typeof birthday === "string") {
    if (birthday.trim() === "") {
      return NaN;
    }

    // Clean the string - remove wrapping quotes and hidden characters
    let cleanBirthday = birthday.trim().replace(/[\u200B-\u200D\uFEFF\u00A0]/g, "");

    if (
      (cleanBirthday.startsWith('"') && cleanBirthday.endsWith('"')) ||
      (cleanBirthday.startsWith("'") && cleanBirthday.endsWith("'"))
    ) {
      cleanBirthday = cleanBirthday.slice(1, -1);
    }

    // Check for German date format (DD.MM.YYYY) - must match pattern exactly
    // ISO dates may contain "." for milliseconds, so we need to be specific
    const germanDateRegex = /^\d{1,2}\.\d{1,2}\.\d{4}$/;

    if (germanDateRegex.test(cleanBirthday)) {
      const [day, month, year] = cleanBirthday.split(".");
      birthDate = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    } else {
      // Handle ISO format (YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss.sssZ)
      birthDate = new Date(cleanBirthday);
    }
  } else {
    birthDate = new Date(birthday as any);
  }

  if (isNaN(birthDate.getTime())) {
    return NaN;
  }

  let age = referenceDate.getFullYear() - birthDate.getFullYear();
  const monthDiff = referenceDate.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getDate() < birthDate.getDate())) {
    age--;
  }

  return age;
}

/**
 * Calculate months between two dates
 */
function monthsBetween(startDate: Date, endDate: Date): number {
  const months =
    (endDate.getFullYear() - startDate.getFullYear()) * 12 +
    (endDate.getMonth() - startDate.getMonth());
  return months;
}

/**
 * Get localized messages helper
 */
function getMessages(language?: string) {
  return language ? createServiceMessages(language) : serviceMessages;
}

// ============================================================================
// Age Validation
// ============================================================================

/**
 * Validate if a student meets the age requirements for a license class.
 *
 * @param studentId - The student's ID
 * @param classId - The license class ID
 * @param language - Optional language for error messages
 * @returns AgeValidationResult with details about age requirements
 */
export async function validateStudentAge(
  studentId: string,
  classId: string,
  language?: string
): Promise<AgeValidationResult> {
  const messages = getMessages(language);

  // Get student
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true, birthday: true, first_name: true, last_name: true },
  });

  if (!student) {
    throw new BadRequestError(messages.validation.recordNotFound("Student"));
  }

  // Get class prerequisites
  const prerequisite = await prisma.licensePrerequisite.findFirst({
    where: {
      target_class_id: classId,
      required_class_id: null, // Get the base prerequisite (no required class)
      deleted_at: null,
      is_active: true,
    },
  });

  // If no prerequisite found, check if there's one with a required class
  const anyPrerequisite =
    prerequisite ||
    (await prisma.licensePrerequisite.findFirst({
      where: {
        target_class_id: classId,
        deleted_at: null,
        is_active: true,
      },
      orderBy: { min_age: "asc" }, // Get the one with lowest age requirement
    }));

  if (!anyPrerequisite) {
    // No prerequisites defined - allow by default
    return {
      isValid: true,
      studentAge: calculateAge(student.birthday),
      minAgeToStart: 0,
      minAgeForExam: 0,
      canStartTraining: true,
      canTakeExam: true,
      allowsBf17: false,
      message: messages.license.noAgeRestrictions(),
    };
  }

  const studentAge = calculateAge(student.birthday);
  const canStartTraining = studentAge >= anyPrerequisite.min_age;
  const canTakeExam = studentAge >= anyPrerequisite.exam_min_age;

  return {
    isValid: canStartTraining,
    studentAge,
    minAgeToStart: anyPrerequisite.min_age,
    minAgeForExam: anyPrerequisite.exam_min_age,
    canStartTraining,
    canTakeExam,
    allowsBf17: anyPrerequisite.allows_bf17,
    message: canStartTraining
      ? undefined
      : messages.license.ageRequirementNotMet(anyPrerequisite.min_age, studentAge),
  };
}

// ============================================================================
// Prerequisite Validation
// ============================================================================

/**
 * Validate if a student has the required prerequisite licenses for a class.
 *
 * @param studentId - The student's ID
 * @param classId - The license class ID
 * @param language - Optional language for error messages
 * @returns PrerequisiteValidationResult with details about prerequisites
 */
export async function validatePrerequisites(
  studentId: string,
  classId: string,
  language?: string
): Promise<PrerequisiteValidationResult> {
  const messages = getMessages(language);

  // Get all prerequisites for the target class
  const prerequisites = await prisma.licensePrerequisite.findMany({
    where: {
      target_class_id: classId,
      required_class_id: { not: null },
      deleted_at: null,
      is_active: true,
    },
    include: {
      required_class: { select: { id: true, name: true } },
    },
  });

  if (prerequisites.length === 0) {
    // No prerequisites required
    return {
      isValid: true,
      missingPrerequisites: [],
      satisfiedPrerequisites: [],
      pendingPrerequisites: [],
      rejectedPrerequisites: [],
      message: messages.license.noPrerequisitesRequired(),
    };
  }

  // Get student's existing licenses (verified only)
  const verifiedLicenses = await prisma.studentExistingLicense.findMany({
    where: {
      student_id: studentId,
      status: LicenseVerificationStatus.VERIFIED,
      deleted_at: null,
    },
    include: {
      class: { select: { id: true, name: true } },
    },
  });

  // Get student's pending licenses (not yet verified)
  const pendingLicenses = await prisma.studentExistingLicense.findMany({
    where: {
      student_id: studentId,
      status: LicenseVerificationStatus.PENDING,
      deleted_at: null,
    },
    include: {
      class: { select: { id: true, name: true } },
    },
  });

  // Get student's rejected licenses
  const rejectedLicenses = await prisma.studentExistingLicense.findMany({
    where: {
      student_id: studentId,
      status: LicenseVerificationStatus.REJECTED,
      deleted_at: null,
    },
    include: {
      class: { select: { id: true, name: true } },
    },
  });

  // Also check student's current assigned classes that are completed
  const completedClasses = await prisma.trainingProgress.findMany({
    where: {
      student_id: studentId,
      status: "COMPLETED",
      deleted_at: null,
    },
    select: {
      class_id: true,
      class: { select: { id: true, name: true } },
      updated_at: true,
    },
  });

  const missingPrerequisites: PrerequisiteValidationResult["missingPrerequisites"] = [];
  const satisfiedPrerequisites: PrerequisiteValidationResult["satisfiedPrerequisites"] = [];
  const pendingPrerequisites: PrerequisiteValidationResult["pendingPrerequisites"] = [];
  const rejectedPrerequisites: PrerequisiteValidationResult["rejectedPrerequisites"] = [];

  for (const prereq of prerequisites) {
    if (!prereq.required_class) {
      continue;
    }

    // Check if student has this prerequisite license (verified)
    const verifiedLicense = verifiedLicenses.find(l => l.class_id === prereq.required_class_id);
    const completedClass = completedClasses.find(c => c.class_id === prereq.required_class_id);
    const pendingLicense = pendingLicenses.find(l => l.class_id === prereq.required_class_id);

    if (verifiedLicense || completedClass) {
      // Check holding period if required
      if (prereq.min_months_held && prereq.min_months_held > 0) {
        const issueDate = verifiedLicense?.issue_date || completedClass?.updated_at;
        if (issueDate) {
          const monthsHeld = monthsBetween(new Date(issueDate), new Date());
          if (monthsHeld < prereq.min_months_held) {
            missingPrerequisites.push({
              classId: prereq.required_class.id,
              className: prereq.required_class.name,
              minMonthsHeld: prereq.min_months_held,
              currentMonthsHeld: monthsHeld,
            });
            continue;
          }
        }
      }

      satisfiedPrerequisites.push({
        classId: prereq.required_class.id,
        className: prereq.required_class.name,
      });
    } else if (pendingLicense) {
      // License exists but is pending verification
      pendingPrerequisites.push({
        classId: prereq.required_class.id,
        className: prereq.required_class.name,
      });
    } else {
      // Check if there's a rejected license for this prerequisite
      const rejectedLicense = rejectedLicenses.find(l => l.class_id === prereq.required_class_id);
      if (rejectedLicense) {
        rejectedPrerequisites.push({
          classId: prereq.required_class.id,
          className: prereq.required_class.name,
          rejectionReason: rejectedLicense.rejection_reason,
          rejectedAt: rejectedLicense.verified_at,
        });
      }
      missingPrerequisites.push({
        classId: prereq.required_class.id,
        className: prereq.required_class.name,
        minMonthsHeld: prereq.min_months_held ?? undefined,
      });
    }
  }

  // Check if at least one prerequisite path is satisfied
  // (some classes have multiple paths, e.g., A can be reached directly at 24 or via A2 at 20)
  const isValid = missingPrerequisites.length === 0 || satisfiedPrerequisites.length > 0;

  return {
    isValid,
    missingPrerequisites,
    satisfiedPrerequisites,
    pendingPrerequisites,
    rejectedPrerequisites,
    message: isValid
      ? undefined
      : messages.license.missingPrerequisites(
          missingPrerequisites.map(p => p.className).join(", ")
        ),
  };
}

// ============================================================================
// Credit Calculation
// ============================================================================

/**
 * Calculate training hour reductions based on existing licenses.
 *
 * @param studentId - The student's ID
 * @param classId - The target license class ID
 * @param language - Optional language for messages
 * @returns Array of CreditCalculationResult for each training type
 */
export async function calculateCreditReductions(
  studentId: string,
  classId: string,
  language?: string
): Promise<CreditCalculationResult[]> {
  const lang = (language === "de" ? "de" : "en") as "en" | "de";

  // Get training hours for the target class
  const trainingHours = await prisma.trainingHours.findMany({
    where: {
      class_id: classId,
      deleted_at: null,
      archived_at: null,
    },
  });

  if (trainingHours.length === 0) {
    return [];
  }

  // Get student's existing verified licenses
  const existingLicenses = await prisma.studentExistingLicense.findMany({
    where: {
      student_id: studentId,
      status: LicenseVerificationStatus.VERIFIED,
      deleted_at: null,
    },
    select: { class_id: true, issue_date: true },
  });

  // Get credit rules that apply
  const creditRules = await prisma.licenseCreditRule.findMany({
    where: {
      target_class_id: classId,
      source_class_id: { in: existingLicenses.map(l => l.class_id) },
      deleted_at: null,
      is_active: true,
    },
    include: {
      source_class: { select: { name: true } },
    },
  });

  const results: CreditCalculationResult[] = [];

  for (const th of trainingHours) {
    // Find applicable credit rule for this training type
    const applicableRule = creditRules.find(r => r.training_type === th.type);

    let creditApplied = 0;
    let creditRule: CreditCalculationResult["creditRule"] | undefined;

    if (applicableRule) {
      // Check holding period if required
      let meetsHoldingPeriod = true;
      if (applicableRule.min_months_held) {
        const license = existingLicenses.find(l => l.class_id === applicableRule.source_class_id);
        if (license) {
          const monthsHeld = monthsBetween(new Date(license.issue_date), new Date());
          meetsHoldingPeriod = monthsHeld >= applicableRule.min_months_held;
        }
      }

      if (meetsHoldingPeriod) {
        switch (applicableRule.credit_type) {
          case CreditRuleType.WAIVE:
            creditApplied = th.mandatory_hours;
            break;
          case CreditRuleType.REDUCE_HOURS:
            creditApplied = Math.min(applicableRule.credit_value, th.mandatory_hours);
            break;
          case CreditRuleType.REDUCE_PERCENT:
            creditApplied = Math.floor((th.mandatory_hours * applicableRule.credit_value) / 100);
            break;
        }

        creditRule = {
          sourceClassName: applicableRule.source_class.name,
          creditType: applicableRule.credit_type,
          creditValue: applicableRule.credit_value,
          description: applicableRule.description ?? undefined,
        };
      }
    }

    results.push({
      trainingType: th.type,
      originalHours: th.mandatory_hours,
      creditApplied,
      finalHours: Math.max(0, th.mandatory_hours - creditApplied),
      creditRule,
      trainingTypeName: localizeTrainingHoursType(th.type, lang),
    });
  }

  return results;
}

// ============================================================================
// Compliance Document Validation
// ============================================================================

/**
 * Get required compliance documents for a license class.
 * Based on German regulations:
 * - All classes: First Aid, Eye Test, Biometric Photo
 * - C/D classes: Full medical exam (Eye Test Group 2)
 */
function getRequiredDocuments(className: string): ComplianceDocumentType[] {
  const baseDocuments = [ComplianceDocumentType.FIRST_AID, ComplianceDocumentType.BIOMETRIC_PHOTO];

  // C, CE, C1, C1E, D, DE, D1, D1E require Group 2 eye test and medical exam
  const professionalClasses = ["C", "CE", "C1", "C1E", "D", "DE", "D1", "D1E"];
  if (professionalClasses.includes(className.toUpperCase())) {
    return [
      ...baseDocuments,
      ComplianceDocumentType.EYE_TEST_GROUP2,
      ComplianceDocumentType.MEDICAL_EXAM,
    ];
  }

  // All other classes (A, B, etc.) require Group 1 eye test
  return [...baseDocuments, ComplianceDocumentType.EYE_TEST_GROUP1];
}

/**
 * Check if a compliance document is expired.
 * Validity periods:
 * - First Aid: Lifetime (no expiry)
 * - Eye Test Group 1: 2 years
 * - Eye Test Group 2: 5 years
 * - Medical Exam: 5 years
 * - Biometric Photo: 1 year (for application purposes)
 */
function isDocumentExpired(type: ComplianceDocumentType, expiryDate: Date | null): boolean {
  // First Aid never expires
  if (type === ComplianceDocumentType.FIRST_AID) {
    return false;
  }

  if (!expiryDate) {
    return false; // No expiry set
  }

  return new Date(expiryDate) < new Date();
}

/**
 * Validate compliance documents for a student and license class.
 *
 * @param studentId - The student's ID
 * @param classId - The license class ID
 * @param language - Optional language for messages
 * @returns ComplianceValidationResult with document status details
 */
export async function validateComplianceDocuments(
  studentId: string,
  classId: string,
  language?: string
): Promise<ComplianceValidationResult> {
  const messages = getMessages(language);

  // Get the class name
  const licenseClass = await prisma.class.findUnique({
    where: { id: classId },
    select: { name: true },
  });

  if (!licenseClass) {
    throw new BadRequestError(messages.license.classNotFound());
  }

  const requiredDocuments = getRequiredDocuments(licenseClass.name);

  // Get student's compliance documents
  const studentDocuments = await prisma.studentComplianceDocument.findMany({
    where: {
      student_id: studentId,
      deleted_at: null,
    },
  });

  const documentResults: ComplianceValidationResult["documents"] = [];
  const missingDocuments: ComplianceDocumentType[] = [];
  const expiredDocuments: ComplianceDocumentType[] = [];
  const lang = (language === "de" ? "de" : "en") as "en" | "de";

  for (const docType of requiredDocuments) {
    const studentDoc = studentDocuments.find(d => d.document_type === docType);

    if (!studentDoc) {
      documentResults.push({
        type: docType,
        typeName: localizeComplianceDocumentType(docType, lang),
        required: true,
        status: "missing",
      });
      missingDocuments.push(docType);
    } else {
      const isExpired = isDocumentExpired(docType, studentDoc.expiry_date);

      let status: "pending" | "verified" | "expired" | "rejected";
      if (isExpired) {
        status = "expired";
        expiredDocuments.push(docType);
      } else if (studentDoc.status === ComplianceDocumentStatus.VERIFIED) {
        status = "verified";
      } else if (studentDoc.status === ComplianceDocumentStatus.REJECTED) {
        status = "rejected";
        missingDocuments.push(docType);
      } else {
        status = "pending";
      }

      documentResults.push({
        type: docType,
        typeName: localizeComplianceDocumentType(docType, lang),
        required: true,
        status,
        expiryDate: studentDoc.expiry_date,
        isExpired,
      });
    }
  }

  const isValid = missingDocuments.length === 0 && expiredDocuments.length === 0;
  const missingDocumentNames = localizeComplianceDocumentTypes(missingDocuments, lang);
  const expiredDocumentNames = localizeComplianceDocumentTypes(expiredDocuments, lang);

  return {
    isValid,
    documents: documentResults,
    missingDocuments,
    missingDocumentNames,
    expiredDocuments,
    expiredDocumentNames,
    message: isValid
      ? undefined
      : messages.license.missingOrExpiredDocuments(
          [...missingDocumentNames, ...expiredDocumentNames].join(", ")
        ),
  };
}

// ============================================================================
// Pre-Registration Eligibility Validation
// ============================================================================

/**
 * Result for pre-registration eligibility check
 */
export interface PreRegistrationEligibilityResult {
  eligible: boolean;
  classes: ClassEligibilityResult[];
  warnings: string[];
  errors: string[];
}

export interface ClassEligibilityResult {
  class_id: string;
  class_name: string;
  eligible: boolean;
  canStartTraining: boolean;
  canTakeExam: boolean;
  studentAge: number;
  minAge: number;
  examMinAge: number;
  allowsBf17: boolean;
  bf17Eligible: boolean;
  prerequisitesMet: boolean;
  missingPrerequisites: {
    class_id: string;
    class_name: string;
  }[];
  creditReductions: {
    trainingType: string;
    originalHours: number;
    creditedHours: number;
    finalHours: number;
    fromClass: string;
  }[];
}

interface ExistingLicenseInput {
  class_id: string;
  issue_date: string;
}

/**
 * Validate eligibility before student registration.
 * This function does NOT require an existing student - it validates based on birthday and existing licenses.
 *
 * @param birthday - Student's birthday (ISO format or DD.MM.YYYY)
 * @param classIds - Array of license class IDs to check
 * @param existingLicenses - Optional array of licenses the student already holds
 * @param language - Optional language for messages
 * @returns Pre-registration eligibility result
 */
export async function validatePreRegistrationEligibility(
  birthday: string,
  classIds: string[],
  existingLicenses: ExistingLicenseInput[] = [],
  language?: string
): Promise<PreRegistrationEligibilityResult> {
  const messages = getMessages(language);
  const warnings: string[] = [];
  const errors: string[] = [];
  const classResults: ClassEligibilityResult[] = [];

  const studentAge = calculateAge(birthday);

  // Get all target classes
  const targetClasses = await prisma.class.findMany({
    where: {
      id: { in: classIds },
      deleted_at: null,
    },
    select: { id: true, name: true },
  });

  // Build a map of existing license class IDs for quick lookup
  const existingLicenseClassIds = new Set(existingLicenses.map(l => l.class_id));

  for (const targetClass of targetClasses) {
    // Get prerequisites for this class
    const prerequisites = await prisma.licensePrerequisite.findMany({
      where: {
        target_class_id: targetClass.id,
        deleted_at: null,
        is_active: true,
      },
      include: {
        required_class: { select: { id: true, name: true } },
      },
    });

    // Get base prerequisite (without required_class) for age requirements
    const basePrereq =
      prerequisites.find(p => p.required_class_id === null) ||
      prerequisites.sort((a, b) => a.min_age - b.min_age)[0];

    const minAge = basePrereq?.min_age ?? 0;
    const examMinAge = basePrereq?.exam_min_age ?? 0;
    const allowsBf17 = basePrereq?.allows_bf17 ?? false;

    const canStartTraining = studentAge >= minAge;
    const canTakeExam = studentAge >= examMinAge;

    // Check BF17 eligibility (age 17 and class supports BF17)
    const bf17Eligible = allowsBf17 && studentAge >= 17 && studentAge < 18;

    // Check prerequisites
    const requiredPrereqs = prerequisites.filter(p => p.required_class_id !== null);
    const missingPrerequisites: ClassEligibilityResult["missingPrerequisites"] = [];

    for (const prereq of requiredPrereqs) {
      if (prereq.required_class && !existingLicenseClassIds.has(prereq.required_class_id!)) {
        missingPrerequisites.push({
          class_id: prereq.required_class.id,
          class_name: prereq.required_class.name,
        });
      }
    }

    const prerequisitesMet = missingPrerequisites.length === 0;

    // Calculate credit reductions based on existing licenses
    const creditReductions: ClassEligibilityResult["creditReductions"] = [];

    for (const existingLicense of existingLicenses) {
      // Find credit rules from this existing license to the target class
      const creditRules = await prisma.licenseCreditRule.findMany({
        where: {
          source_class_id: existingLicense.class_id,
          target_class_id: targetClass.id,
          is_active: true,
          deleted_at: null,
        },
        include: {
          source_class: { select: { id: true, name: true } },
        },
      });

      // Get training hours for the target class
      const trainingHours = await prisma.trainingHours.findMany({
        where: {
          class_id: targetClass.id,
          deleted_at: null,
        },
      });

      for (const rule of creditRules) {
        const trainingHour = trainingHours.find(th => th.type === rule.training_type);
        const originalHours = trainingHour?.mandatory_hours ?? 0;

        let creditedHours = 0;
        if (rule.credit_type === CreditRuleType.REDUCE_PERCENT) {
          creditedHours = Math.round(originalHours * (rule.credit_value / 100));
        } else if (rule.credit_type === CreditRuleType.REDUCE_HOURS) {
          creditedHours = rule.credit_value;
        } else if (rule.credit_type === CreditRuleType.WAIVE) {
          creditedHours = originalHours;
        }

        if (creditedHours > 0) {
          creditReductions.push({
            trainingType: rule.training_type,
            originalHours,
            creditedHours,
            finalHours: Math.max(0, originalHours - creditedHours),
            fromClass: rule.source_class?.name ?? "Unknown",
          });
        }
      }
    }

    const eligible = canStartTraining && (prerequisitesMet || requiredPrereqs.length === 0);

    classResults.push({
      class_id: targetClass.id,
      class_name: targetClass.name,
      eligible,
      canStartTraining,
      canTakeExam,
      studentAge,
      minAge,
      examMinAge,
      allowsBf17,
      bf17Eligible,
      prerequisitesMet,
      missingPrerequisites,
      creditReductions,
    });

    // Collect warnings and errors
    if (!canStartTraining) {
      errors.push(messages.license.ageRequirementNotMet(minAge, studentAge));
    }

    if (!prerequisitesMet && requiredPrereqs.length > 0) {
      const missingNames = missingPrerequisites.map(p => p.class_name).join(", ");
      warnings.push(messages.license.missingPrerequisites(missingNames));
    }

    if (bf17Eligible) {
      warnings.push(messages.license.bf17Eligible());
    }

    if (creditReductions.length > 0) {
      const creditInfo = creditReductions
        .map(c => `${c.trainingType}: ${c.creditedHours}h credited from ${c.fromClass}`)
        .join("; ");
      warnings.push(messages.license.trainingCreditsApply(creditInfo));
    }
  }

  const overallEligible = classResults.every(c => c.eligible);

  return {
    eligible: overallEligible,
    classes: classResults,
    warnings,
    errors,
  };
}

// ============================================================================
// Full Validation
// ============================================================================

/**
 * Perform full validation for a student enrolling in a license class.
 * Combines age, prerequisite, and compliance validations.
 *
 * @param studentId - The student's ID
 * @param classId - The license class ID
 * @param options - Validation options
 * @returns FullValidationResult with all validation details
 */
export async function performFullValidation(
  studentId: string,
  classId: string,
  options: {
    language?: string;
    skipComplianceCheck?: boolean; // Allow enrollment without all documents
    skipPrerequisiteCheck?: boolean; // For combined training
  } = {}
): Promise<FullValidationResult> {
  const messages = getMessages(options.language);
  const warnings: string[] = [];
  const errors: string[] = [];

  // Run all validations in parallel
  const [ageValidation, prerequisiteValidation, complianceValidation, creditCalculations] =
    await Promise.all([
      validateStudentAge(studentId, classId, options.language),
      validatePrerequisites(studentId, classId, options.language),
      validateComplianceDocuments(studentId, classId, options.language),
      calculateCreditReductions(studentId, classId, options.language),
    ]);

  // Collect errors and warnings
  if (!ageValidation.isValid) {
    errors.push(
      ageValidation.message ||
        messages.license.ageRequirementNotMet(ageValidation.minAgeToStart, ageValidation.studentAge)
    );
  }

  if (!prerequisiteValidation.isValid && !options.skipPrerequisiteCheck) {
    errors.push(
      prerequisiteValidation.message ||
        messages.license.missingPrerequisites(
          prerequisiteValidation.missingPrerequisites.map(p => p.className).join(", ")
        )
    );
  } else if (!prerequisiteValidation.isValid) {
    warnings.push(messages.license.prerequisiteCheckSkipped(prerequisiteValidation.message || ""));
  }

  if (!complianceValidation.isValid && !options.skipComplianceCheck) {
    warnings.push(
      complianceValidation.message ||
        messages.license.missingOrExpiredDocuments(complianceValidation.missingDocuments.join(", "))
    );
  }

  // Add warning for pending prerequisite licenses that need verification
  if (prerequisiteValidation.pendingPrerequisites.length > 0) {
    const pendingNames = prerequisiteValidation.pendingPrerequisites
      .map(p => p.className)
      .join(", ");
    warnings.push(messages.license.pendingLicenseVerification(pendingNames));
  }

  // Add error for rejected licenses - student needs to re-submit
  if (prerequisiteValidation.rejectedPrerequisites.length > 0) {
    const rejectedNames = prerequisiteValidation.rejectedPrerequisites
      .map(p => p.className)
      .join(", ");
    errors.push(messages.license.rejectedLicenseVerification(rejectedNames));
  }

  // Add credit rule information as warnings
  for (const credit of creditCalculations) {
    if (credit.creditRule) {
      warnings.push(
        `${credit.trainingType}: ${credit.creditApplied} hours credited from ${credit.creditRule.sourceClassName} license`
      );
    }
  }

  const isValid = errors.length === 0;
  const canStartTraining =
    ageValidation.canStartTraining &&
    (prerequisiteValidation.isValid || !!options.skipPrerequisiteCheck);
  const canTakeExam =
    ageValidation.canTakeExam && complianceValidation.isValid && prerequisiteValidation.isValid;

  return {
    isValid,
    canStartTraining,
    canTakeExam,
    ageValidation,
    prerequisiteValidation,
    complianceValidation,
    creditCalculations,
    warnings,
    errors,
  };
}

// ============================================================================
// Exam Booking Eligibility
// ============================================================================

/**
 * Result for exam booking eligibility check
 */
export interface ExamEligibilityResult {
  canBook: boolean;
  reasons: string[];
  checks: {
    ageCheck: { passed: boolean; message?: string };
    complianceCheck: { passed: boolean; message?: string };
    prerequisiteCheck: { passed: boolean; message?: string };
    duplicateCheck: { passed: boolean; message?: string };
    applicationCheck: { passed: boolean; message?: string };
    trainingProgressCheck: { passed: boolean; message?: string };
    documentSignatureCheck: { passed: boolean; message?: string };
  };
}

/**
 * Check if a student is eligible to book an exam for a specific class and exam type.
 * This performs all required checks:
 * - Age validation (must meet exam_min_age)
 * - Compliance documents (First Aid, Eye Test, Biometric Photo)
 * - Prerequisites (required prior licenses)
 * - Duplicate booking check (no pending exam for same class/type)
 * - License application status (must be approved for exam)
 * - Training progress (must have completed required training)
 * - Document signature check (required documents must be signed)
 *
 * @param studentId - The student's ID
 * @param classId - The license class ID
 * @param examType - The exam type (THEORY or PRACTICAL)
 * @param language - Optional language for messages
 * @returns ExamEligibilityResult with canBook status and reasons
 */
export async function checkExamEligibility(
  studentId: string,
  classId: string,
  examType: "THEORY" | "PRACTICAL",
  language?: string
): Promise<ExamEligibilityResult> {
  const messages = getMessages(language);
  const reasons: string[] = [];

  const checks: ExamEligibilityResult["checks"] = {
    ageCheck: { passed: true },
    complianceCheck: { passed: true },
    prerequisiteCheck: { passed: true },
    duplicateCheck: { passed: true },
    applicationCheck: { passed: true },
    trainingProgressCheck: { passed: true },
    documentSignatureCheck: { passed: true },
  };

  // Get class info for display
  const licenseClass = await prisma.class.findUnique({
    where: { id: classId },
    select: { id: true, name: true },
  });

  if (!licenseClass) {
    return {
      canBook: false,
      reasons: [messages.license.classNotFound()],
      checks,
    };
  }

  // 1. Age Check
  try {
    const ageValidation = await validateStudentAge(studentId, classId, language);
    if (!ageValidation.canTakeExam) {
      checks.ageCheck = {
        passed: false,
        message: messages.license.examAgeNotMet(
          ageValidation.minAgeForExam,
          ageValidation.studentAge
        ),
      };
      reasons.push(checks.ageCheck.message);
    }
  } catch (error) {
    checks.ageCheck = { passed: false, message: String(error) };
    reasons.push(checks.ageCheck.message);
  }

  // 2. Compliance Documents Check
  try {
    const complianceValidation = await validateComplianceDocuments(studentId, classId, language);
    if (!complianceValidation.isValid) {
      checks.complianceCheck = {
        passed: false,
        message:
          complianceValidation.message ||
          messages.license.missingOrExpiredDocuments(
            [
              ...complianceValidation.missingDocumentNames,
              ...complianceValidation.expiredDocumentNames,
            ].join(", ")
          ),
      };
      reasons.push(checks.complianceCheck.message!);
    }
  } catch (error) {
    checks.complianceCheck = { passed: false, message: String(error) };
    reasons.push(checks.complianceCheck.message);
  }

  // 3. Prerequisites Check
  try {
    const prereqValidation = await validatePrerequisites(studentId, classId, language);
    if (!prereqValidation.isValid) {
      checks.prerequisiteCheck = {
        passed: false,
        message:
          prereqValidation.message ||
          messages.license.missingPrerequisites(
            prereqValidation.missingPrerequisites.map(p => p.className).join(", ")
          ),
      };
      reasons.push(checks.prerequisiteCheck.message!);
    }
  } catch (error) {
    checks.prerequisiteCheck = { passed: false, message: String(error) };
    reasons.push(checks.prerequisiteCheck.message);
  }

  // 4. Duplicate Booking Check - no pending or already passed exam for same class/type
  // Check for pending exam (result: null)
  const pendingExam = await prisma.studentExam.findFirst({
    where: {
      student_id: studentId,
      class_id: classId,
      exam_type: examType,
      result: null, // No result yet = pending
      deleted_at: null,
    },
    select: { id: true, scheduled_date: true },
  });

  if (pendingExam) {
    const examTypeName = examType === "THEORY" ? "Theory" : "Practical";
    const dateStr = formatDate(pendingExam.scheduled_date);
    checks.duplicateCheck = {
      passed: false,
      message: messages.license.duplicateExamBooking(examTypeName, licenseClass.name, dateStr),
    };
    reasons.push(checks.duplicateCheck.message);
  }

  // Check for already passed exam - student cannot retake an exam they already passed
  if (checks.duplicateCheck.passed) {
    const passedExam = await prisma.studentExam.findFirst({
      where: {
        student_id: studentId,
        class_id: classId,
        exam_type: examType,
        result: "PASSED",
        deleted_at: null,
      },
      select: { id: true, actual_date: true, scheduled_date: true },
    });

    if (passedExam) {
      const examTypeName = examType === "THEORY" ? "Theory" : "Practical";
      const passedDate = formatDate(passedExam.actual_date || passedExam.scheduled_date);
      checks.duplicateCheck = {
        passed: false,
        message: messages.license.examAlreadyPassed(examTypeName, licenseClass.name, passedDate),
      };
      reasons.push(checks.duplicateCheck.message);
    }
  }

  // 5. License Application Check - must have approved and non-expired application for exam
  const application = await prisma.licenseApplication.findFirst({
    where: {
      student_id: studentId,
      class_id: classId,
      deleted_at: null,
    },
    select: { status: true, expiry_date: true },
  });

  if (!application || application.status !== "APPROVED") {
    const statusMsg = !application
      ? messages.license.noLicenseApplication()
      : messages.license.applicationNotApproved(application.status);
    checks.applicationCheck = {
      passed: false,
      message: statusMsg,
    };
    reasons.push(checks.applicationCheck.message);
  } else if (application.expiry_date && new Date(application.expiry_date) < new Date()) {
    // Application is approved but expired
    const expiryDate = formatDate(application.expiry_date);
    checks.applicationCheck = {
      passed: false,
      message: messages.license.applicationExpired(expiryDate),
    };
    reasons.push(checks.applicationCheck.message);
  }

  // 6. Training Progress Check
  // For THEORY: check theory training completion
  // For PRACTICAL: check driving training + theory exam passed
  // Using actual TrainingHoursType enum values from schema
  const trainingTypes: TrainingHoursType[] =
    examType === "THEORY"
      ? [TrainingHoursType.THEORY]
      : [
          TrainingHoursType.PRACTICAL,
          TrainingHoursType.SPECIAL_HIGHWAY,
          TrainingHoursType.SPECIAL_RURAL,
          TrainingHoursType.SPECIAL_NIGHT,
        ];

  const trainingProgress = await prisma.trainingProgress.findMany({
    where: {
      student_id: studentId,
      class_id: classId,
      type: { in: trainingTypes },
      deleted_at: null,
    },
    select: { type: true, status: true, completed_hours: true, mandatory_hours: true },
  });

  // Check if training is complete or has sufficient hours
  const incompleteTraining = trainingProgress.filter(
    tp => tp.status !== "COMPLETED" && tp.completed_hours < tp.mandatory_hours
  );

  const lang = normalizeLanguage(language);

  if (incompleteTraining.length > 0) {
    const incomplete = incompleteTraining
      .map(
        tp =>
          `${localizeTrainingHoursType(tp.type, lang)}: ${tp.completed_hours}/${tp.mandatory_hours}h`
      )
      .join(", ");
    checks.trainingProgressCheck = {
      passed: false,
      message: messages.license.trainingNotCompleted(incomplete),
    };
    reasons.push(checks.trainingProgressCheck.message);
  }

  // For practical exam, also check that theory exam is passed
  if (examType === "PRACTICAL") {
    const theoryExamPassed = await prisma.studentExam.findFirst({
      where: {
        student_id: studentId,
        class_id: classId,
        exam_type: "THEORY",
        result: "PASSED",
        deleted_at: null,
      },
    });

    if (!theoryExamPassed) {
      const msg = messages.license.theoryExamRequired();
      if (checks.trainingProgressCheck.passed) {
        checks.trainingProgressCheck = { passed: false, message: msg };
        reasons.push(msg);
      } else {
        checks.trainingProgressCheck.message += `; ${msg}`;
      }
    }
  }

  // 7. Document Signature Check - required documents must be signed
  const requiredTemplateTypes: DocumentType[] = [
    DocumentType.TRAINING_CONTRACT,
    DocumentType.DATA_PROTECTION,
    DocumentType.TERMS_AND_CONDITIONS,
  ];
  const unsignedDocuments = await prisma.studentDocument.findMany({
    where: {
      student_id: studentId,
      status: { not: "SIGNED" },
      deleted_at: null,
      template: {
        document_type: { in: requiredTemplateTypes },
      },
    },
    include: {
      template: {
        select: { document_type: true, name: true },
      },
    },
  });

  if (unsignedDocuments.length > 0) {
    const unsignedTypes = unsignedDocuments
      .map(d => {
        // Prefer template name, but fall back to localized document type
        if (d.template?.name) {
          return d.template.name;
        }
        if (d.template?.document_type) {
          return localizeDocumentType(d.template.document_type as DocumentType, lang);
        }
        return null;
      })
      .filter(Boolean)
      .join(", ");
    checks.documentSignatureCheck = {
      passed: false,
      message: messages.license.documentsNotSigned(unsignedTypes),
    };
    reasons.push(checks.documentSignatureCheck.message);
  }

  const canBook = reasons.length === 0;

  return {
    canBook,
    reasons,
    checks,
  };
}

// ============================================================================
// Service Export
// ============================================================================

export const licenseValidationService = {
  validateStudentAge,
  validatePrerequisites,
  calculateCreditReductions,
  validateComplianceDocuments,
  performFullValidation,
  validatePreRegistrationEligibility,
  checkExamEligibility,
  // Utility exports
  calculateAge,
  monthsBetween,
  getRequiredDocuments,
  isDocumentExpired,
};

export default licenseValidationService;
