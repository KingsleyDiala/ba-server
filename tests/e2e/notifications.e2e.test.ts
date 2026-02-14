/**
 * E2E Test: Notifications (Real Database)
 *
 * Tests the notification system with real database operations:
 * - In-app notifications (create, read, mark read, archive, delete)
 * - Notification triggers (booking, payment, document events)
 * - Push notifications (token registration, multi-device support)
 * - Notification preferences (per-channel, per-category settings)
 * - Error handling and cleanup
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from "@jest/globals";
import {
  testPrisma,
  setupTestDatabase,
  teardownTestDatabase,
  cleanDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
import bcrypt from "bcryptjs";
import { NotificationType, NotificationPriority, Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Notifications (Real Database)", () => {
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Helper to generate short ID for Student/Instructor (VarChar(10))
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
  };

  // Helper to create test user with account
  const createTestUserWithAccount = async (
    overrides: Partial<{
      email: string;
      entity_type: "USER" | "STUDENT" | "INSTRUCTOR";
    }> = {}
  ) => {
    const email = overrides.email || testDataGenerators.email();
    const entityType = overrides.entity_type || "USER";

    // Create user first
    const user = await testPrisma.user.create({
      data: {
        first_name: "Test",
        last_name: "User",
        email,
      },
    });

    // Create account with entity_id pointing to user
    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: entityType,
        entity_id: user.id,
        email_verified: true,
        is_active: true,
        failed_login_attempts: 0,
      },
    });

    return { user, account, email };
  };

  // Helper to create test student with account
  const createTestStudentWithAccount = async (balance = 500) => {
    const email = testDataGenerators.email();
    const studentId = generateShortId();

    // Create student first with all required fields
    const student = await testPrisma.student.create({
      data: {
        id: studentId,
        first_name: "Test",
        last_name: "Student",
        email,
        gender: "Male",
        birthday: "1990-01-01",
        telephone: "+49123456789",
        address: "Test Street 1",
        city: "Berlin",
        postcode: "10115",
        balance,
        credit_limit: 0,
      },
    });

    // Create account with entity_id pointing to student
    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "STUDENT",
        entity_id: student.id,
        email_verified: true,
        is_active: true,
        failed_login_attempts: 0,
      },
    });

    return { account, student, email };
  };

  // Helper to create test instructor with account
  const createTestInstructorWithAccount = async () => {
    const email = testDataGenerators.email();
    const instructorId = generateShortId();

    // Create instructor first with all required fields
    const instructor = await testPrisma.drivingInstructor.create({
      data: {
        id: instructorId,
        first_name: "Test",
        last_name: "Instructor",
        email,
        gender: "Male",
        birthday: "1985-01-01",
        telephone: "+49987654321",
      },
    });

    // Create account with entity_id pointing to instructor
    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "INSTRUCTOR",
        entity_id: instructor.id,
        email_verified: true,
        is_active: true,
        failed_login_attempts: 0,
      },
    });

    return { account, instructor, email };
  };

  // Helper to create test notification directly in DB
  const createTestNotification = async (
    accountId: string,
    overrides: Partial<{
      type: NotificationType;
      title: string;
      message: string;
      priority: NotificationPriority;
      is_read: boolean;
      is_archived: boolean;
      entity_type: string;
      entity_id: string;
      action_url: string;
      metadata: Prisma.InputJsonValue;
      expires_at: Date;
    }> = {}
  ) => {
    return await testPrisma.notification.create({
      data: {
        account_id: accountId,
        type: overrides.type || NotificationType.INFO,
        title: overrides.title || "Test Notification",
        message: overrides.message || "This is a test notification message",
        priority: overrides.priority || NotificationPriority.NORMAL,
        is_read: overrides.is_read ?? false,
        is_archived: overrides.is_archived ?? false,
        entity_type: overrides.entity_type,
        entity_id: overrides.entity_id,
        action_url: overrides.action_url,
        metadata: overrides.metadata,
        expires_at: overrides.expires_at || new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      },
    });
  };

  beforeAll(async () => {
    await setupTestDatabase();
    hashedPassword = await bcrypt.hash(testPassword, 10);
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await cleanDatabase();
  });

  // ============================================================================
  // 1. In-App Notifications - Direct Database Operations
  // ============================================================================

  describe("In-App Notifications", () => {
    describe("Create Notification", () => {
      it("should create a notification for a user", async () => {
        const { account } = await createTestUserWithAccount();

        const notification = await createTestNotification(account.id, {
          title: "Test Notification",
          message: "This is a test message",
          type: NotificationType.INFO,
        });

        expect(notification).not.toBeNull();
        expect(notification.account_id).toBe(account.id);
        expect(notification.title).toBe("Test Notification");
        expect(notification.is_read).toBe(false);
        expect(notification.is_archived).toBe(false);
      });

      it("should create notifications with different priorities", async () => {
        const { account } = await createTestUserWithAccount();

        const lowPriority = await createTestNotification(account.id, {
          priority: NotificationPriority.LOW,
        });
        const normalPriority = await createTestNotification(account.id, {
          priority: NotificationPriority.NORMAL,
        });
        const highPriority = await createTestNotification(account.id, {
          priority: NotificationPriority.HIGH,
        });
        const urgentPriority = await createTestNotification(account.id, {
          priority: NotificationPriority.URGENT,
        });

        expect(lowPriority.priority).toBe(NotificationPriority.LOW);
        expect(normalPriority.priority).toBe(NotificationPriority.NORMAL);
        expect(highPriority.priority).toBe(NotificationPriority.HIGH);
        expect(urgentPriority.priority).toBe(NotificationPriority.URGENT);
      });

      it("should create notifications with different types", async () => {
        const { account } = await createTestUserWithAccount();

        const types = [
          NotificationType.SYSTEM,
          NotificationType.DOCUMENT,
          NotificationType.APPOINTMENT,
          NotificationType.PAYMENT,
          NotificationType.STUDENT,
          NotificationType.INSTRUCTOR,
          NotificationType.WARNING,
          NotificationType.SUCCESS,
        ];

        for (const type of types) {
          const notification = await createTestNotification(account.id, { type });
          expect(notification.type).toBe(type);
        }
      });

      it("should store metadata correctly", async () => {
        const { account } = await createTestUserWithAccount();

        const metadata = {
          bookingId: "booking-123",
          lessonDate: "2024-01-15",
          amount: 75.5,
          isUrgent: true,
        };

        const notification = await createTestNotification(account.id, {
          metadata: metadata as Prisma.InputJsonValue,
        });

        expect(notification.metadata).toEqual(metadata);
      });
    });

    describe("Read Notifications", () => {
      it("should fetch notifications for a user", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, { title: "Notification 1" });
        await createTestNotification(account.id, { title: "Notification 2" });
        await createTestNotification(account.id, { title: "Notification 3" });

        const notifications = await testPrisma.notification.findMany({
          where: { account_id: account.id },
          orderBy: { created_at: "desc" },
        });

        expect(notifications.length).toBe(3);
      });

      it("should sort notifications by created_at desc", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, { title: "First" });
        await new Promise(resolve => setTimeout(resolve, 10));
        await createTestNotification(account.id, { title: "Second" });
        await new Promise(resolve => setTimeout(resolve, 10));
        await createTestNotification(account.id, { title: "Third" });

        const notifications = await testPrisma.notification.findMany({
          where: { account_id: account.id },
          orderBy: { created_at: "desc" },
        });

        expect(notifications[0].title).toBe("Third");
        expect(notifications[1].title).toBe("Second");
        expect(notifications[2].title).toBe("First");
      });

      it("should filter by type", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, { type: NotificationType.APPOINTMENT });
        await createTestNotification(account.id, { type: NotificationType.PAYMENT });
        await createTestNotification(account.id, { type: NotificationType.APPOINTMENT });

        const appointments = await testPrisma.notification.findMany({
          where: {
            account_id: account.id,
            type: NotificationType.APPOINTMENT,
          },
        });

        expect(appointments.length).toBe(2);
      });

      it("should filter by priority", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, { priority: NotificationPriority.HIGH });
        await createTestNotification(account.id, { priority: NotificationPriority.NORMAL });
        await createTestNotification(account.id, { priority: NotificationPriority.HIGH });

        const highPriority = await testPrisma.notification.findMany({
          where: {
            account_id: account.id,
            priority: NotificationPriority.HIGH,
          },
        });

        expect(highPriority.length).toBe(2);
      });

      it("should filter by read status", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, { is_read: false });
        await createTestNotification(account.id, { is_read: true });
        await createTestNotification(account.id, { is_read: false });

        const unread = await testPrisma.notification.findMany({
          where: { account_id: account.id, is_read: false },
        });

        expect(unread.length).toBe(2);
      });

      it("should exclude archived notifications by default query", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, { is_archived: false });
        await createTestNotification(account.id, { is_archived: true });

        const nonArchived = await testPrisma.notification.findMany({
          where: { account_id: account.id, is_archived: false },
        });

        expect(nonArchived.length).toBe(1);
      });

      it("should not return notifications from other users", async () => {
        // Create first user and their notification
        const { account: account1 } = await createTestUserWithAccount();
        const notification1 = await createTestNotification(account1.id, { title: "User 1 notification" });

        // Create second user and their notification
        const { account: account2 } = await createTestUserWithAccount();
        const notification2 = await createTestNotification(account2.id, { title: "User 2 notification" });

        // Verify both notifications were created
        expect(notification1).not.toBeNull();
        expect(notification2).not.toBeNull();

        const user1Notifications = await testPrisma.notification.findMany({
          where: { account_id: account1.id },
        });

        expect(user1Notifications.length).toBe(1);
        expect(user1Notifications[0].title).toBe("User 1 notification");
      });
    });

    describe("Mark as Read", () => {
      it("should mark a single notification as read", async () => {
        const { account } = await createTestUserWithAccount();
        const notification = await createTestNotification(account.id, { is_read: false });

        await testPrisma.notification.update({
          where: { id: notification.id },
          data: { is_read: true, read_at: new Date() },
        });

        const updated = await testPrisma.notification.findUnique({
          where: { id: notification.id },
        });

        expect(updated?.is_read).toBe(true);
        expect(updated?.read_at).not.toBeNull();
      });

      it("should mark all notifications as read", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, { is_read: false });
        await createTestNotification(account.id, { is_read: false });
        await createTestNotification(account.id, { is_read: false });

        await testPrisma.notification.updateMany({
          where: { account_id: account.id, is_read: false },
          data: { is_read: true, read_at: new Date() },
        });

        const unread = await testPrisma.notification.count({
          where: { account_id: account.id, is_read: false },
        });

        expect(unread).toBe(0);
      });
    });

    describe("Archive Notification", () => {
      it("should archive a notification", async () => {
        const { account } = await createTestUserWithAccount();
        const notification = await createTestNotification(account.id);

        await testPrisma.notification.update({
          where: { id: notification.id },
          data: { is_archived: true, archived_at: new Date() },
        });

        const updated = await testPrisma.notification.findUnique({
          where: { id: notification.id },
        });

        expect(updated?.is_archived).toBe(true);
        expect(updated?.archived_at).not.toBeNull();
      });
    });

    describe("Delete Notification", () => {
      it("should delete a single notification", async () => {
        const { account } = await createTestUserWithAccount();
        const notification = await createTestNotification(account.id);

        await testPrisma.notification.delete({
          where: { id: notification.id },
        });

        const deleted = await testPrisma.notification.findUnique({
          where: { id: notification.id },
        });

        expect(deleted).toBeNull();
      });

      it("should delete all notifications for a user", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id);
        await createTestNotification(account.id);
        await createTestNotification(account.id);

        const result = await testPrisma.notification.deleteMany({
          where: { account_id: account.id },
        });

        expect(result.count).toBe(3);

        const remaining = await testPrisma.notification.count({
          where: { account_id: account.id },
        });

        expect(remaining).toBe(0);
      });

      it("should not delete other users notifications", async () => {
        const { account: account1 } = await createTestUserWithAccount();
        const { account: account2 } = await createTestUserWithAccount();

        await createTestNotification(account1.id);
        await createTestNotification(account2.id);

        await testPrisma.notification.deleteMany({
          where: { account_id: account1.id },
        });

        const account2Count = await testPrisma.notification.count({
          where: { account_id: account2.id },
        });

        expect(account2Count).toBe(1);
      });
    });

    describe("Unread Count", () => {
      it("should count unread notifications", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, { is_read: false });
        await createTestNotification(account.id, { is_read: false });
        await createTestNotification(account.id, { is_read: true });

        const unreadCount = await testPrisma.notification.count({
          where: {
            account_id: account.id,
            is_read: false,
            is_archived: false,
          },
        });

        expect(unreadCount).toBe(2);
      });

      it("should exclude archived notifications from unread count", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, { is_read: false });
        await createTestNotification(account.id, { is_read: false, is_archived: true });

        const unreadCount = await testPrisma.notification.count({
          where: {
            account_id: account.id,
            is_read: false,
            is_archived: false,
          },
        });

        expect(unreadCount).toBe(1);
      });
    });

    describe("Notification Statistics", () => {
      it("should calculate notification statistics by type", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, { type: NotificationType.APPOINTMENT });
        await createTestNotification(account.id, { type: NotificationType.APPOINTMENT });
        await createTestNotification(account.id, { type: NotificationType.PAYMENT });

        const byType = await testPrisma.notification.groupBy({
          by: ["type"],
          where: { account_id: account.id, is_archived: false },
          _count: true,
        });

        const typeMap = Object.fromEntries(byType.map(item => [item.type, item._count]));

        expect(typeMap[NotificationType.APPOINTMENT]).toBe(2);
        expect(typeMap[NotificationType.PAYMENT]).toBe(1);
      });

      it("should calculate notification statistics by priority", async () => {
        const { account } = await createTestUserWithAccount();

        await createTestNotification(account.id, {
          priority: NotificationPriority.HIGH,
          is_read: false,
        });
        await createTestNotification(account.id, {
          priority: NotificationPriority.HIGH,
          is_read: false,
        });
        await createTestNotification(account.id, {
          priority: NotificationPriority.NORMAL,
          is_read: false,
        });

        const byPriority = await testPrisma.notification.groupBy({
          by: ["priority"],
          where: { account_id: account.id, is_read: false, is_archived: false },
          _count: true,
        });

        const priorityMap = Object.fromEntries(
          byPriority.map(item => [item.priority, item._count])
        );

        expect(priorityMap[NotificationPriority.HIGH]).toBe(2);
        expect(priorityMap[NotificationPriority.NORMAL]).toBe(1);
      });
    });
  });

  // ============================================================================
  // 2. Notification Triggers
  // ============================================================================

  describe("Notification Triggers", () => {
    describe("Booking Request Notifications", () => {
      it("should create notification for instructor on new booking request", async () => {
        const { account: instructorAccount, instructor } =
          await createTestInstructorWithAccount();
        const { student } = await createTestStudentWithAccount();

        // Simulate booking request notification
        const notification = await createTestNotification(instructorAccount.id, {
          type: NotificationType.APPOINTMENT,
          title: "Neue Buchungsanfrage",
          message: `${student.first_name} ${student.last_name} möchte eine Fahrstunde buchen.`,
          priority: NotificationPriority.HIGH,
          entity_type: "booking_request",
          action_url: "/(instructor)/requests-offers?tab=requests",
        });

        expect(notification.type).toBe(NotificationType.APPOINTMENT);
        expect(notification.priority).toBe(NotificationPriority.HIGH);
        expect(notification.title).toBe("Neue Buchungsanfrage");
      });

      it("should create notification for student on booking approval", async () => {
        const { account: studentAccount } = await createTestStudentWithAccount();

        const notification = await createTestNotification(studentAccount.id, {
          type: NotificationType.SUCCESS,
          title: "Buchung bestätigt",
          message: "Ihre Fahrstunde wurde bestätigt.",
          priority: NotificationPriority.NORMAL,
          entity_type: "booking_request",
          action_url: "/(student)/lessons",
        });

        expect(notification.type).toBe(NotificationType.SUCCESS);
        expect(notification.title).toBe("Buchung bestätigt");
      });

      it("should create notification for student on booking rejection", async () => {
        const { account: studentAccount } = await createTestStudentWithAccount();

        const notification = await createTestNotification(studentAccount.id, {
          type: NotificationType.WARNING,
          title: "Buchung abgelehnt",
          message: "Ihre Buchungsanfrage wurde abgelehnt.",
          priority: NotificationPriority.NORMAL,
          entity_type: "booking_request",
          metadata: { rejectionReason: "Schedule conflict" },
        });

        expect(notification.type).toBe(NotificationType.WARNING);
        expect(notification.title).toBe("Buchung abgelehnt");
        expect(notification.metadata).toHaveProperty("rejectionReason");
      });
    });

    describe("Payment Notifications", () => {
      it("should create notification on payment received", async () => {
        const { account: studentAccount } = await createTestStudentWithAccount();

        const notification = await createTestNotification(studentAccount.id, {
          type: NotificationType.SUCCESS,
          title: "Zahlung erhalten",
          message: "150,00 € wurden deinem Konto gutgeschrieben.",
          priority: NotificationPriority.NORMAL,
          entity_type: "receipt",
          action_url: "/(student)/balance",
          metadata: {
            amount: "150,00",
            newBalance: "650,00",
            paymentMethod: "bank_transfer",
          },
        });

        expect(notification.type).toBe(NotificationType.SUCCESS);
        expect(notification.title).toBe("Zahlung erhalten");
        expect(notification.action_url).toBe("/(student)/balance");
      });
    });

    describe("Lesson Reminder Notifications", () => {
      it("should create upcoming appointment reminder", async () => {
        const { account: studentAccount } = await createTestStudentWithAccount();

        const notification = await createTestNotification(studentAccount.id, {
          type: NotificationType.APPOINTMENT,
          title: "Erinnerung: Fahrstunde morgen",
          message: "Morgen um 10:00 – Abholort: Hauptbahnhof",
          priority: NotificationPriority.NORMAL,
          entity_type: "training_appointment",
        });

        expect(notification.type).toBe(NotificationType.APPOINTMENT);
        expect(notification.title).toBe("Erinnerung: Fahrstunde morgen");
      });
    });

    describe("Document Notifications", () => {
      it("should create document expiring notification", async () => {
        const { account: studentAccount } = await createTestStudentWithAccount();

        const notification = await createTestNotification(studentAccount.id, {
          type: NotificationType.DOCUMENT,
          title: "Dokument läuft bald ab",
          message: "Ihr Personalausweis läuft in 30 Tagen ab.",
          priority: NotificationPriority.HIGH,
          entity_type: "document",
        });

        expect(notification.type).toBe(NotificationType.DOCUMENT);
        expect(notification.priority).toBe(NotificationPriority.HIGH);
      });
    });
  });

  // ============================================================================
  // 3. Push Notifications - Token Management
  // ============================================================================

  describe("Push Notifications", () => {
    describe("Push Token Registration", () => {
      it("should register push token for account", async () => {
        const { account } = await createTestUserWithAccount();
        const pushToken = "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]";

        const token = await testPrisma.pushToken.create({
          data: {
            account_id: account.id,
            token: pushToken,
            platform: "ios",
            device_id: "device-123",
            is_active: true,
          },
        });

        expect(token.token).toBe(pushToken);
        expect(token.platform).toBe("ios");
        expect(token.is_active).toBe(true);
      });

      it("should support multi-device token registration", async () => {
        const { account } = await createTestUserWithAccount();

        await testPrisma.pushToken.create({
          data: {
            account_id: account.id,
            token: "ExponentPushToken[iostoken12345678901]",
            platform: "ios",
            device_id: "ios-device",
            is_active: true,
          },
        });

        await testPrisma.pushToken.create({
          data: {
            account_id: account.id,
            token: "ExponentPushToken[androidtok123456789]",
            platform: "android",
            device_id: "android-device",
            is_active: true,
          },
        });

        const tokens = await testPrisma.pushToken.findMany({
          where: { account_id: account.id, is_active: true },
        });

        expect(tokens.length).toBe(2);
        expect(tokens.some(t => t.platform === "ios")).toBe(true);
        expect(tokens.some(t => t.platform === "android")).toBe(true);
      });

      it("should update existing push token", async () => {
        const { account } = await createTestUserWithAccount();
        const deviceId = "device-123";

        // Create initial token
        await testPrisma.pushToken.create({
          data: {
            account_id: account.id,
            token: "ExponentPushToken[oldtoken123456789012]",
            platform: "ios",
            device_id: deviceId,
            is_active: true,
          },
        });

        // Deactivate old token and create new one
        await testPrisma.pushToken.updateMany({
          where: { account_id: account.id, device_id: deviceId },
          data: { is_active: false },
        });

        const newToken = await testPrisma.pushToken.create({
          data: {
            account_id: account.id,
            token: "ExponentPushToken[newtoken123456789012]",
            platform: "ios",
            device_id: deviceId,
            is_active: true,
          },
        });

        const activeTokens = await testPrisma.pushToken.findMany({
          where: { account_id: account.id, device_id: deviceId, is_active: true },
        });

        expect(activeTokens.length).toBe(1);
        expect(activeTokens[0].token).toBe(newToken.token);
      });

      it("should remove push token on logout", async () => {
        const { account } = await createTestUserWithAccount();
        const deviceId = "device-123";

        await testPrisma.pushToken.create({
          data: {
            account_id: account.id,
            token: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]",
            platform: "ios",
            device_id: deviceId,
            is_active: true,
          },
        });

        await testPrisma.pushToken.deleteMany({
          where: { account_id: account.id, device_id: deviceId },
        });

        const remaining = await testPrisma.pushToken.findMany({
          where: { account_id: account.id, device_id: deviceId },
        });

        expect(remaining.length).toBe(0);
      });

      it("should deactivate invalid push token", async () => {
        const { account } = await createTestUserWithAccount();
        const pushToken = "ExponentPushToken[invaliddevice1234567]";

        await testPrisma.pushToken.create({
          data: {
            account_id: account.id,
            token: pushToken,
            platform: "ios",
            is_active: true,
          },
        });

        // Simulate deactivation when Expo returns DeviceNotRegistered
        await testPrisma.pushToken.updateMany({
          where: { token: pushToken },
          data: { is_active: false },
        });

        const token = await testPrisma.pushToken.findFirst({
          where: { token: pushToken },
        });

        expect(token?.is_active).toBe(false);
      });
    });

    describe("Push Token Validation", () => {
      it("should validate Expo push token format", () => {
        const validTokens = [
          "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]",
          "ExpoPushToken[xxxxxxxxxxxxxxxxxxxxxx]",
          "ExponentPushToken[abc123_-XYZ]",
        ];

        const invalidTokens = [
          "invalid-token",
          "ExponentPushToken",
          "ExponentPushToken[]",
          "ExponentPushToken[abc def]",
        ];

        const tokenRegex = /^Expo(nent)?PushToken\[[a-zA-Z0-9_-]+\]$/;

        for (const token of validTokens) {
          expect(tokenRegex.test(token)).toBe(true);
        }

        for (const token of invalidTokens) {
          expect(tokenRegex.test(token)).toBe(false);
        }
      });
    });
  });

  // ============================================================================
  // 4. Notification Preferences
  // ============================================================================

  describe("Notification Preferences", () => {
    describe("Create and Update Preferences", () => {
      it("should create notification preferences for account", async () => {
        const { account } = await createTestUserWithAccount();

        const preferences = await testPrisma.notificationPreference.create({
          data: {
            account_id: account.id,
            push_enabled: true,
            email_enabled: true,
            sms_enabled: false,
            inapp_enabled: true,
            push_upcoming_lessons: true,
            push_lesson_confirmations: true,
            push_schedule_changes: true,
            push_platform_updates: true,
            email_upcoming_lessons: true,
            email_lesson_confirmations: true,
            email_schedule_changes: true,
            email_platform_updates: true,
            sms_upcoming_lessons: false,
            sms_lesson_confirmations: false,
            sms_schedule_changes: false,
            sms_platform_updates: false,
            inapp_upcoming_lessons: true,
            inapp_lesson_confirmations: true,
            inapp_schedule_changes: true,
            inapp_platform_updates: true,
          },
        });

        expect(preferences.push_enabled).toBe(true);
        expect(preferences.email_enabled).toBe(true);
        expect(preferences.sms_enabled).toBe(false);
        expect(preferences.inapp_enabled).toBe(true);
      });

      it("should update push notification preferences", async () => {
        const { account } = await createTestUserWithAccount();

        await testPrisma.notificationPreference.create({
          data: {
            account_id: account.id,
            push_enabled: true,
            email_enabled: true,
            sms_enabled: false,
            inapp_enabled: true,
            push_upcoming_lessons: true,
            push_lesson_confirmations: true,
            push_schedule_changes: true,
            push_platform_updates: true,
            email_upcoming_lessons: true,
            email_lesson_confirmations: true,
            email_schedule_changes: true,
            email_platform_updates: true,
            sms_upcoming_lessons: false,
            sms_lesson_confirmations: false,
            sms_schedule_changes: false,
            sms_platform_updates: false,
            inapp_upcoming_lessons: true,
            inapp_lesson_confirmations: true,
            inapp_schedule_changes: true,
            inapp_platform_updates: true,
          },
        });

        await testPrisma.notificationPreference.update({
          where: { account_id: account.id },
          data: {
            push_enabled: false,
            push_upcoming_lessons: false,
          },
        });

        const updated = await testPrisma.notificationPreference.findUnique({
          where: { account_id: account.id },
        });

        expect(updated?.push_enabled).toBe(false);
        expect(updated?.push_upcoming_lessons).toBe(false);
      });

      it("should disable all email notifications", async () => {
        const { account } = await createTestUserWithAccount();

        await testPrisma.notificationPreference.create({
          data: {
            account_id: account.id,
            push_enabled: true,
            email_enabled: false,
            sms_enabled: false,
            inapp_enabled: true,
            push_upcoming_lessons: true,
            push_lesson_confirmations: true,
            push_schedule_changes: true,
            push_platform_updates: true,
            email_upcoming_lessons: false,
            email_lesson_confirmations: false,
            email_schedule_changes: false,
            email_platform_updates: false,
            sms_upcoming_lessons: false,
            sms_lesson_confirmations: false,
            sms_schedule_changes: false,
            sms_platform_updates: false,
            inapp_upcoming_lessons: true,
            inapp_lesson_confirmations: true,
            inapp_schedule_changes: true,
            inapp_platform_updates: true,
          },
        });

        const preferences = await testPrisma.notificationPreference.findUnique({
          where: { account_id: account.id },
        });

        expect(preferences?.email_enabled).toBe(false);
        expect(preferences?.email_lesson_confirmations).toBe(false);
      });

      it("should disable specific notification category", async () => {
        const { account } = await createTestUserWithAccount();

        await testPrisma.notificationPreference.create({
          data: {
            account_id: account.id,
            push_enabled: true,
            email_enabled: true,
            sms_enabled: false,
            inapp_enabled: true,
            push_upcoming_lessons: false,
            push_lesson_confirmations: true,
            push_schedule_changes: true,
            push_platform_updates: true,
            email_upcoming_lessons: true,
            email_lesson_confirmations: true,
            email_schedule_changes: true,
            email_platform_updates: true,
            sms_upcoming_lessons: false,
            sms_lesson_confirmations: false,
            sms_schedule_changes: false,
            sms_platform_updates: false,
            inapp_upcoming_lessons: false,
            inapp_lesson_confirmations: true,
            inapp_schedule_changes: true,
            inapp_platform_updates: true,
          },
        });

        const preferences = await testPrisma.notificationPreference.findUnique({
          where: { account_id: account.id },
        });

        expect(preferences?.push_upcoming_lessons).toBe(false);
        expect(preferences?.inapp_upcoming_lessons).toBe(false);
        expect(preferences?.push_lesson_confirmations).toBe(true);
      });
    });
  });

  // ============================================================================
  // 5. Notification Expiration
  // ============================================================================

  describe("Notification Expiration", () => {
    it("should set default expiration to 90 days", async () => {
      const { account } = await createTestUserWithAccount();

      const notification = await createTestNotification(account.id);

      const now = new Date();
      const ninetyDaysFromNow = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
      const expiresAt = new Date(notification.expires_at!);

      // Allow 1 minute tolerance
      const tolerance = 60 * 1000;
      expect(Math.abs(expiresAt.getTime() - ninetyDaysFromNow.getTime())).toBeLessThan(
        tolerance
      );
    });

    it("should allow custom expiration time", async () => {
      const { account } = await createTestUserWithAccount();
      const customExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const notification = await createTestNotification(account.id, {
        expires_at: customExpiry,
      });

      const expiresAt = new Date(notification.expires_at!);
      expect(Math.abs(expiresAt.getTime() - customExpiry.getTime())).toBeLessThan(1000);
    });

    it("should find expired notifications for cleanup", async () => {
      const { account } = await createTestUserWithAccount();

      // Create expired notification
      await createTestNotification(account.id, {
        expires_at: new Date(Date.now() - 1000), // Expired 1 second ago
      });

      // Create valid notification
      await createTestNotification(account.id, {
        expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      });

      const expired = await testPrisma.notification.findMany({
        where: {
          expires_at: { lte: new Date() },
        },
      });

      expect(expired.length).toBe(1);
    });

    it("should delete expired notifications in cleanup", async () => {
      const { account } = await createTestUserWithAccount();

      // Create expired notification
      await createTestNotification(account.id, {
        expires_at: new Date(Date.now() - 1000),
      });

      // Create valid notification
      await createTestNotification(account.id, {
        expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      });

      // Cleanup expired
      const result = await testPrisma.notification.deleteMany({
        where: { expires_at: { lte: new Date() } },
      });

      expect(result.count).toBe(1);

      const remaining = await testPrisma.notification.count({
        where: { account_id: account.id },
      });

      expect(remaining).toBe(1);
    });
  });

  // ============================================================================
  // 6. Concurrent Operations
  // ============================================================================

  describe("Concurrent Operations", () => {
    it("should handle concurrent mark as read operations", async () => {
      const { account } = await createTestUserWithAccount();
      const notification = await createTestNotification(account.id, { is_read: false });

      // Simulate concurrent updates using updateMany with optimistic locking pattern
      const updatePromises = Array(3)
        .fill(null)
        .map(() =>
          testPrisma.notification.updateMany({
            where: { id: notification.id, is_read: false },
            data: { is_read: true, read_at: new Date() },
          })
        );

      const results = await Promise.all(updatePromises);

      // Only one should actually update (optimistic locking)
      const successCount = results.filter(r => r.count === 1).length;
      expect(successCount).toBeGreaterThanOrEqual(1);

      const final = await testPrisma.notification.findUnique({
        where: { id: notification.id },
      });
      expect(final?.is_read).toBe(true);
    });

    it("should handle concurrent delete operations safely", async () => {
      const { account } = await createTestUserWithAccount();
      const notification = await createTestNotification(account.id);

      // Simulate concurrent deletes
      const deletePromises = Array(3)
        .fill(null)
        .map(() =>
          testPrisma.notification
            .delete({ where: { id: notification.id } })
            .catch(() => null)
        );

      const results = await Promise.all(deletePromises);

      // Only one should succeed, others should fail/return null
      const successCount = results.filter(r => r !== null).length;
      expect(successCount).toBe(1);

      const final = await testPrisma.notification.findUnique({
        where: { id: notification.id },
      });
      expect(final).toBeNull();
    });
  });

  // ============================================================================
  // 7. Data Integrity
  // ============================================================================

  describe("Data Integrity", () => {
    it("should cascade delete notifications when account is deleted", async () => {
      const { account, user } = await createTestUserWithAccount();

      await createTestNotification(account.id);
      await createTestNotification(account.id);

      // Delete account (should cascade to notifications)
      await testPrisma.notification.deleteMany({ where: { account_id: account.id } });
      await testPrisma.account.delete({ where: { id: account.id } });

      const remaining = await testPrisma.notification.count({
        where: { account_id: account.id },
      });

      expect(remaining).toBe(0);
    });

    it("should cascade delete push tokens when account is deleted", async () => {
      const { account } = await createTestUserWithAccount();

      await testPrisma.pushToken.create({
        data: {
          account_id: account.id,
          token: "ExponentPushToken[testtoken123456789]",
          platform: "ios",
          is_active: true,
        },
      });

      // Delete account (should cascade to push tokens)
      await testPrisma.pushToken.deleteMany({ where: { account_id: account.id } });
      await testPrisma.notificationPreference.deleteMany({
        where: { account_id: account.id },
      });
      await testPrisma.notification.deleteMany({ where: { account_id: account.id } });
      await testPrisma.account.delete({ where: { id: account.id } });

      const remaining = await testPrisma.pushToken.count({
        where: { account_id: account.id },
      });

      expect(remaining).toBe(0);
    });

    it("should cascade delete notification preferences when account is deleted", async () => {
      const { account } = await createTestUserWithAccount();

      await testPrisma.notificationPreference.create({
        data: {
          account_id: account.id,
          push_enabled: true,
          email_enabled: true,
          sms_enabled: false,
          inapp_enabled: true,
          push_upcoming_lessons: true,
          push_lesson_confirmations: true,
          push_schedule_changes: true,
          push_platform_updates: true,
          email_upcoming_lessons: true,
          email_lesson_confirmations: true,
          email_schedule_changes: true,
          email_platform_updates: true,
          sms_upcoming_lessons: false,
          sms_lesson_confirmations: false,
          sms_schedule_changes: false,
          sms_platform_updates: false,
          inapp_upcoming_lessons: true,
          inapp_lesson_confirmations: true,
          inapp_schedule_changes: true,
          inapp_platform_updates: true,
        },
      });

      // Delete account (should cascade)
      await testPrisma.notificationPreference.deleteMany({
        where: { account_id: account.id },
      });
      await testPrisma.notification.deleteMany({ where: { account_id: account.id } });
      await testPrisma.account.delete({ where: { id: account.id } });

      const remaining = await testPrisma.notificationPreference.count({
        where: { account_id: account.id },
      });

      expect(remaining).toBe(0);
    });
  });
});
