import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getStudentBenefactorConfigsService,
  getStudentBenefactorConfigService,
  createStudentBenefactorConfigService,
  updateStudentBenefactorConfigService,
  deleteStudentBenefactorConfigService,
  calculateBenefactorCoverage,
} from "@/services/db/fahrschule/studentBenefactorConfigService.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateSuccess } from "@/utils/translate.js";
import { Decimal } from "@prisma/client/runtime/library";

/**
 * @desc    Get all benefactor configs for a student
 * @route   GET /api/v1/fahrschule/students/:studentId/benefactor-configs
 * @access  Private
 */
export const getStudentBenefactorConfigsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { studentId } = req.params;
      const configs = await getStudentBenefactorConfigsService(studentId);

      res.json({
        success: true,
        data: configs,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Get single benefactor config
 * @route   GET /api/v1/fahrschule/benefactor-configs/:id
 * @access  Private
 */
export const getStudentBenefactorConfigController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const config = await getStudentBenefactorConfigService(id);

      res.json({
        success: true,
        data: config,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Create a new benefactor config for a student
 * @route   POST /api/v1/fahrschule/students/:studentId/benefactor-configs
 * @access  Private (Admin)
 */
export const createStudentBenefactorConfigController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { studentId } = req.params;

      const config = await createStudentBenefactorConfigService({
        student_id: studentId,
        ...req.body,
      });

      res.status(201).json({
        success: true,
        message: translateSuccess("benefactor.config_created", language),
        data: config,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Update a benefactor config
 * @route   PUT /api/v1/fahrschule/benefactor-configs/:id
 * @access  Private (Admin)
 */
export const updateStudentBenefactorConfigController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id } = req.params;

      const config = await updateStudentBenefactorConfigService(id, req.body);

      res.json({
        success: true,
        message: translateSuccess("benefactor.config_updated", language),
        data: config,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Delete (soft) a benefactor config
 * @route   DELETE /api/v1/fahrschule/benefactor-configs/:id
 * @access  Private (Admin)
 */
export const deleteStudentBenefactorConfigController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id } = req.params;

      await deleteStudentBenefactorConfigService(id);

      res.json({
        success: true,
        message: translateSuccess("benefactor.config_deleted", language),
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Calculate benefactor coverage for a line item
 * @route   POST /api/v1/fahrschule/students/:studentId/calculate-coverage
 * @access  Private
 */
export const calculateBenefactorCoverageController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { studentId } = req.params;
      const { line_item } = req.body;

      const coverageBreakdown = await calculateBenefactorCoverage(
        studentId,
        new Decimal(line_item.line_total),
        line_item.category
      );

      res.json({
        success: true,
        data: coverageBreakdown,
      });
    } catch (error) {
      next(error);
    }
  }
);
