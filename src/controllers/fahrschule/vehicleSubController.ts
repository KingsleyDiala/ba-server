import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getLanguageFromReq,
  createResponseTranslator,
} from "@/utils/response-translation-helper.js";

// ── Availability Exceptions ──────────────────────────────────────
import {
  getVehicleAvailabilityExceptions,
  createVehicleAvailabilityException,
  updateVehicleAvailabilityException,
  deleteVehicleAvailabilityException,
} from "@/services/db/fahrschule/vehicleAvailability.js";

export const getAvailabilityExceptions: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { vehicleId } = req.params;
    const records = await getVehicleAvailabilityExceptions(vehicleId, language);
    res.status(200).json(records);
  } catch (error) {
    next(error);
  }
});

export const createAvailabilityException: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const t = createResponseTranslator(req);
    const accountId = (req as any).account?.id;
    const { vehicleId } = req.params;

    const record = await createVehicleAvailabilityException(
      { ...req.body, vehicle_id: vehicleId },
      accountId,
      language
    );
    res.status(201).json({
      data: record,
      message: t.success("vehicleAvailability.created"),
    });
  } catch (error) {
    next(error);
  }
});

export const updateAvailabilityException: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const t = createResponseTranslator(req);
    const { exceptionId } = req.params;

    const record = await updateVehicleAvailabilityException(exceptionId, req.body, language);
    res.status(200).json({
      data: record,
      message: t.success("vehicleAvailability.updated"),
    });
  } catch (error) {
    next(error);
  }
});

export const deleteAvailabilityException: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const t = createResponseTranslator(req);
    const language = getLanguageFromReq(req);
    const { exceptionId } = req.params;

    await deleteVehicleAvailabilityException(exceptionId, language);
    res.status(200).json({
      message: t.success("vehicleAvailability.deleted"),
    });
  } catch (error) {
    next(error);
  }
});

// ── Maintenance Logs ─────────────────────────────────────────────
import {
  getVehicleMaintenanceLogs,
  createVehicleMaintenanceLog,
  updateVehicleMaintenanceLog,
  deleteVehicleMaintenanceLog,
} from "@/services/db/fahrschule/vehicleMaintenance.js";

export const getMaintenanceLogs: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { vehicleId } = req.params;
    const records = await getVehicleMaintenanceLogs(vehicleId, language);
    res.status(200).json(records);
  } catch (error) {
    next(error);
  }
});

export const createMaintenanceLog: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const t = createResponseTranslator(req);
    const accountId = (req as any).account?.id;
    const { vehicleId } = req.params;

    const record = await createVehicleMaintenanceLog(
      { ...req.body, vehicle_id: vehicleId },
      accountId,
      language
    );
    res.status(201).json({
      data: record,
      message: t.success("vehicleMaintenance.created"),
    });
  } catch (error) {
    next(error);
  }
});

export const updateMaintenanceLog: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const t = createResponseTranslator(req);
    const { logId } = req.params;

    const record = await updateVehicleMaintenanceLog(logId, req.body, language);
    res.status(200).json({
      data: record,
      message: t.success("vehicleMaintenance.updated"),
    });
  } catch (error) {
    next(error);
  }
});

export const deleteMaintenanceLog: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const t = createResponseTranslator(req);
    const { logId } = req.params;

    await deleteVehicleMaintenanceLog(logId, language);
    res.status(200).json({
      message: t.success("vehicleMaintenance.deleted"),
    });
  } catch (error) {
    next(error);
  }
});

// ── Issue Reports ────────────────────────────────────────────────
import {
  getVehicleIssueReports,
  createVehicleIssueReport,
  resolveVehicleIssueReport,
  updateVehicleIssueReport,
  deleteVehicleIssueReport,
} from "@/services/db/fahrschule/vehicleIssueReport.js";

export const getIssueReports: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { vehicleId } = req.params;
    const records = await getVehicleIssueReports(vehicleId, language);
    res.status(200).json(records);
  } catch (error) {
    next(error);
  }
});

export const createIssueReport: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const t = createResponseTranslator(req);
    const accountId = (req as any).account?.id;
    const { vehicleId } = req.params;

    const record = await createVehicleIssueReport(
      { ...req.body, vehicle_id: vehicleId },
      accountId,
      language
    );

    // Use different success message if severity triggered auto-maintenance
    const severity = req.body.severity;
    const isAutoMaintenance = severity === "critical" || severity === "high";
    const messageKey = isAutoMaintenance
      ? "vehicleIssue.created_auto_maintenance"
      : "vehicleIssue.created";

    res.status(201).json({
      data: record,
      message: t.success(messageKey),
      autoStatusChange: isAutoMaintenance,
    });
  } catch (error) {
    next(error);
  }
});

export const resolveIssueReport: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const t = createResponseTranslator(req);
    const accountId = (req as any).account?.id;
    const { issueId } = req.params;

    const { report, allResolved } = await resolveVehicleIssueReport(
      issueId,
      req.body,
      accountId,
      language
    );
    const messageKey = allResolved ? "vehicleIssue.resolved_all_active" : "vehicleIssue.resolved";
    res.status(200).json({
      data: report,
      message: t.success(messageKey),
      allResolved,
    });
  } catch (error) {
    next(error);
  }
});

export const updateIssueReport: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const t = createResponseTranslator(req);
    const { issueId } = req.params;

    const record = await updateVehicleIssueReport(issueId, req.body, language);
    res.status(200).json({
      data: record,
      message: t.success("vehicleIssue.updated"),
    });
  } catch (error) {
    next(error);
  }
});

export const deleteIssueReport: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const t = createResponseTranslator(req);
    const { issueId } = req.params;

    await deleteVehicleIssueReport(issueId, language);
    res.status(200).json({
      message: t.success("vehicleIssue.deleted"),
    });
  } catch (error) {
    next(error);
  }
});
