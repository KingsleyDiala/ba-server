/**
 * Web Push URL Mapper
 * Maps mobile screen paths from push notification templates to web client URLs.
 * Used by the notification dispatcher when building web push payloads.
 *
 * The mobile app uses paths like /(student)/requests-offers?tab=outgoing&status=approved
 * The web client uses paths like /fs-manager/calendar, /fs-manager/requests/leave-requests, etc.
 *
 * The web client is an admin management interface, so most mobile student/instructor
 * screens map to admin-level views (calendar, student details, etc.)
 */

/**
 * Maps a mobile screen path to a web client URL.
 * Always returns a string — falls back to "/notifications" for unmapped paths.
 */
export function mapScreenToWebUrl(
  screen?: string,
  _entityType?: string,
  entityId?: string
): string {
  if (!screen) {
    return "/notifications";
  }

  // Student booking requests → calendar (admin manages bookings via calendar)
  if (screen.startsWith("/(student)/requests-offers")) {
    return "/fs-manager/calendar";
  }

  // Instructor booking requests → calendar
  if (screen.startsWith("/(instructor)/requests-offers")) {
    return "/fs-manager/calendar";
  }

  // Student balance → invoices page
  if (screen.startsWith("/(student)/balance")) {
    return "/fs-manager/finsuite/invoices";
  }

  // Instructor lesson attendance → course planner
  if (screen.startsWith("/(instructor)/lessons/attendance")) {
    return entityId
      ? `/fs-manager/course-planner?lessonId=${entityId}`
      : "/fs-manager/course-planner";
  }

  // Instructor vacation/leave requests
  if (screen.startsWith("/(instructor)/vacation-requests")) {
    return "/fs-manager/requests/leave-requests";
  }

  // Admin leave requests (already a web-style path)
  if (screen.startsWith("/leave-requests")) {
    return "/fs-manager/requests/leave-requests";
  }

  // Calendar-related
  if (screen.includes("calendar")) {
    return "/fs-manager/calendar";
  }

  // Generic lessons → calendar
  if (screen.startsWith("/(student)/lessons") || screen.startsWith("/(instructor)/lessons")) {
    return "/fs-manager/calendar";
  }

  // Notifications
  if (screen.includes("notifications")) {
    return "/notifications";
  }

  // Default: notifications page (safe fallback)
  return "/notifications";
}
