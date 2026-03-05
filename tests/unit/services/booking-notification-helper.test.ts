import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============================================================
// Mock Dependencies
// ============================================================

// Mock notification-service
const mockCreateNotification = jest.fn();
jest.unstable_mockModule("../../../src/services/notification-service.js", () => ({
  __esModule: true,
  createNotification: mockCreateNotification,
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

// Mock notification-preference-service
const mockIsInappNotificationEnabled = jest.fn();
jest.unstable_mockModule("../../../src/services/notification-preference-service.js", () => ({
  __esModule: true,
  isInappNotificationEnabled: mockIsInappNotificationEnabled,
}));

// Mock logger
const mockLoggerDebug = jest.fn();
const mockLoggerError = jest.fn();
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: mockLoggerError,
    debug: mockLoggerDebug,
  },
}));

// ============================================================
// Import After Mocks
// ============================================================

describe("Booking Notification Helper", () => {
  let bookingNotificationHelper: typeof import("../../../src/services/booking-notification-helper.js");

  // Mock Prisma enums
  const NotificationType = {
    APPOINTMENT: "APPOINTMENT",
    SUCCESS: "SUCCESS",
    WARNING: "WARNING",
    INFO: "INFO",
  };

  const NotificationPriority = {
    HIGH: "HIGH",
    NORMAL: "NORMAL",
    LOW: "LOW",
  };

  beforeAll(async () => {
    bookingNotificationHelper = await import(
      "../../../src/services/booking-notification-helper.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default: notifications are enabled
    mockIsInappNotificationEnabled.mockResolvedValue(true);
    // Default: notification creation succeeds
    mockCreateNotification.mockResolvedValue({
      id: "notification-123",
      account_id: "account-123",
      type: NotificationType.APPOINTMENT,
      title: "Test",
      message: "Test message",
      priority: NotificationPriority.NORMAL,
    });
  });

  // ============================================================
  // Test Data Factory
  // ============================================================

  const createBookingNotificationData = (overrides = {}) => ({
    accountId: "account-123",
    bookingRequestId: "booking-request-456",
    studentName: "Max Mustermann",
    instructorName: "Hans Fahrlehrer",
    lessonDate: "15.01.2025",
    lessonTime: "14:00",
    lessonType: "Fahrstunde",
    appointmentId: "appointment-789",
    rejectionReason: undefined,
    ...overrides,
  });

  const createRescheduleNotificationData = (overrides = {}) => ({
    ...createBookingNotificationData(),
    originalDate: "15.01.2025",
    originalTime: "14:00",
    proposedDate: "16.01.2025",
    proposedTime: "15:00",
    ...overrides,
  });

  // ============================================================
  // Student-Initiated Booking Request Notifications
  // ============================================================

  describe("createNewBookingRequestNotification", () => {
    it("should create notification for new booking request to instructor", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createNewBookingRequestNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: data.accountId,
          type: NotificationType.APPOINTMENT,
          title: "Neue Buchungsanfrage",
          message: expect.stringContaining(data.studentName!),
          message: expect.stringContaining(data.lessonDate),
          message: expect.stringContaining(data.lessonTime),
          priority: NotificationPriority.HIGH,
          entity_type: "booking_request",
          entity_id: data.bookingRequestId,
          action_url: "/(instructor)/requests-offers?tab=requests",
        })
      );
    });

    it("should skip notification when in-app notifications are disabled", async () => {
      mockIsInappNotificationEnabled.mockResolvedValue(false);
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createNewBookingRequestNotification(data);

      expect(mockCreateNotification).not.toHaveBeenCalled();
      expect(mockLoggerDebug).toHaveBeenCalledWith(
        expect.stringContaining("Skipping"),
        expect.objectContaining({ accountId: data.accountId })
      );
    });

    it("should handle errors gracefully and log them", async () => {
      mockCreateNotification.mockRejectedValue(new Error("Database error"));
      const data = createBookingNotificationData();

      // Should not throw
      await expect(
        bookingNotificationHelper.createNewBookingRequestNotification(data)
      ).resolves.not.toThrow();

      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.stringContaining("Failed to create"),
        expect.objectContaining({ data })
      );
    });
  });

  describe("createBookingApprovedNotification", () => {
    it("should create success notification when booking is approved", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createBookingApprovedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: data.accountId,
          type: NotificationType.SUCCESS,
          title: "Buchung bestätigt",
          priority: NotificationPriority.NORMAL,
          action_url: "/(student)/lessons",
        })
      );
    });

    it("should include appointment ID in metadata", async () => {
      const data = createBookingNotificationData({ appointmentId: "apt-123" });

      await bookingNotificationHelper.createBookingApprovedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            appointmentId: "apt-123",
          }),
        })
      );
    });
  });

  describe("createBookingRejectedNotification", () => {
    it("should create warning notification when booking is rejected", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createBookingRejectedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.WARNING,
          title: "Buchung abgelehnt",
          priority: NotificationPriority.NORMAL,
          action_url: "/(student)/requests-offers?tab=requests",
        })
      );
    });

    it("should include rejection reason when provided", async () => {
      const data = createBookingNotificationData({
        rejectionReason: "Zeitkonflikt mit anderem Termin",
      });

      await bookingNotificationHelper.createBookingRejectedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("Zeitkonflikt mit anderem Termin"),
          metadata: expect.objectContaining({
            rejectionReason: "Zeitkonflikt mit anderem Termin",
          }),
        })
      );
    });

    it("should not include rejection reason in message when not provided", async () => {
      const data = createBookingNotificationData({ rejectionReason: undefined });

      await bookingNotificationHelper.createBookingRejectedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.not.stringContaining("Grund:"),
        })
      );
    });
  });

  describe("createBookingCancelledNotification", () => {
    it("should create info notification for cancelled booking", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createBookingCancelledNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.INFO,
          title: "Buchung storniert",
          message: expect.stringContaining(data.studentName!),
          action_url: "/(instructor)/requests-offers?tab=requests",
        })
      );
    });
  });

  describe("createBookingExpiredNotification", () => {
    it("should create low-priority info notification for expired booking", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createBookingExpiredNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.INFO,
          title: "Buchungsanfrage abgelaufen",
          priority: NotificationPriority.LOW,
          action_url: "/(student)/requests-offers?tab=requests",
        })
      );
    });
  });

  // ============================================================
  // Lesson Offer Notifications
  // ============================================================

  describe("createNewLessonOfferNotification", () => {
    it("should create notification for new lesson offer from instructor", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createNewLessonOfferNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.APPOINTMENT,
          title: "Neues Fahrstundenangebot",
          message: expect.stringContaining(data.instructorName!),
          priority: NotificationPriority.HIGH,
          action_url: "/(student)/requests-offers?tab=offers",
        })
      );
    });
  });

  describe("createLessonOfferAcceptedNotification", () => {
    it("should create success notification when offer is accepted", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createLessonOfferAcceptedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.SUCCESS,
          title: "Angebot angenommen",
          message: expect.stringContaining(data.studentName!),
          action_url: "/(instructor)/lessons",
        })
      );
    });
  });

  describe("createLessonOfferDeclinedNotification", () => {
    it("should create info notification when offer is declined", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createLessonOfferDeclinedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.INFO,
          title: "Angebot abgelehnt",
          action_url: "/(instructor)/lessons/new",
        })
      );
    });
  });

  describe("createLessonOfferWithdrawnNotification", () => {
    it("should create info notification when offer is withdrawn", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createLessonOfferWithdrawnNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.INFO,
          title: "Angebot zurückgezogen",
          message: expect.stringContaining(data.instructorName!),
          action_url: "/(student)/requests-offers?tab=offers",
        })
      );
    });
  });

  // ============================================================
  // Instructor-Initiated Reschedule Request Notifications
  // ============================================================

  describe("createRescheduleRequestNotification", () => {
    it("should create notification for reschedule request from instructor", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createRescheduleRequestNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.APPOINTMENT,
          title: "Verschiebungsanfrage",
          message: expect.stringContaining(data.originalDate),
          message: expect.stringContaining(data.proposedDate),
          priority: NotificationPriority.HIGH,
          action_url: "/(student)/requests-offers?tab=reschedules",
        })
      );
    });

    it("should include both original and proposed times in metadata", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createRescheduleRequestNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            originalDate: data.originalDate,
            originalTime: data.originalTime,
            proposedDate: data.proposedDate,
            proposedTime: data.proposedTime,
          }),
        })
      );
    });
  });

  describe("createRescheduleApprovedNotification", () => {
    it("should create success notification for approved reschedule", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createRescheduleApprovedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.SUCCESS,
          title: "Verschiebung bestätigt",
          message: expect.stringContaining(data.studentName!),
          action_url: "/(instructor)/lessons",
        })
      );
    });
  });

  describe("createRescheduleRejectedNotification", () => {
    it("should create info notification for rejected reschedule", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createRescheduleRejectedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.INFO,
          title: "Verschiebung abgelehnt",
          message: expect.stringContaining(data.originalDate),
          action_url: "/(instructor)/lessons",
        })
      );
    });
  });

  describe("createRescheduleExpiredNotification", () => {
    it("should create info notification for expired reschedule", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createRescheduleExpiredNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.INFO,
          title: "Verschiebungsanfrage abgelaufen",
          action_url: "/(instructor)/lessons",
        })
      );
    });
  });

  describe("createRescheduleWithdrawnNotification", () => {
    it("should create info notification for withdrawn reschedule", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createRescheduleWithdrawnNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.INFO,
          title: "Verschiebungsanfrage zurückgezogen",
          message: expect.stringContaining(data.instructorName!),
          action_url: "/(student)/lessons",
        })
      );
    });
  });

  // ============================================================
  // Student-Initiated Reschedule Request Notifications
  // ============================================================

  describe("createStudentRescheduleRequestNotification", () => {
    it("should create notification for reschedule request from student", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createStudentRescheduleRequestNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.APPOINTMENT,
          title: "Verschiebungsanfrage vom Fahrschüler",
          message: expect.stringContaining(data.studentName!),
          priority: NotificationPriority.HIGH,
          action_url: "/(instructor)/requests-offers?tab=requests",
        })
      );
    });
  });

  describe("createStudentRescheduleApprovedNotification", () => {
    it("should create success notification for approved student reschedule", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createStudentRescheduleApprovedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.SUCCESS,
          title: "Verschiebung genehmigt",
          message: expect.stringContaining(data.instructorName!),
          message: expect.stringContaining(data.proposedDate),
          action_url: "/(student)/lessons",
        })
      );
    });
  });

  describe("createStudentRescheduleRejectedNotification", () => {
    it("should create info notification for rejected student reschedule", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createStudentRescheduleRejectedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.INFO,
          title: "Verschiebung abgelehnt",
          message: expect.stringContaining(data.instructorName!),
          action_url: "/(student)/lessons",
        })
      );
    });

    it("should include rejection reason when provided", async () => {
      const data = createRescheduleNotificationData({
        rejectionReason: "Der vorgeschlagene Termin ist nicht verfügbar",
      });

      await bookingNotificationHelper.createStudentRescheduleRejectedNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("Der vorgeschlagene Termin ist nicht verfügbar"),
        })
      );
    });
  });

  describe("createStudentRescheduleWithdrawnNotification", () => {
    it("should create info notification for withdrawn student reschedule", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createStudentRescheduleWithdrawnNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.INFO,
          title: "Verschiebungsanfrage zurückgezogen",
          message: expect.stringContaining(data.studentName!),
          action_url: "/(instructor)/lessons",
        })
      );
    });
  });

  // ============================================================
  // Edge Cases and Error Handling
  // ============================================================

  describe("Error Handling", () => {
    it("should catch and log notification creation errors without throwing", async () => {
      mockCreateNotification.mockRejectedValue(new Error("Prisma connection error"));
      const data = createBookingNotificationData();

      // All notification functions should handle errors gracefully
      await expect(
        bookingNotificationHelper.createNewBookingRequestNotification(data)
      ).resolves.toBeUndefined();

      await expect(
        bookingNotificationHelper.createBookingApprovedNotification(data)
      ).resolves.toBeUndefined();

      await expect(
        bookingNotificationHelper.createBookingRejectedNotification(data)
      ).resolves.toBeUndefined();
    });

    it("should catch and log preference check errors without throwing", async () => {
      mockIsInappNotificationEnabled.mockRejectedValue(new Error("Preference service error"));
      const data = createBookingNotificationData();

      await expect(
        bookingNotificationHelper.createNewBookingRequestNotification(data)
      ).resolves.toBeUndefined();

      expect(mockLoggerError).toHaveBeenCalled();
    });
  });

  describe("Notification Preference Check", () => {
    it("should use lesson_confirmations preference for booking notifications", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createNewBookingRequestNotification(data);

      expect(mockIsInappNotificationEnabled).toHaveBeenCalledWith(
        data.accountId,
        "lesson_confirmations"
      );
    });

    it("should use schedule_changes preference for reschedule notifications", async () => {
      const data = createRescheduleNotificationData();

      await bookingNotificationHelper.createRescheduleRequestNotification(data);

      expect(mockIsInappNotificationEnabled).toHaveBeenCalledWith(
        data.accountId,
        "schedule_changes"
      );
    });
  });

  describe("Metadata Structure", () => {
    it("should always include entity_type as booking_request", async () => {
      const data = createBookingNotificationData();

      await bookingNotificationHelper.createNewBookingRequestNotification(data);
      await bookingNotificationHelper.createBookingApprovedNotification(data);
      await bookingNotificationHelper.createBookingRejectedNotification(data);

      const calls = mockCreateNotification.mock.calls;
      calls.forEach(call => {
        expect(call[0]).toMatchObject({
          entity_type: "booking_request",
          entity_id: data.bookingRequestId,
        });
      });
    });

    it("should include all relevant data in metadata for lesson offers", async () => {
      const data = createBookingNotificationData({
        lessonType: "Autobahnfahrt",
      });

      await bookingNotificationHelper.createNewLessonOfferNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            instructorName: data.instructorName,
            lessonDate: data.lessonDate,
            lessonTime: data.lessonTime,
            lessonType: "Autobahnfahrt",
          }),
        })
      );
    });
  });

  describe("Message Content", () => {
    it("should format booking request message correctly", async () => {
      const data = createBookingNotificationData({
        studentName: "Anna Schmidt",
        lessonDate: "20.02.2025",
        lessonTime: "10:30",
      });

      await bookingNotificationHelper.createNewBookingRequestNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringMatching(/Anna Schmidt.*20\.02\.2025.*10:30/),
        })
      );
    });

    it("should format reschedule request message with arrow notation", async () => {
      const data = createRescheduleNotificationData({
        originalDate: "15.01.2025",
        originalTime: "14:00",
        proposedDate: "16.01.2025",
        proposedTime: "15:00",
      });

      await bookingNotificationHelper.createRescheduleRequestNotification(data);

      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("→"),
        })
      );
    });
  });
});
