/**
 * Security Logging Service
 *
 * Handles comprehensive security event logging including:
 * - Login attempts (success and failure)
 * - Account lockout events
 * - New device/location detection
 * - Security alerts
 */

import { Request } from "express";
import prisma from "../../../prismaClient.js";
import { NotificationType, NotificationPriority } from "@prisma/client";
import {
  createAuditLogService,
  extractDeviceInfo,
  extractLocationInfo,
} from "./session-service.js";
import {
  generateDeviceIdFromRequest,
  extractIpAddress,
  extractUserAgent,
} from "../../../utils/device-id.js";
import { logger } from "../../../utils/logger.js";
import { sendNewDeviceLoginEmail } from "../../../utils/sendGrid.js";

// Login status types for security tracking
export type LoginStatus =
  | "SUCCESS"
  | "FAILED_CREDENTIALS"
  | "FAILED_ACCOUNT_NOT_FOUND"
  | "FAILED_ACCOUNT_DEACTIVATED"
  | "FAILED_2FA"
  | "FAILED_2FA_BACKUP"
  | "ACCOUNT_LOCKED"
  | "RATE_LIMITED";

// Audit action types for login-related events
export const AUDIT_ACTIONS = {
  LOGIN_SUCCESS: "LOGIN_SUCCESS",
  LOGIN_FAILED: "LOGIN_FAILED",
  LOGIN_FAILED_2FA: "LOGIN_FAILED_2FA",
  LOGIN_FAILED_BACKUP: "LOGIN_FAILED_BACKUP",
  ACCOUNT_LOCKED: "ACCOUNT_LOCKED",
  ACCOUNT_UNLOCKED: "ACCOUNT_UNLOCKED",
  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",
  NEW_DEVICE_LOGIN: "NEW_DEVICE_LOGIN",
  NEW_LOCATION_LOGIN: "NEW_LOCATION_LOGIN",
  TOKEN_REFRESH_SUCCESS: "TOKEN_REFRESH_SUCCESS",
  TOKEN_REFRESH_FAILED: "TOKEN_REFRESH_FAILED",
  LOGOUT_SUCCESS: "LOGOUT_SUCCESS",
  LOGOUT_OTHER_DEVICES: "LOGOUT_OTHER_DEVICES",
  // Two-Factor Authentication audit actions
  TWO_FACTOR_VERIFIED: "TWO_FACTOR_VERIFIED",
  TWO_FACTOR_BACKUP_CODE_USED: "TWO_FACTOR_BACKUP_CODE_USED",
  TWO_FACTOR_EMAIL_VERIFIED: "TWO_FACTOR_EMAIL_VERIFIED",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

interface LogSecurityEventData {
  accountId?: string;
  email?: string;
  req: Request;
  status: LoginStatus;
  failureReason?: string;
}

interface AnomalyDetectionResult {
  isNewDevice: boolean;
  isNewLocation: boolean;
}

interface DeviceInfo {
  device?: string;
  browser?: string;
  os?: string;
}

interface LocationInfo {
  city?: string;
  country?: string;
}

/**
 * Check if login is from a new device or location
 */
export async function detectLoginAnomalies(
  accountId: string,
  deviceId: string,
  city?: string,
  country?: string
): Promise<AnomalyDetectionResult> {
  // Check for existing device
  const existingDevice = await prisma.deviceSession.findFirst({
    where: { account_id: accountId, device_id: deviceId },
  });

  // Check for existing location (city + country combination)
  // Only check for successful logins to avoid false positives from failed attempts
  const existingLocation = await prisma.loginLog.findFirst({
    where: {
      account_id: accountId,
      city: city || null,
      country: country || null,
      login_status: "SUCCESS",
    },
  });

  return {
    isNewDevice: !existingDevice,
    isNewLocation: !existingLocation && !!(city || country),
  };
}

/**
 * Map login status to audit action
 */
function mapStatusToAuditAction(status: LoginStatus): AuditAction {
  switch (status) {
    case "SUCCESS":
      return AUDIT_ACTIONS.LOGIN_SUCCESS;
    case "FAILED_CREDENTIALS":
    case "FAILED_ACCOUNT_NOT_FOUND":
    case "FAILED_ACCOUNT_DEACTIVATED":
      return AUDIT_ACTIONS.LOGIN_FAILED;
    case "FAILED_2FA":
      return AUDIT_ACTIONS.LOGIN_FAILED_2FA;
    case "FAILED_2FA_BACKUP":
      return AUDIT_ACTIONS.LOGIN_FAILED_BACKUP;
    case "ACCOUNT_LOCKED":
      return AUDIT_ACTIONS.ACCOUNT_LOCKED;
    case "RATE_LIMITED":
      return AUDIT_ACTIONS.RATE_LIMIT_EXCEEDED;
    default:
      return AUDIT_ACTIONS.LOGIN_FAILED;
  }
}

/**
 * Format location string from city and country
 */
function formatLocation(city?: string, country?: string): string {
  if (city && country) {
    return `${city}, ${country}`;
  }
  return city || country || "Unknown location";
}

/**
 * Log a security event (login attempt) with full context
 */
export async function logSecurityEvent(data: LogSecurityEventData): Promise<void> {
  // Skip security event logging in test environment to prevent async database writes
  // that race with test cleanup (TRUNCATE) operations
  if (process.env.NODE_ENV === "test") {
    return;
  }

  const { accountId, email, req, status, failureReason } = data;

  const ipAddress = extractIpAddress(req);
  const userAgent = extractUserAgent(req);
  const deviceId = generateDeviceIdFromRequest(req);
  const deviceInfo = extractDeviceInfo(userAgent, req);
  const locationInfo = extractLocationInfo(ipAddress);

  let anomalies: AnomalyDetectionResult = { isNewDevice: false, isNewLocation: false };

  // Only detect anomalies for successful logins with valid account
  if (accountId && status === "SUCCESS") {
    anomalies = await detectLoginAnomalies(
      accountId,
      deviceId,
      locationInfo.city,
      locationInfo.country
    );
  }

  // Create login log entry (always, even for failed attempts)
  if (accountId) {
    try {
      await prisma.loginLog.create({
        data: {
          account_id: accountId,
          ip_address: ipAddress,
          device: deviceInfo.device,
          browser: deviceInfo.browser,
          os: deviceInfo.os,
          city: locationInfo.city,
          country: locationInfo.country,
          login_status: status,
          failure_reason: failureReason,
          is_new_device: anomalies.isNewDevice,
          is_new_location: anomalies.isNewLocation,
          device_id: deviceId,
        },
      });
    } catch (error) {
      logger.error("Failed to create login log", { error, accountId, status });
    }
  }

  // Create audit log entry
  const auditAction = mapStatusToAuditAction(status);
  try {
    await createAuditLogService({
      account_id: accountId || "UNKNOWN",
      action: auditAction,
      entity: "Account",
      entity_id: accountId,
      ip_address: ipAddress,
      user_agent: userAgent,
      new_values: {
        status,
        failure_reason: failureReason,
        email: email,
        device: deviceInfo.device,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
        city: locationInfo.city,
        country: locationInfo.country,
        is_new_device: anomalies.isNewDevice,
        is_new_location: anomalies.isNewLocation,
      },
    });
  } catch (error) {
    logger.error("Failed to create audit log", { error, accountId, status });
  }

  // Send security alerts for anomalies on successful login
  if (accountId && status === "SUCCESS") {
    if (anomalies.isNewDevice) {
      await sendNewDeviceAlert(accountId, deviceInfo, locationInfo, req);
    } else if (anomalies.isNewLocation) {
      await sendNewLocationAlert(accountId, locationInfo, req);
    }
  }

  // Log failed login attempts for security monitoring
  if (status !== "SUCCESS") {
    logger.warn("Login failed", {
      accountId,
      email,
      status,
      failureReason,
      ipAddress,
    });
  }
}

/**
 * Send in-app notification for new device login
 */
async function sendNewDeviceAlert(
  accountId: string,
  deviceInfo: DeviceInfo,
  locationInfo: LocationInfo,
  req: Request
): Promise<void> {
  const location = formatLocation(locationInfo.city, locationInfo.country);
  const device = deviceInfo.device || "Unknown device";
  const browser = deviceInfo.browser || "Unknown browser";
  const os = deviceInfo.os || "Unknown OS";
  const ipAddress = extractIpAddress(req);
  const timestamp = new Date().toISOString();

  try {
    // Create in-app notification
    await prisma.notification.create({
      data: {
        account_id: accountId,
        type: NotificationType.SECURITY_ALERT,
        title: "security.new_device_login_title",
        message: "security.new_device_login_message",
        priority: NotificationPriority.HIGH,
        entity_type: "Account",
        entity_id: accountId,
        metadata: {
          device,
          browser,
          os,
          location,
          ip_address: ipAddress,
          timestamp,
        },
      },
    });

    // Create audit log for new device login
    await createAuditLogService({
      account_id: accountId,
      action: AUDIT_ACTIONS.NEW_DEVICE_LOGIN,
      entity: "Account",
      entity_id: accountId,
      ip_address: ipAddress,
      user_agent: extractUserAgent(req),
      new_values: { device, browser, os, location },
    });

    // Send email notification asynchronously (non-blocking)
    setImmediate(() => {
      sendNewDeviceLoginEmail(accountId, {
        device,
        browser,
        os,
        location,
        ipAddress,
        timestamp,
      }).catch(err => {
        logger.error("Failed to send new device login email", { err, accountId });
      });
    });

    logger.info("New device login alert sent", { accountId, device, location });
  } catch (error) {
    logger.error("Failed to send new device alert", { error, accountId });
  }
}

/**
 * Send in-app notification for new location login
 */
async function sendNewLocationAlert(
  accountId: string,
  locationInfo: LocationInfo,
  req: Request
): Promise<void> {
  const location = formatLocation(locationInfo.city, locationInfo.country);

  try {
    // Create in-app notification
    await prisma.notification.create({
      data: {
        account_id: accountId,
        type: NotificationType.SECURITY_ALERT,
        title: "security.new_location_login_title",
        message: "security.new_location_login_message",
        priority: NotificationPriority.NORMAL,
        entity_type: "Account",
        entity_id: accountId,
        metadata: {
          location,
          ip_address: extractIpAddress(req),
          timestamp: new Date().toISOString(),
        },
      },
    });

    // Create audit log for new location login
    await createAuditLogService({
      account_id: accountId,
      action: AUDIT_ACTIONS.NEW_LOCATION_LOGIN,
      entity: "Account",
      entity_id: accountId,
      ip_address: extractIpAddress(req),
      user_agent: extractUserAgent(req),
      new_values: { location },
    });

    logger.info("New location login alert sent", { accountId, location });
  } catch (error) {
    logger.error("Failed to send new location alert", { error, accountId });
  }
}

/**
 * Log account lockout event
 */
export async function logAccountLockout(
  accountId: string,
  lockoutUntil: Date,
  lockoutDurationMinutes: number,
  failedAttempts: number,
  ipAddress?: string,
  userAgent?: string
): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    return;
  }
  try {
    await createAuditLogService({
      account_id: accountId,
      action: AUDIT_ACTIONS.ACCOUNT_LOCKED,
      entity: "Account",
      entity_id: accountId,
      ip_address: ipAddress,
      user_agent: userAgent,
      new_values: {
        lockout_until: lockoutUntil.toISOString(),
        lockout_duration_minutes: lockoutDurationMinutes,
        failed_attempts: failedAttempts,
      },
    });

    // Send notification about account lockout
    await prisma.notification.create({
      data: {
        account_id: accountId,
        type: NotificationType.SECURITY_ALERT,
        title: "security.account_locked_title",
        message: "security.account_locked_message",
        priority: NotificationPriority.HIGH,
        entity_type: "Account",
        entity_id: accountId,
        metadata: {
          lockout_until: lockoutUntil.toISOString(),
          lockout_duration_minutes: lockoutDurationMinutes,
        },
      },
    });

    logger.warn("Account locked", {
      accountId,
      lockoutUntil: lockoutUntil.toISOString(),
      lockoutDurationMinutes,
      failedAttempts,
    });
  } catch (error) {
    logger.error("Failed to log account lockout", { error, accountId });
  }
}

/**
 * Log account unlock event
 */
export async function logAccountUnlock(
  accountId: string,
  unlockedBy: string,
  reason: "manual" | "automatic",
  ipAddress?: string,
  userAgent?: string
): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    return;
  }
  try {
    await createAuditLogService({
      account_id: unlockedBy,
      action: AUDIT_ACTIONS.ACCOUNT_UNLOCKED,
      entity: "Account",
      entity_id: accountId,
      ip_address: ipAddress,
      user_agent: userAgent,
      new_values: {
        unlocked_by: unlockedBy,
        unlocked_at: new Date().toISOString(),
        reason,
      },
    });

    logger.info("Account unlocked", { accountId, unlockedBy, reason });
  } catch (error) {
    logger.error("Failed to log account unlock", { error, accountId });
  }
}

/**
 * Log rate limit exceeded event
 */
export async function logRateLimitExceeded(
  req: Request,
  limiterName: string,
  accountId?: string,
  email?: string
): Promise<void> {
  // Skip in test environment to prevent async database writes
  // that race with test cleanup (TRUNCATE) operations
  if (process.env.NODE_ENV === "test") {
    return;
  }

  const ipAddress = extractIpAddress(req);
  const userAgent = extractUserAgent(req);

  try {
    await createAuditLogService({
      account_id: accountId || "UNKNOWN",
      action: AUDIT_ACTIONS.RATE_LIMIT_EXCEEDED,
      entity: "RateLimiter",
      entity_id: limiterName,
      ip_address: ipAddress,
      user_agent: userAgent,
      new_values: {
        limiter: limiterName,
        endpoint: req.originalUrl,
        method: req.method,
        email: email,
      },
    });

    logger.warn("Rate limit exceeded", {
      limiter: limiterName,
      ip: ipAddress,
      endpoint: req.originalUrl,
      accountId,
      email,
    });
  } catch (error) {
    logger.error("Failed to log rate limit event", { error, limiterName });
  }
}

/**
 * Log successful token refresh
 */
export async function logTokenRefreshSuccess(
  req: Request,
  accountId: string,
  tokenFamily: string,
  sessionId: string
): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    return;
  }
  const ipAddress = extractIpAddress(req);
  const userAgent = extractUserAgent(req);

  try {
    await createAuditLogService({
      account_id: accountId,
      action: AUDIT_ACTIONS.TOKEN_REFRESH_SUCCESS,
      entity: "RefreshToken",
      entity_id: sessionId,
      ip_address: ipAddress,
      user_agent: userAgent,
      new_values: {
        token_family: tokenFamily,
        timestamp: new Date().toISOString(),
      },
    });
    // Note: Audit log captures this event - debug log disabled to reduce console noise
  } catch (err) {
    logger.error("Failed to log token refresh success", { error: err, accountId });
  }
}

/**
 * Log token refresh failure
 */
export async function logTokenRefreshFailed(
  req: Request,
  error: string,
  accountId?: string
): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    return;
  }
  const ipAddress = extractIpAddress(req);
  const userAgent = extractUserAgent(req);

  try {
    await createAuditLogService({
      account_id: accountId || "UNKNOWN",
      action: AUDIT_ACTIONS.TOKEN_REFRESH_FAILED,
      entity: "RefreshToken",
      ip_address: ipAddress,
      user_agent: userAgent,
      new_values: {
        error,
        timestamp: new Date().toISOString(),
      },
    });

    logger.warn("Token refresh failed", {
      ip: ipAddress,
      error,
      accountId,
    });
  } catch (err) {
    logger.error("Failed to log token refresh failure", { error: err, accountId });
  }
}

/**
 * Log successful 2FA verification
 */
export async function logTwoFactorVerified(
  req: Request,
  accountId: string,
  method: "totp" | "backup_code" | "email"
): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    return;
  }
  const ipAddress = extractIpAddress(req);
  const userAgent = extractUserAgent(req);

  // Map method to specific audit action
  let action: AuditAction;
  switch (method) {
    case "backup_code":
      action = AUDIT_ACTIONS.TWO_FACTOR_BACKUP_CODE_USED;
      break;
    case "email":
      action = AUDIT_ACTIONS.TWO_FACTOR_EMAIL_VERIFIED;
      break;
    default:
      action = AUDIT_ACTIONS.TWO_FACTOR_VERIFIED;
  }

  try {
    await createAuditLogService({
      account_id: accountId,
      action,
      entity: "TwoFactorAuth",
      entity_id: accountId,
      ip_address: ipAddress,
      user_agent: userAgent,
      new_values: {
        method,
        timestamp: new Date().toISOString(),
      },
    });

    logger.info("2FA verification successful", {
      accountId,
      method,
    });
  } catch (err) {
    logger.error("Failed to log 2FA verification", { error: err, accountId, method });
  }
}

export { extractDeviceInfo, extractLocationInfo };
