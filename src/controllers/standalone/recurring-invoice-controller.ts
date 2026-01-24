/**
 * Recurring Invoice Controller
 * Handles recurring invoice schedule endpoints
 */

import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllRecurringSchedulesService,
  getRecurringScheduleService,
  createRecurringScheduleService,
  updateRecurringScheduleService,
  pauseRecurringScheduleService,
  resumeRecurringScheduleService,
  cancelRecurringScheduleService,
  generateInvoiceFromScheduleService,
} from "@/services/db/standalone/recurringInvoiceService.js";
import { RecurringScheduleStatus } from "@prisma/client";

/**
 * Get all recurring schedules for a business
 */
export const getRecurringSchedulesController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { business_id, status, customer_id, limit, offset } = req.query;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const result = await getAllRecurringSchedulesService({
        business_id: business_id as string,
        status: status as RecurringScheduleStatus | undefined,
        customer_id: customer_id as string | undefined,
        limit: limit ? parseInt(limit as string, 10) : undefined,
        offset: offset ? parseInt(offset as string, 10) : undefined,
      });

      res.status(200).json({
        success: true,
        data: result.data,
        total: result.total,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get a single recurring schedule
 */
export const getRecurringScheduleController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { business_id } = req.query;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const schedule = await getRecurringScheduleService(id, business_id as string);

      res.status(200).json({
        success: true,
        data: schedule,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Create a new recurring schedule
 */
export const createRecurringScheduleController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const schedule = await createRecurringScheduleService(req.body);

      res.status(201).json({
        success: true,
        data: schedule,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Update a recurring schedule
 */
export const updateRecurringScheduleController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { business_id, ...updateData } = req.body;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const schedule = await updateRecurringScheduleService(id, business_id, updateData);

      res.status(200).json({
        success: true,
        data: schedule,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Pause a recurring schedule
 */
export const pauseRecurringScheduleController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { business_id } = req.body;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const schedule = await pauseRecurringScheduleService(id, business_id);

      res.status(200).json({
        success: true,
        data: schedule,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Resume a paused schedule
 */
export const resumeRecurringScheduleController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { business_id } = req.body;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const schedule = await resumeRecurringScheduleService(id, business_id);

      res.status(200).json({
        success: true,
        data: schedule,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Cancel a recurring schedule
 */
export const cancelRecurringScheduleController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { business_id } = req.body;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const schedule = await cancelRecurringScheduleService(id, business_id);

      res.status(200).json({
        success: true,
        data: schedule,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Manually generate an invoice from a schedule
 */
export const generateInvoiceController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const { business_id } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    // Verify schedule belongs to business
    await getRecurringScheduleService(id, business_id);

    const result = await generateInvoiceFromScheduleService(id);

    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});
