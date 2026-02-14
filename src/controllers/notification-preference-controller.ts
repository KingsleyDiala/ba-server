/**
 * Notification Preference Controller
 * Handles HTTP requests for notification preferences
 * Supports push, email, and SMS channels
 */

import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import { NotificationPreference } from "@prisma/client";
import {
  getNotificationPreference,
  updateNotificationPreference,
  UpdateNotificationPreferenceInput,
} from "../services/notification-preference-service.js";
import {
  createResponseMessages,
  getLanguageFromReq,
} from "../utils/response-translation-helper.js";

// ============================================================
// Types
// ============================================================

interface AuthenticatedRequest extends Request {
  account?: {
    id: string;
    email: string;
    entity_type: string;
    entity_id: string;
  };
}

/** Channel preferences structure for API response */
interface ChannelPreferences {
  upcomingLessons: boolean;
  lessonConfirmations: boolean;
  scheduleChanges: boolean;
  platformUpdates: boolean;
}

/** Full preferences response structure */
interface PreferencesResponse {
  pushEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inappEnabled: boolean;
  push: ChannelPreferences;
  email: ChannelPreferences;
  sms: ChannelPreferences;
  inapp: ChannelPreferences;
}

// ============================================================
// Helpers
// ============================================================

/**
 * Transform database preference to API response format
 */
function transformToResponse(preference: NotificationPreference): PreferencesResponse {
  return {
    pushEnabled: preference.push_enabled,
    emailEnabled: preference.email_enabled,
    smsEnabled: preference.sms_enabled,
    inappEnabled: preference.inapp_enabled,
    push: {
      upcomingLessons: preference.push_upcoming_lessons,
      lessonConfirmations: preference.push_lesson_confirmations,
      scheduleChanges: preference.push_schedule_changes,
      platformUpdates: preference.push_platform_updates,
    },
    email: {
      upcomingLessons: preference.email_upcoming_lessons,
      lessonConfirmations: preference.email_lesson_confirmations,
      scheduleChanges: preference.email_schedule_changes,
      platformUpdates: preference.email_platform_updates,
    },
    sms: {
      upcomingLessons: preference.sms_upcoming_lessons,
      lessonConfirmations: preference.sms_lesson_confirmations,
      scheduleChanges: preference.sms_schedule_changes,
      platformUpdates: preference.sms_platform_updates,
    },
    inapp: {
      upcomingLessons: preference.inapp_upcoming_lessons,
      lessonConfirmations: preference.inapp_lesson_confirmations,
      scheduleChanges: preference.inapp_schedule_changes,
      platformUpdates: preference.inapp_platform_updates,
    },
  };
}

/**
 * Parse request body and map to database format
 * Accepts nested structure or flat structure
 */
function parseRequestBody(body: Record<string, unknown>): UpdateNotificationPreferenceInput {
  const data: UpdateNotificationPreferenceInput = {};

  // Master toggles (camelCase)
  if (body.pushEnabled !== undefined) {
    data.push_enabled = body.pushEnabled as boolean;
  }
  if (body.emailEnabled !== undefined) {
    data.email_enabled = body.emailEnabled as boolean;
  }
  if (body.smsEnabled !== undefined) {
    data.sms_enabled = body.smsEnabled as boolean;
  }
  if (body.inappEnabled !== undefined) {
    data.inapp_enabled = body.inappEnabled as boolean;
  }

  // Master toggles (snake_case)
  if (body.push_enabled !== undefined) {
    data.push_enabled = body.push_enabled as boolean;
  }
  if (body.email_enabled !== undefined) {
    data.email_enabled = body.email_enabled as boolean;
  }
  if (body.sms_enabled !== undefined) {
    data.sms_enabled = body.sms_enabled as boolean;
  }
  if (body.inapp_enabled !== undefined) {
    data.inapp_enabled = body.inapp_enabled as boolean;
  }

  // Nested structure: push.upcomingLessons, email.lessonConfirmations, etc.
  const push = body.push as Record<string, boolean> | undefined;
  const email = body.email as Record<string, boolean> | undefined;
  const sms = body.sms as Record<string, boolean> | undefined;
  const inapp = body.inapp as Record<string, boolean> | undefined;

  if (push) {
    if (push.upcomingLessons !== undefined) {
      data.push_upcoming_lessons = push.upcomingLessons;
    }
    if (push.lessonConfirmations !== undefined) {
      data.push_lesson_confirmations = push.lessonConfirmations;
    }
    if (push.scheduleChanges !== undefined) {
      data.push_schedule_changes = push.scheduleChanges;
    }
    if (push.platformUpdates !== undefined) {
      data.push_platform_updates = push.platformUpdates;
    }
  }

  if (email) {
    if (email.upcomingLessons !== undefined) {
      data.email_upcoming_lessons = email.upcomingLessons;
    }
    if (email.lessonConfirmations !== undefined) {
      data.email_lesson_confirmations = email.lessonConfirmations;
    }
    if (email.scheduleChanges !== undefined) {
      data.email_schedule_changes = email.scheduleChanges;
    }
    if (email.platformUpdates !== undefined) {
      data.email_platform_updates = email.platformUpdates;
    }
  }

  if (sms) {
    if (sms.upcomingLessons !== undefined) {
      data.sms_upcoming_lessons = sms.upcomingLessons;
    }
    if (sms.lessonConfirmations !== undefined) {
      data.sms_lesson_confirmations = sms.lessonConfirmations;
    }
    if (sms.scheduleChanges !== undefined) {
      data.sms_schedule_changes = sms.scheduleChanges;
    }
    if (sms.platformUpdates !== undefined) {
      data.sms_platform_updates = sms.platformUpdates;
    }
  }

  if (inapp) {
    if (inapp.upcomingLessons !== undefined) {
      data.inapp_upcoming_lessons = inapp.upcomingLessons;
    }
    if (inapp.lessonConfirmations !== undefined) {
      data.inapp_lesson_confirmations = inapp.lessonConfirmations;
    }
    if (inapp.scheduleChanges !== undefined) {
      data.inapp_schedule_changes = inapp.scheduleChanges;
    }
    if (inapp.platformUpdates !== undefined) {
      data.inapp_platform_updates = inapp.platformUpdates;
    }
  }

  // Also accept flat snake_case format (for admin/direct API usage)
  if (body.push_upcoming_lessons !== undefined) {
    data.push_upcoming_lessons = body.push_upcoming_lessons as boolean;
  }
  if (body.push_lesson_confirmations !== undefined) {
    data.push_lesson_confirmations = body.push_lesson_confirmations as boolean;
  }
  if (body.push_schedule_changes !== undefined) {
    data.push_schedule_changes = body.push_schedule_changes as boolean;
  }
  if (body.push_platform_updates !== undefined) {
    data.push_platform_updates = body.push_platform_updates as boolean;
  }
  if (body.email_upcoming_lessons !== undefined) {
    data.email_upcoming_lessons = body.email_upcoming_lessons as boolean;
  }
  if (body.email_lesson_confirmations !== undefined) {
    data.email_lesson_confirmations = body.email_lesson_confirmations as boolean;
  }
  if (body.email_schedule_changes !== undefined) {
    data.email_schedule_changes = body.email_schedule_changes as boolean;
  }
  if (body.email_platform_updates !== undefined) {
    data.email_platform_updates = body.email_platform_updates as boolean;
  }
  if (body.sms_upcoming_lessons !== undefined) {
    data.sms_upcoming_lessons = body.sms_upcoming_lessons as boolean;
  }
  if (body.sms_lesson_confirmations !== undefined) {
    data.sms_lesson_confirmations = body.sms_lesson_confirmations as boolean;
  }
  if (body.sms_schedule_changes !== undefined) {
    data.sms_schedule_changes = body.sms_schedule_changes as boolean;
  }
  if (body.sms_platform_updates !== undefined) {
    data.sms_platform_updates = body.sms_platform_updates as boolean;
  }
  if (body.inapp_upcoming_lessons !== undefined) {
    data.inapp_upcoming_lessons = body.inapp_upcoming_lessons as boolean;
  }
  if (body.inapp_lesson_confirmations !== undefined) {
    data.inapp_lesson_confirmations = body.inapp_lesson_confirmations as boolean;
  }
  if (body.inapp_schedule_changes !== undefined) {
    data.inapp_schedule_changes = body.inapp_schedule_changes as boolean;
  }
  if (body.inapp_platform_updates !== undefined) {
    data.inapp_platform_updates = body.inapp_platform_updates as boolean;
  }

  return data;
}

// ============================================================
// Controllers
// ============================================================

/**
 * GET /accounts/notification-preferences
 * Get notification preferences for the authenticated user
 */
export const getNotificationPreferences = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const accountId = req.account?.id;
    if (!accountId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const preference = await getNotificationPreference(accountId);

    res.json({
      success: true,
      data: transformToResponse(preference),
    });
  }
);

/**
 * PUT /accounts/notification-preferences
 * Update notification preferences for the authenticated user
 */
export const updateNotificationPreferences = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const accountId = req.account?.id;
    if (!accountId) {
      res.status(401).json({
        success: false,
        message: rm.error.auth.authenticationRequired(),
      });
      return;
    }

    const data = parseRequestBody(req.body);
    const preference = await updateNotificationPreference(accountId, data);

    res.json({
      success: true,
      message: rm.general.dataSaved(),
      data: transformToResponse(preference),
    });
  }
);
