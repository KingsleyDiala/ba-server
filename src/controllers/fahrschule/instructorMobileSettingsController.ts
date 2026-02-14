/**
 * Instructor Mobile Settings Controller
 * Handles admin management of instructor mobile access settings and sessions
 */

import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import prisma from "@/prismaClient.js";
import {
  getInstructorMobileSettings,
  updateInstructorMobileSettings,
  getInstructorMobileRestrictions,
} from "@/services/db/fahrschule/instructor-mobile-settings.js";
import {
  getActiveSessionsWithDeviceInfoService,
  revokeSessionService,
} from "@/services/db/auth/session-service.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
// Fix #19: Proper interface for session objects instead of `any`
interface MobileSession {
  id: string;
  browser?: string;
  os?: string;
  device_type?: string;
  ip_address?: string;
  last_active?: string;
  created_at?: string;
}

// Fix #36: Extract duplicate session filter logic to shared helper
function filterMobileSessions(sessions: MobileSession[]): MobileSession[] {
  return sessions.filter(s => s.browser?.startsWith("BAMobile") || s.device_type === "mobile");
}

/**
 * Get mobile settings for an instructor (admin view).
 * Includes active mobile sessions and last login info.
 * @route GET /api/v1/fahrschule/instructors/:instructorId/mobile-settings
 */
const getMobileSettings: RequestHandler = asyncHandler(async (req, res) => {
  // Fix #16: Removed redundant try/catch (asyncHandler handles errors)
  const { instructorId } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  if (!instructorId) {
    // Fix #6: Use proper namespaced translation key
    res.status(400).json({
      success: false,
      message: rm.error.general("validation.id_required", { entity: "instructor" }),
    });
    return;
  }

  const settings = await getInstructorMobileSettings(instructorId);

  // Get instructor's account to find mobile sessions
  const account = await prisma.account.findFirst({
    where: { entity_id: instructorId, entity_type: "INSTRUCTOR" },
    select: { id: true },
  });

  let sessions: MobileSession[] = [];
  let lastLogin: string | null = null;

  if (account) {
    const result = await getActiveSessionsWithDeviceInfoService(account.id);
    // Fix #36: Use shared filter helper
    sessions = filterMobileSessions(result.sessions);

    // Get last login from login_logs
    const lastLoginLog = await prisma.loginLog.findFirst({
      where: { account_id: account.id },
      orderBy: { login_at: "desc" },
      select: { login_at: true },
    });
    lastLogin = lastLoginLog?.login_at?.toISOString() ?? null;
  }

  res.status(200).json({
    success: true,
    data: {
      settings,
      sessions,
      total_sessions: sessions.length,
      last_login: lastLogin,
    },
  });
});

/**
 * Update mobile settings for an instructor.
 * When disabling mobile_access_enabled, also revokes all mobile sessions.
 * @route PATCH /api/v1/fahrschule/instructors/:instructorId/mobile-settings
 */
const updateMobileSettings: RequestHandler = asyncHandler(async (req, res) => {
  // Fix #16: Removed redundant try/catch (asyncHandler handles errors)
  const { instructorId } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  if (!instructorId) {
    // Fix #6: Use proper namespaced translation key
    res.status(400).json({
      success: false,
      message: rm.error.general("validation.id_required", { entity: "instructor" }),
    });
    return;
  }

  // Fix #1: Whitelist only allowed fields (mass assignment prevention)
  const {
    mobile_access_enabled,
    push_notifications_enabled,
    availability_self_edit,
    student_contact_visible,
    lesson_management_mode,
    document_access_enabled,
    offline_caching_enabled,
  } = req.body;

  // Validate lesson_management_mode if provided
  if (lesson_management_mode !== undefined) {
    const validModes = ["FULL", "READ_ONLY"];
    if (!validModes.includes(lesson_management_mode)) {
      res.status(400).json({
        success: false,
        message: rm.error.validation.invalidValue("lesson_management_mode"),
      });
      return;
    }
  }

  // Fix #1: Build update data from whitelisted fields only
  const updateData = {
    ...(mobile_access_enabled !== undefined && { mobile_access_enabled }),
    ...(push_notifications_enabled !== undefined && { push_notifications_enabled }),
    ...(availability_self_edit !== undefined && { availability_self_edit }),
    ...(student_contact_visible !== undefined && { student_contact_visible }),
    ...(lesson_management_mode !== undefined && { lesson_management_mode }),
    ...(document_access_enabled !== undefined && { document_access_enabled }),
    ...(offline_caching_enabled !== undefined && { offline_caching_enabled }),
  };

  const updatedSettings = await updateInstructorMobileSettings(instructorId, updateData);

  // If mobile access was disabled, revoke all mobile sessions and clear push token
  // Fix #1: Use destructured variable instead of req.body
  if (mobile_access_enabled === false) {
    const account = await prisma.account.findFirst({
      where: { entity_id: instructorId, entity_type: "INSTRUCTOR" },
      select: { id: true },
    });

    if (account) {
      const result = await getActiveSessionsWithDeviceInfoService(account.id);
      // Fix #36: Use shared filter helper
      const mobileSessions = filterMobileSessions(result.sessions);
      // Fix #7: Use Promise.all instead of sequential revocation
      await Promise.all(
        mobileSessions.map(session => revokeSessionService(session.id, account.id))
      );

      // Clear push token
      await prisma.account.update({
        where: { id: account.id },
        data: { push_token: null, push_token_platform: null, push_token_updated_at: null },
      });
    }
  }

  res.status(200).json({
    success: true,
    message: rm.instructor.mobileSettingsUpdated(),
    data: updatedSettings,
  });
});

/**
 * Revoke all active mobile sessions for an instructor.
 * @route POST /api/v1/fahrschule/instructors/:instructorId/mobile-settings/revoke-all-sessions
 */
const revokeAllMobileSessions: RequestHandler = asyncHandler(async (req, res) => {
  // Fix #16: Removed redundant try/catch (asyncHandler handles errors)
  const { instructorId } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  if (!instructorId) {
    // Fix #6: Use proper namespaced translation key
    res.status(400).json({
      success: false,
      message: rm.error.general("validation.id_required", { entity: "instructor" }),
    });
    return;
  }

  const account = await prisma.account.findFirst({
    where: { entity_id: instructorId, entity_type: "INSTRUCTOR" },
    select: { id: true },
  });

  if (!account) {
    res.status(404).json({ success: false, message: rm.error.auth.accountNotFound() });
    return;
  }

  const result = await getActiveSessionsWithDeviceInfoService(account.id);
  // Fix #36: Use shared filter helper
  const mobileSessions = filterMobileSessions(result.sessions);

  // Fix #7: Use Promise.all instead of sequential revocation
  await Promise.all(mobileSessions.map(session => revokeSessionService(session.id, account.id)));
  const revokedCount = mobileSessions.length;

  res.status(200).json({
    success: true,
    message: rm.instructor.mobileSessionsRevoked(),
    data: { revoked_count: revokedCount },
  });
});

/**
 * Revoke a specific mobile session for an instructor.
 * @route DELETE /api/v1/fahrschule/instructors/:instructorId/mobile-settings/sessions/:sessionId
 */
const revokeMobileSession: RequestHandler = asyncHandler(async (req, res) => {
  // Fix #16: Removed redundant try/catch (asyncHandler handles errors)
  const { instructorId, sessionId } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  if (!instructorId || !sessionId) {
    // Fix #6: Use proper namespaced translation key
    res.status(400).json({
      success: false,
      message: rm.error.general("validation.fields_required", {
        fields: "instructorId, sessionId",
      }),
    });
    return;
  }

  const account = await prisma.account.findFirst({
    where: { entity_id: instructorId, entity_type: "INSTRUCTOR" },
    select: { id: true },
  });

  if (!account) {
    res.status(404).json({ success: false, message: rm.error.auth.accountNotFound() });
    return;
  }

  try {
    await revokeSessionService(sessionId, account.id);
  } catch {
    res.status(404).json({
      success: false,
      message: rm.error.auth.sessionNotFound(),
    });
    return;
  }

  res.status(200).json({
    success: true,
    message: rm.instructor.mobileSessionRevoked(),
  });
});

/**
 * Get mobile restrictions for the currently authenticated instructor (self-access).
 * @route GET /api/v1/fahrschule/instructors/:instructorId/mobile-restrictions
 */
const getMobileRestrictions: RequestHandler = asyncHandler(async (req, res) => {
  const { instructorId } = req.params;
  const restrictions = await getInstructorMobileRestrictions(instructorId);
  res.status(200).json({
    success: true,
    data: restrictions,
  });
});

export {
  getMobileSettings,
  updateMobileSettings,
  revokeAllMobileSessions,
  revokeMobileSession,
  getMobileRestrictions,
};
