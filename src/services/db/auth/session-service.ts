import {
  Session,
  DeviceSession,
  LoginLog,
  AuditLog,
  Prisma,
  Account,
  AccountRole,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { serviceMessages } from "../../../utils/service-translation-helper.js";
import { NotFoundError, UnauthorizedError } from "../../../middleware/appError.js";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { Request } from "express";
import { generateTokenPair, revokeSessionTokens, TokenPair } from "./token-service.js";
import {
  generateDeviceIdFromRequest,
  extractIpAddress,
  extractUserAgent,
} from "../../../utils/device-id.js";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const UAParser = require("ua-parser-js");
const geoip = require("geoip-lite");

// Extended Account type with relations
type AccountWithRoles = Account & {
  account_roles: AccountRole[];
};

// Session creation data type
type CreateSessionData = {
  account_id: string;
  device_id?: string;
  ip_address?: string;
  user_agent?: string;
  expires_in?: number; // in milliseconds, default 24 hours
};

// Device session data type
type CreateDeviceSessionData = {
  account_id: string;
  device_id: string;
  device?: string;
  browser?: string;
  os?: string;
  city?: string;
  country?: string;
};

// Enhanced session info with device details
type ActiveSessionInfo = {
  id: string;
  device_id: string;
  device: string;
  browser: string;
  os: string;
  location: string;
  ip_address: string;
  created_at: string;
  last_active_at: string;
  is_current: boolean;
};

// Login log data type
type CreateLoginLogData = {
  account_id: string;
  ip_address: string;
  device?: string;
  browser?: string;
  os?: string;
  city?: string;
  country?: string;
};

// Audit log data type
type CreateAuditLogData = {
  account_id: string;
  action: string;
  entity?: string;
  entity_id?: string;
  old_values?: Record<string, unknown>;
  new_values?: Record<string, unknown>;
  ip_address?: string;
  user_agent?: string;
};

// JWT Payload type
type JWTPayload = {
  account_id: string;
  entity_type: string;
  entity_id: string;
  email: string;
  session_id: string;
  iat?: number;
  exp?: number;
};

// Create new session
async function createSessionService(data: CreateSessionData): Promise<Session> {
  const { account_id, device_id, ip_address, user_agent, expires_in = 24 * 60 * 60 * 1000 } = data;

  // Validate account exists
  const account = await prisma.account.findFirst({
    where: { id: account_id, deleted_at: null, is_active: true },
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.auth.accountNotFound());
  }

  // Generate session token
  const sessionToken = crypto.randomBytes(64).toString("hex");
  const expiresAt = new Date(Date.now() + expires_in);

  return prisma.session.create({
    data: {
      account_id,
      token: sessionToken,
      expires_at: expiresAt,
      device_id,
      ip_address,
      user_agent,
    },
  });
}

// Generate JWT token for session
async function generateJWTTokenService({
  account_id,
  session_id,
}: {
  account_id: string;
  session_id: string;
}): Promise<string> {
  // Get account details
  const account = await prisma.account.findFirst({
    where: { id: account_id, deleted_at: null, is_active: true },
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.auth.accountNotFound());
  }

  const payload: JWTPayload = {
    account_id,
    entity_type: account.entity_type,
    entity_id: account.entity_id,
    email: account.email,
    session_id,
  };

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(serviceMessages.auth.jwtSecretNotSet());
  }

  return jwt.sign(payload, secret, {
    expiresIn: "24h",
  });
}

// Verify JWT token and get session
async function verifyJWTTokenService(token: string): Promise<{
  payload: JWTPayload;
  session: Session;
  account: AccountWithRoles;
}> {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(serviceMessages.auth.jwtSecretNotSet());
  }

  let payload: JWTPayload;
  try {
    payload = jwt.verify(token, secret) as JWTPayload;
  } catch {
    throw new UnauthorizedError(serviceMessages.auth.invalidToken());
  }

  // Verify session exists and is valid
  const session = await prisma.session.findFirst({
    where: {
      id: payload.session_id,
      account_id: payload.account_id,
      expires_at: { gt: new Date() },
    },
  });

  if (!session) {
    throw new UnauthorizedError(serviceMessages.auth.sessionNotFound());
  }

  // Get account details
  const account = await prisma.account.findFirst({
    where: {
      id: payload.account_id,
      deleted_at: null,
      is_active: true,
    },
    include: {
      account_roles: true,
    },
  });

  if (!account) {
    throw new UnauthorizedError(serviceMessages.auth.accountNotFound());
  }

  return { payload, session, account };
}

// Get active sessions for account
async function getActiveSessionsService(account_id: string): Promise<Session[]> {
  return prisma.session.findMany({
    where: {
      account_id,
      is_revoked: false,
      expires_at: { gt: new Date() },
    },
    orderBy: { created_at: "desc" },
  });
}

// Get active sessions with device info for account
async function getActiveSessionsWithDeviceInfoService(
  account_id: string,
  current_session_id?: string
): Promise<{ sessions: ActiveSessionInfo[]; total: number }> {
  // Get all active sessions
  const sessions = await prisma.session.findMany({
    where: {
      account_id,
      is_revoked: false,
      expires_at: { gt: new Date() },
    },
    orderBy: { created_at: "desc" },
  });

  // Get device info for all device_ids
  const deviceIds = sessions.map(s => s.device_id).filter(Boolean) as string[];
  const deviceSessions = await prisma.deviceSession.findMany({
    where: {
      account_id,
      device_id: { in: deviceIds },
    },
  });

  // Create a map for quick lookup
  const deviceMap = new Map<string, DeviceSession>();
  for (const ds of deviceSessions) {
    deviceMap.set(ds.device_id, ds);
  }

  // Transform sessions with device info
  const enrichedSessions: ActiveSessionInfo[] = sessions.map(session => {
    const deviceInfo = session.device_id ? deviceMap.get(session.device_id) : null;

    // Build location string
    let location = "Unknown";
    if (deviceInfo?.city && deviceInfo?.country) {
      location = `${deviceInfo.city}, ${deviceInfo.country}`;
    } else if (deviceInfo?.country) {
      location = deviceInfo.country;
    } else if (deviceInfo?.city) {
      location = deviceInfo.city;
    }

    return {
      id: session.id,
      device_id: session.device_id || "",
      device: deviceInfo?.device || "Unknown Device",
      browser: deviceInfo?.browser || "Unknown Browser",
      os: deviceInfo?.os || "Unknown OS",
      location,
      ip_address: session.ip_address || "",
      created_at: session.created_at.toISOString(),
      last_active_at: deviceInfo?.last_login_at?.toISOString() || session.created_at.toISOString(),
      is_current: session.id === current_session_id,
    };
  });

  return {
    sessions: enrichedSessions,
    total: enrichedSessions.length,
  };
}

// Revoke session
async function revokeSessionService(session_id: string, account_id?: string): Promise<boolean> {
  const whereClause: Prisma.SessionWhereInput = { id: session_id };
  if (account_id) {
    whereClause.account_id = account_id;
  }

  // First revoke all refresh tokens for this session
  await revokeSessionTokens(session_id);

  // Then revoke the session itself
  const result = await prisma.session.updateMany({
    where: whereClause,
    data: { is_revoked: true },
  });

  return result.count > 0;
}

// Revoke session by device_id and account_id
async function revokeSessionByDeviceService(
  account_id: string,
  device_id: string
): Promise<boolean> {
  // Find the session by account_id and device_id
  const session = await prisma.session.findFirst({
    where: {
      account_id,
      device_id,
      is_revoked: false,
    },
  });

  if (!session) {
    return false;
  }

  // Revoke the session using the existing function
  return revokeSessionService(session.id, account_id);
}

/**
 * Revoke all sessions for account
 * @param account_id - The account ID
 * @param excludeSessionId - Optional session ID to exclude (keeps current session active)
 */
async function revokeAllSessionsService(
  account_id: string,
  excludeSessionId?: string
): Promise<number> {
  // Build where clause, optionally excluding current session
  const whereClause: { account_id: string; is_revoked: boolean; id?: { not: string } } = {
    account_id,
    is_revoked: false,
  };

  if (excludeSessionId) {
    whereClause.id = { not: excludeSessionId };
  }

  // First revoke all refresh tokens for sessions to be revoked
  const sessions = await prisma.session.findMany({
    where: whereClause,
    select: { id: true },
  });

  // Revoke refresh tokens for each session
  for (const session of sessions) {
    await revokeSessionTokens(session.id);
  }

  // Then mark sessions as revoked (soft delete)
  const result = await prisma.session.updateMany({
    where: whereClause,
    data: { is_revoked: true },
  });

  return result.count;
}

// Clean up expired sessions (mark as revoked, don't delete)
async function cleanupExpiredSessionsService(): Promise<number> {
  // First revoke refresh tokens for expired sessions
  const expiredSessions = await prisma.session.findMany({
    where: {
      expires_at: { lt: new Date() },
      is_revoked: false,
    },
    select: { id: true },
  });

  // Revoke refresh tokens for each expired session
  for (const session of expiredSessions) {
    await revokeSessionTokens(session.id);
  }

  // Mark expired sessions as revoked
  const result = await prisma.session.updateMany({
    where: {
      expires_at: { lt: new Date() },
      is_revoked: false,
    },
    data: { is_revoked: true },
  });

  return result.count;
}

// Hard delete old revoked sessions (for data retention compliance)
async function deleteOldSessionsService(olderThanDays: number = 90): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

  // First delete associated refresh tokens
  await prisma.refreshToken.deleteMany({
    where: {
      session: {
        OR: [{ is_revoked: true }, { expires_at: { lt: cutoffDate } }],
      },
    },
  });

  // Then delete the sessions
  const result = await prisma.session.deleteMany({
    where: {
      OR: [
        {
          is_revoked: true,
          updated_at: { lt: cutoffDate },
        },
        { expires_at: { lt: cutoffDate } },
      ],
    },
  });

  return result.count;
}

// Get session statistics for monitoring
async function getSessionStatsService(account_id?: string): Promise<{
  active: number;
  revoked: number;
  expired: number;
  total: number;
}> {
  const whereClause = account_id ? { account_id } : {};
  const now = new Date();

  const [active, revoked, expired, total] = await Promise.all([
    prisma.session.count({
      where: {
        ...whereClause,
        is_revoked: false,
        expires_at: { gt: now },
      },
    }),
    prisma.session.count({
      where: {
        ...whereClause,
        is_revoked: true,
      },
    }),
    prisma.session.count({
      where: {
        ...whereClause,
        is_revoked: false,
        expires_at: { lte: now },
      },
    }),
    prisma.session.count({
      where: whereClause,
    }),
  ]);

  return { active, revoked, expired, total };
}

// Create or update device session
async function createOrUpdateDeviceSessionService(
  data: CreateDeviceSessionData
): Promise<DeviceSession> {
  const { account_id, device_id, ...sessionData } = data;

  // Check if device session already exists
  const existingSession = await prisma.deviceSession.findFirst({
    where: { account_id, device_id },
  });

  if (existingSession) {
    // Update existing session
    return prisma.deviceSession.update({
      where: { id: existingSession.id },
      data: {
        ...sessionData,
        last_login_at: new Date(),
      },
    });
  } else {
    // Create new device session
    return prisma.deviceSession.create({
      data: {
        account_id,
        device_id,
        ...sessionData,
      },
    });
  }
}

// Get device sessions for account
async function getDeviceSessionsService(account_id: string): Promise<DeviceSession[]> {
  return prisma.deviceSession.findMany({
    where: { account_id },
    orderBy: { last_login_at: "desc" },
  });
}

// Create login log
async function createLoginLogService(data: CreateLoginLogData): Promise<LoginLog> {
  return prisma.loginLog.create({
    data,
  });
}

// Get login logs for account
async function getLoginLogsService(account_id: string, limit: number = 50): Promise<LoginLog[]> {
  return prisma.loginLog.findMany({
    where: { account_id },
    orderBy: { login_at: "desc" },
    take: limit,
  });
}

// Create audit log
async function createAuditLogService(data: CreateAuditLogData): Promise<AuditLog> {
  return prisma.auditLog.create({
    data: {
      ...data,
      old_values: data.old_values ? JSON.parse(JSON.stringify(data.old_values)) : null,
      new_values: data.new_values ? JSON.parse(JSON.stringify(data.new_values)) : null,
    },
  });
}

// Get audit logs for account
async function getAuditLogsService(account_id: string, limit: number = 100): Promise<AuditLog[]> {
  return prisma.auditLog.findMany({
    where: { account_id },
    orderBy: { created_at: "desc" },
    take: limit,
    include: {
      account: {
        select: {
          id: true,
          email: true,
          entity_type: true,
          entity_id: true,
          User: {
            select: {
              first_name: true,
              last_name: true,
              middle_name: true,
            },
          },
        },
      },
    },
  });
}

// Get own audit logs with filtering and pagination
interface MyAuditLogsOptions {
  limit?: number;
  offset?: number;
  action?: string;
  entity?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}

async function getMyAuditLogsService(
  account_id: string,
  options: MyAuditLogsOptions = {}
): Promise<{ logs: AuditLog[]; total: number; limit: number; offset: number }> {
  const limit = Math.min(options.limit || 50, 200);
  const offset = options.offset || 0;

  const where: any = { account_id };

  if (options.action) {
    where.action = options.action;
  }

  if (options.entity) {
    where.entity = options.entity;
  }

  if (options.search) {
    where.entity = {
      ...(typeof where.entity === "string" ? { equals: where.entity } : {}),
      contains: options.search,
      mode: "insensitive",
    };
  }

  if (options.startDate || options.endDate) {
    where.created_at = {};
    if (options.startDate) {
      where.created_at.gte = new Date(options.startDate);
    }
    if (options.endDate) {
      const endDate = new Date(options.endDate);
      endDate.setHours(23, 59, 59, 999);
      where.created_at.lte = endDate;
    }
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { created_at: "desc" },
      take: limit,
      skip: offset,
      include: {
        account: {
          select: {
            id: true,
            email: true,
            entity_type: true,
            entity_id: true,
            User: {
              select: {
                first_name: true,
                last_name: true,
                middle_name: true,
              },
            },
          },
        },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { logs, total, limit, offset };
}

// Get audit logs for a specific entity
async function getEntityAuditLogsService(
  entity: string,
  entity_id: string,
  limit: number = 100
): Promise<AuditLog[]> {
  return prisma.auditLog.findMany({
    where: {
      entity,
      entity_id,
    },
    orderBy: { created_at: "desc" },
    take: limit,
    include: {
      account: {
        select: {
          id: true,
          email: true,
          entity_type: true,
          entity_id: true,
          User: {
            select: {
              first_name: true,
              last_name: true,
              middle_name: true,
            },
          },
        },
      },
    },
  });
}

// Helper function to extract device info from user agent (or mobile headers)
function extractDeviceInfo(
  userAgent: string,
  req?: Request
): {
  device?: string;
  browser?: string;
  os?: string;
} {
  // Mobile clients send structured headers since ua-parser-js can't parse custom User-Agent formats
  if (req) {
    const clientType = req.headers["x-client-type"] as string | undefined;
    const deviceName = req.headers["x-device-name"] as string | undefined;
    const deviceOS = req.headers["x-device-os"] as string | undefined;
    const appVersion = req.headers["x-app-version"] as string | undefined;

    if (clientType === "mobile" && (deviceName || deviceOS)) {
      return {
        device: deviceName || undefined,
        browser: appVersion ? `BAMobile ${appVersion}` : "BAMobile",
        os: deviceOS || undefined,
      };
    }
  }

  try {
    const parser = new UAParser();
    parser.setUA(userAgent);
    const result = parser.getResult();

    // Build browser string, avoiding "undefined" literals
    let browser: string | undefined;
    if (result.browser.name) {
      browser = result.browser.version
        ? `${result.browser.name} ${result.browser.version}`
        : result.browser.name;
    }

    // Build OS string, avoiding "undefined" literals
    let os: string | undefined;
    if (result.os.name) {
      os = result.os.version ? `${result.os.name} ${result.os.version}` : result.os.name;
    }

    return {
      device: result.device.model || result.device.type || undefined,
      browser,
      os,
    };
  } catch (_error) {
    // Return undefined values on parsing failure
    return { device: undefined, browser: undefined, os: undefined };
  }
}

/**
 * Validate IP address format (IPv4 or IPv6)
 */
function isValidIpFormat(ip: string): boolean {
  if (!ip || typeof ip !== "string") {
    return false;
  }

  // IPv4 pattern
  const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
  if (ipv4Regex.test(ip)) {
    // Validate each octet is 0-255
    const octets = ip.split(".");
    return octets.every(octet => {
      const num = parseInt(octet, 10);
      return num >= 0 && num <= 255;
    });
  }

  // IPv6 patterns (full, compressed, and IPv4-mapped)
  const ipv6Full = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;
  const ipv6Compressed = /^(([0-9a-fA-F]{1,4}:)*)?::([0-9a-fA-F]{1,4}:)*[0-9a-fA-F]{1,4}$/;
  const ipv6Simple = /^::1?$/; // ::1 (loopback) or :: (unspecified)

  return ipv6Full.test(ip) || ipv6Compressed.test(ip) || ipv6Simple.test(ip) || ip.includes("::");
}

// Helper function to extract location from IP
function extractLocationInfo(ip: string): {
  city?: string;
  country?: string;
} {
  // Validate IP before lookup to prevent errors
  if (!ip || ip === "unknown" || !isValidIpFormat(ip)) {
    return { city: undefined, country: undefined };
  }

  try {
    const geo = geoip.lookup(ip);
    return {
      city: geo?.city || undefined,
      country: geo?.country || undefined,
    };
  } catch (_error) {
    // Log warning and return undefined on lookup failure
    console.warn(`Geolocation lookup failed for IP: ${ip}`, _error);
    return { city: undefined, country: undefined };
  }
}

// Session expiry constants
const SESSION_EXPIRY_WEB = 24 * 60 * 60 * 1000; // 24 hours for web
const SESSION_EXPIRY_MOBILE = 30 * 24 * 60 * 60 * 1000; // 30 days for mobile (matches refresh token)

// Complete login flow - creates session, device session, and login log
async function completeLoginFlowService(
  req: Request,
  account_id: string,
  options: { isMobile?: boolean } = {}
): Promise<{
  session: Session;
  tokens: TokenPair;
  device_session: DeviceSession;
  login_log: LoginLog;
}> {
  const { isMobile = false } = options;
  // Generate device ID consistently using utility function
  const device_id = generateDeviceIdFromRequest(req);
  const ip_address = extractIpAddress(req);
  const user_agent = extractUserAgent(req);

  // Extract device and location info
  const deviceInfo = extractDeviceInfo(user_agent, req);
  const locationInfo = extractLocationInfo(ip_address);

  // Session expiry should match refresh token expiry for consistent behavior
  // Mobile: 30 days, Web: 24 hours
  const sessionExpiry = isMobile ? SESSION_EXPIRY_MOBILE : SESSION_EXPIRY_WEB;

  // Create session
  const session = await createSessionService({
    account_id,
    device_id,
    ip_address,
    user_agent,
    expires_in: sessionExpiry,
  });

  // Generate token pair (access + refresh tokens)
  // Mobile clients get 30-day refresh tokens, web clients get 6-hour tokens
  const tokens = await generateTokenPair(account_id, session.id, { isMobile });

  // Create or update device session
  const device_session = await createOrUpdateDeviceSessionService({
    account_id,
    device_id,
    ...deviceInfo,
    ...locationInfo,
  });

  // Create login log
  const login_log = await createLoginLogService({
    account_id,
    ip_address,
    ...deviceInfo,
    ...locationInfo,
  });

  return {
    session,
    tokens,
    device_session,
    login_log,
  };
}

export {
  createSessionService,
  generateJWTTokenService,
  verifyJWTTokenService,
  getActiveSessionsService,
  getActiveSessionsWithDeviceInfoService,
  revokeSessionService,
  revokeSessionByDeviceService,
  revokeAllSessionsService,
  cleanupExpiredSessionsService,
  deleteOldSessionsService,
  getSessionStatsService,
  createOrUpdateDeviceSessionService,
  getDeviceSessionsService,
  createLoginLogService,
  getLoginLogsService,
  createAuditLogService,
  getAuditLogsService,
  getMyAuditLogsService,
  getEntityAuditLogsService,
  extractDeviceInfo,
  extractLocationInfo,
  completeLoginFlowService,
  type CreateSessionData,
  type CreateDeviceSessionData,
  type CreateLoginLogData,
  type CreateAuditLogData,
  type JWTPayload,
  type ActiveSessionInfo,
};
