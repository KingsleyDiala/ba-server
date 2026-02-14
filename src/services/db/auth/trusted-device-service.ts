import { TrustedDevice } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError } from "../../../middleware/appError.js";
import { Request } from "express";
import {
  generateDeviceIdFromRequest,
  extractIpAddress,
  extractUserAgent,
} from "../../../utils/device-id.js";
import { extractDeviceInfo, extractLocationInfo } from "./session-service.js";

// Configuration
const TRUSTED_DEVICE_DURATION_DAYS = parseInt(process.env.TRUSTED_DEVICE_DURATION_DAYS || "30", 10);
const TRUSTED_DEVICE_MAX_PER_ACCOUNT = parseInt(
  process.env.TRUSTED_DEVICE_MAX_PER_ACCOUNT || "10",
  10
);

// Types
type TrustDeviceData = {
  device_name?: string;
  browser?: string;
  os?: string;
  city?: string;
  country?: string;
};

type TrustedDeviceInfo = {
  id: string;
  device_id: string;
  device_name: string | null;
  browser: string | null;
  os: string | null;
  city: string | null;
  country: string | null;
  trusted_at: Date;
  trusted_until: Date;
  last_used_at: Date | null;
};

type RevokeReason =
  | "user_action"
  | "password_change"
  | "admin_action"
  | "2fa_disabled"
  | "logout_all"
  | "security_event";

/**
 * Trust a device for the current account, allowing 2FA bypass on future logins
 */
async function trustDeviceService(
  accountId: string,
  deviceId: string,
  deviceInfo: TrustDeviceData,
  trustDurationDays: number = TRUSTED_DEVICE_DURATION_DAYS
): Promise<TrustedDevice> {
  // Calculate expiry date
  const trustedUntil = new Date();
  trustedUntil.setDate(trustedUntil.getDate() + trustDurationDays);

  // Build device name from browser and OS if not provided
  const deviceName =
    deviceInfo.device_name ||
    [deviceInfo.browser, deviceInfo.os].filter(Boolean).join(" on ") ||
    "Unknown Device";

  // Check if device already trusted (and update if so)
  const existingDevice = await prisma.trustedDevice.findUnique({
    where: {
      account_id_device_id: {
        account_id: accountId,
        device_id: deviceId,
      },
    },
  });

  if (existingDevice) {
    // Update existing trusted device (re-trust)
    return prisma.trustedDevice.update({
      where: { id: existingDevice.id },
      data: {
        device_name: deviceName,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
        city: deviceInfo.city,
        country: deviceInfo.country,
        trusted_at: new Date(),
        trusted_until: trustedUntil,
        last_used_at: new Date(),
        revoked_at: null,
        revoked_reason: null,
      },
    });
  }

  // Check max device limit
  const deviceCount = await prisma.trustedDevice.count({
    where: {
      account_id: accountId,
      revoked_at: null,
      trusted_until: { gt: new Date() },
    },
  });

  if (deviceCount >= TRUSTED_DEVICE_MAX_PER_ACCOUNT) {
    // Remove oldest trusted device to make room
    const oldestDevice = await prisma.trustedDevice.findFirst({
      where: {
        account_id: accountId,
        revoked_at: null,
      },
      orderBy: { trusted_at: "asc" },
    });

    if (oldestDevice) {
      await prisma.trustedDevice.update({
        where: { id: oldestDevice.id },
        data: {
          revoked_at: new Date(),
          revoked_reason: "max_devices_reached",
        },
      });
    }
  }

  // Create new trusted device
  return prisma.trustedDevice.create({
    data: {
      account_id: accountId,
      device_id: deviceId,
      device_name: deviceName,
      browser: deviceInfo.browser,
      os: deviceInfo.os,
      city: deviceInfo.city,
      country: deviceInfo.country,
      trusted_until: trustedUntil,
      last_used_at: new Date(),
    },
  });
}

/**
 * Check if a device is currently trusted for the given account
 */
async function isDeviceTrustedService(accountId: string, deviceId: string): Promise<boolean> {
  const trustedDevice = await prisma.trustedDevice.findUnique({
    where: {
      account_id_device_id: {
        account_id: accountId,
        device_id: deviceId,
      },
    },
  });

  if (!trustedDevice) {
    return false;
  }

  // Check if not revoked and not expired
  return trustedDevice.revoked_at === null && trustedDevice.trusted_until > new Date();
}

/**
 * Get all trusted devices for an account (non-revoked)
 */
async function getTrustedDevicesService(accountId: string): Promise<TrustedDeviceInfo[]> {
  const devices = await prisma.trustedDevice.findMany({
    where: {
      account_id: accountId,
      revoked_at: null,
      trusted_until: { gt: new Date() },
    },
    orderBy: { last_used_at: "desc" },
    select: {
      id: true,
      device_id: true,
      device_name: true,
      browser: true,
      os: true,
      city: true,
      country: true,
      trusted_at: true,
      trusted_until: true,
      last_used_at: true,
    },
  });

  return devices;
}

/**
 * Revoke a specific trusted device
 */
async function revokeTrustedDeviceService(
  accountId: string,
  deviceId: string,
  reason: RevokeReason = "user_action"
): Promise<boolean> {
  const trustedDevice = await prisma.trustedDevice.findUnique({
    where: {
      account_id_device_id: {
        account_id: accountId,
        device_id: deviceId,
      },
    },
  });

  if (!trustedDevice) {
    throw new NotFoundError("Trusted device not found");
  }

  if (trustedDevice.revoked_at !== null) {
    // Already revoked
    return false;
  }

  await prisma.trustedDevice.update({
    where: { id: trustedDevice.id },
    data: {
      revoked_at: new Date(),
      revoked_reason: reason,
    },
  });

  return true;
}

/**
 * Revoke all trusted devices for an account
 */
async function revokeAllTrustedDevicesService(
  accountId: string,
  reason: RevokeReason = "user_action"
): Promise<number> {
  const result = await prisma.trustedDevice.updateMany({
    where: {
      account_id: accountId,
      revoked_at: null,
    },
    data: {
      revoked_at: new Date(),
      revoked_reason: reason,
    },
  });

  return result.count;
}

/**
 * Update the last_used_at timestamp for a trusted device
 */
async function updateTrustedDeviceLastUsedService(
  accountId: string,
  deviceId: string
): Promise<void> {
  await prisma.trustedDevice.updateMany({
    where: {
      account_id: accountId,
      device_id: deviceId,
      revoked_at: null,
    },
    data: {
      last_used_at: new Date(),
    },
  });
}

/**
 * Helper function to trust device from an Express request
 */
async function trustDeviceFromRequestService(
  req: Request,
  accountId: string
): Promise<TrustedDevice> {
  const deviceId = generateDeviceIdFromRequest(req);
  const userAgent = extractUserAgent(req);
  const ipAddress = extractIpAddress(req);

  const deviceInfo = extractDeviceInfo(userAgent, req);
  const locationInfo = extractLocationInfo(ipAddress);

  return trustDeviceService(accountId, deviceId, {
    browser: deviceInfo.browser,
    os: deviceInfo.os,
    city: locationInfo.city,
    country: locationInfo.country,
  });
}

/**
 * Check if device is trusted from an Express request
 */
async function isDeviceTrustedFromRequestService(
  req: Request,
  accountId: string
): Promise<boolean> {
  const deviceId = generateDeviceIdFromRequest(req);
  return isDeviceTrustedService(accountId, deviceId);
}

/**
 * Cleanup expired trusted devices (for scheduled job)
 */
async function cleanupExpiredTrustedDevicesService(): Promise<number> {
  const result = await prisma.trustedDevice.deleteMany({
    where: {
      OR: [
        // Expired devices
        { trusted_until: { lt: new Date() } },
        // Revoked more than 30 days ago
        {
          revoked_at: {
            lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          },
        },
      ],
    },
  });

  return result.count;
}

export {
  trustDeviceService,
  isDeviceTrustedService,
  getTrustedDevicesService,
  revokeTrustedDeviceService,
  revokeAllTrustedDevicesService,
  updateTrustedDeviceLastUsedService,
  trustDeviceFromRequestService,
  isDeviceTrustedFromRequestService,
  cleanupExpiredTrustedDevicesService,
  type TrustDeviceData,
  type TrustedDeviceInfo,
  type RevokeReason,
  // Export config for testing
  TRUSTED_DEVICE_DURATION_DAYS,
  TRUSTED_DEVICE_MAX_PER_ACCOUNT,
};
