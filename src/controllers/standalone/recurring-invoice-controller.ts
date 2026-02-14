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
export const getRecurringSchedulesController: RequestHandler = asyncHandler(async (req, res) => {
  const { business_id, status, customer_id, limit, offset, page } = req.query;

  if (!business_id) {
    res.status(400).json({
      success: false,
      message: "business_id is required",
    });
    return;
  }

  const limitNum = limit ? parseInt(limit as string, 10) : 10;
  const pageNum = page ? parseInt(page as string, 10) : 1;
  const offsetNum = offset ? parseInt(offset as string, 10) : (pageNum - 1) * limitNum;

  const result = await getAllRecurringSchedulesService({
    business_id: business_id as string,
    status: status as RecurringScheduleStatus | undefined,
    customer_id: customer_id as string | undefined,
    limit: limitNum,
    offset: offsetNum,
  });

  res.status(200).json({
    success: true,
    data: {
      schedules: result.data,
      total: result.total,
      page: pageNum,
      limit: limitNum,
    },
  });
});

/**
 * Get a single recurring schedule
 */
export const getRecurringScheduleController: RequestHandler = asyncHandler(async (req, res) => {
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
});

/**
 * Create a new recurring schedule
 */
export const createRecurringScheduleController: RequestHandler = asyncHandler(async (req, res) => {
  const schedule = await createRecurringScheduleService(req.body);

  res.status(201).json({
    success: true,
    data: schedule,
  });
});

/**
 * Update a recurring schedule
 */
export const updateRecurringScheduleController: RequestHandler = asyncHandler(async (req, res) => {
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
});

/**
 * Pause a recurring schedule
 */
export const pauseRecurringScheduleController: RequestHandler = asyncHandler(async (req, res) => {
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
});

/**
 * Resume a paused schedule
 */
export const resumeRecurringScheduleController: RequestHandler = asyncHandler(async (req, res) => {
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
});

/**
 * Cancel a recurring schedule
 */
export const cancelRecurringScheduleController: RequestHandler = asyncHandler(async (req, res) => {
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
});

/**
 * Manually generate an invoice from a schedule
 */
export const generateInvoiceController: RequestHandler = asyncHandler(async (req, res) => {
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
});
