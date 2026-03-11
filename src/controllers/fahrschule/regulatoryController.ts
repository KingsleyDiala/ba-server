/**
 * Regulatory Controller
 *
 * Exposes German driving school regulatory data (FahrschAusbO, FeV) via REST endpoints:
 * - Grundstoff topic completion status
 * - Theory exam eligibility
 * - Practical exam eligibility
 * - Consolidated regulatory status
 * - Class inclusions per §6 FeV
 */

import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import {
  getGrundstoffCompletionStatus,
  checkTheoryExamEligibility,
  checkPracticalExamEligibility,
  checkB197SchaltkompetenzStatus,
  getDClassRequirements,
  checkTrainingCompletion,
} from "@/services/db/fahrschule/regulatoryValidationService.js";
import { getAllIncludedClasses, getClassesIncluding } from "@/utils/regulatory-helpers.js";

// ============================================================================
// Grundstoff Status
// ============================================================================

/**
 * GET /students/:studentId/classes/:classId/grundstoff-status
 * Returns which of the 12 Grundstoff topics the student has completed.
 */
export const getGrundstoffStatus: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, classId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const status = await getGrundstoffCompletionStatus(studentId, classId);

    res.status(200).json({
      success: true,
      message: rm.regulatory.grundstoffStatusRetrieved(),
      data: status,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Theory Exam Eligibility
// ============================================================================

/**
 * GET /students/:studentId/classes/:classId/theory-eligibility
 * Checks if the student meets all theory requirements for exam registration.
 */
export const getTheoryEligibility: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, classId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const eligibility = await checkTheoryExamEligibility(studentId, classId, language);

    res.status(200).json({
      success: true,
      message: rm.regulatory.theoryEligibilityRetrieved(),
      data: eligibility,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Practical Exam Eligibility
// ============================================================================

/**
 * GET /students/:studentId/classes/:classId/practical-eligibility
 * Checks if the student meets all requirements for practical exam registration.
 */
export const getPracticalEligibility: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, classId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const eligibility = await checkPracticalExamEligibility(studentId, classId, language);

    res.status(200).json({
      success: true,
      message: rm.regulatory.practicalEligibilityRetrieved(),
      data: eligibility,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Consolidated Regulatory Status
// ============================================================================

/**
 * GET /students/:studentId/classes/:classId/regulatory-status
 * Returns a consolidated view of all regulatory requirements for a student/class.
 */
export const getRegulatoryStatus: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, classId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const [grundstoff, theoryEligibility, practicalEligibility] = await Promise.all([
      getGrundstoffCompletionStatus(studentId, classId),
      checkTheoryExamEligibility(studentId, classId, language),
      checkPracticalExamEligibility(studentId, classId, language),
    ]);

    res.status(200).json({
      success: true,
      message: rm.regulatory.regulatoryStatusRetrieved(),
      data: {
        grundstoff,
        theoryEligibility,
        practicalEligibility,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Class Inclusions (§6 FeV)
// ============================================================================

/**
 * GET /classes/:className/inclusions
 * Returns which classes are automatically included when obtaining this class,
 * and which classes include this one.
 */
export const getClassInclusions: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { className } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const included = getAllIncludedClasses(className);
    const includedBy = getClassesIncluding(className);

    res.status(200).json({
      success: true,
      message: rm.regulatory.classInclusionsRetrieved(),
      data: {
        className,
        includes: included,
        includedBy,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// B197 Schaltkompetenz Status
// ============================================================================

/**
 * GET /students/:studentId/classes/:classId/b197-status
 * Returns B197 Schaltkompetenz (manual transmission competency) progress.
 */
export const getB197Status: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, classId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const status = await checkB197SchaltkompetenzStatus(studentId, classId, language);

    res.status(200).json({
      success: true,
      message: rm.regulatory.b197StatusRetrieved(),
      data: status,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// D-Class Dynamic Requirements
// ============================================================================

/**
 * GET /students/:studentId/classes/:className/d-class-requirements
 * Returns adjusted D-class requirements based on student's prerequisite.
 */
export const getDClassDynamicRequirements: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, className } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const requirements = await getDClassRequirements(className, studentId, language);

    res.status(200).json({
      success: true,
      message: rm.regulatory.dClassRequirementsRetrieved(),
      data: requirements,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Training Completion Status
// ============================================================================

/**
 * GET /students/:studentId/classes/:classId/training-completion
 * Checks if all training requirements for a class are complete.
 */
export const getTrainingCompletion: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, classId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const completion = await checkTrainingCompletion(studentId, classId);

    res.status(200).json({
      success: true,
      message: rm.regulatory.trainingCompletionRetrieved(),
      data: completion,
    });
  } catch (error) {
    next(error);
  }
});
