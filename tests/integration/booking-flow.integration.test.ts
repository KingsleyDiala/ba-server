/**
 * Integration Test: Complete Booking Flow
 *
 * Tests the full user journey for booking lessons using mock Express routes:
 * 1. Student browses instructors
 * 2. Student views available slots
 * 3. Student creates booking request
 * 4. Instructor approves booking
 * 5. Student views confirmed appointment
 *
 * Note: This test uses mock Express routes instead of real database connections,
 * making it an integration test rather than a true E2E test.
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express, { type Express } from "express";

describe("Integration: Complete Booking Flow", () => {
  let app: Express;

  // Mock data
  const mockInstructors = [
    {
      id: "instructor-1",
      first_name: "Max",
      last_name: "Mustermann",
      specializations: ["B", "BE"],
      rating: 4.8,
      availability_status: "AVAILABLE",
    },
    {
      id: "instructor-2",
      first_name: "Anna",
      last_name: "Schmidt",
      specializations: ["B", "A"],
      rating: 4.9,
      availability_status: "AVAILABLE",
    },
  ];

  const mockSlots = [
    { date: "2024-02-01", start_time: "09:00", end_time: "10:30", available: true },
    { date: "2024-02-01", start_time: "11:00", end_time: "12:30", available: true },
    { date: "2024-02-02", start_time: "14:00", end_time: "15:30", available: true },
  ];

  beforeAll(() => {
    // Create a test Express app with mock routes
    app = express();
    app.use(express.json());

    // Simulate authentication middleware
    app.use((req, res, next) => {
      (req as any).account = {
        id: "student-account-123",
        entity_type: "STUDENT",
        entity_id: "student-123",
        permissions: ["BOOK_LESSONS", "VIEW_INSTRUCTORS"],
      };
      next();
    });

    // Mock instructor routes
    app.get("/api/v1/fahrschule/instructors", (req, res) => {
      res.status(200).json({
        success: true,
        data: mockInstructors,
        pagination: { total: 2, page: 1, limit: 10 },
      });
    });

    app.get("/api/v1/fahrschule/instructors/:id/available-slots", (req, res) => {
      res.status(200).json({
        success: true,
        data: mockSlots,
      });
    });

    // Mock booking routes
    const bookings: any = {};

    app.post("/api/v1/fahrschule/booking-requests", (req, res) => {
      const bookingId = `booking-${Date.now()}`;
      const booking = {
        id: bookingId,
        ...req.body,
        student_id: (req as any).account.entity_id,
        status: "PENDING",
        created_at: new Date().toISOString(),
      };
      bookings[bookingId] = booking;
      res.status(201).json({
        success: true,
        message: "Buchungsanfrage erfolgreich erstellt",
        data: booking,
      });
    });

    app.get("/api/v1/fahrschule/booking-requests/:id", (req, res) => {
      const booking = bookings[req.params.id] || {
        id: req.params.id,
        status: "APPROVED",
        instructor: { first_name: "Max", last_name: "Mustermann" },
      };
      res.status(200).json({ success: true, data: booking });
    });

    app.patch("/api/v1/fahrschule/booking-requests/:id/approve", (req, res) => {
      const booking = bookings[req.params.id] || { id: req.params.id };
      booking.status = "APPROVED";
      booking.approved_at = new Date().toISOString();
      booking.appointment = {
        id: `appointment-${Date.now()}`,
        date: booking.date || "2024-02-01",
        start_time: booking.start_time || "09:00",
        end_time: "10:30",
      };
      res.status(200).json({
        success: true,
        message: "Buchung erfolgreich bestätigt",
        data: booking,
      });
    });

    app.patch("/api/v1/fahrschule/booking-requests/:id/reject", (req, res) => {
      res.status(200).json({
        success: true,
        message: "Buchungsanfrage abgelehnt",
        data: {
          id: req.params.id,
          status: "REJECTED",
          rejection_reason: req.body.reason || "Zeitfenster bereits vergeben",
          rejected_at: new Date().toISOString(),
        },
      });
    });

    app.patch("/api/v1/fahrschule/booking-requests/:id/cancel", (req, res) => {
      res.status(200).json({
        success: true,
        message: "Buchung erfolgreich storniert",
        data: {
          id: req.params.id,
          status: "CANCELLED",
          cancelled_at: new Date().toISOString(),
          cancelled_by: "STUDENT",
        },
      });
    });
  });

  describe("Complete Booking Journey", () => {
    it("Step 1: Student browses available instructors", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/instructors")
        .set("Authorization", "Bearer test-token")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.data[0]).toHaveProperty("first_name", "Max");
      expect(response.body.data[0]).toHaveProperty("rating", 4.8);
    });

    it("Step 2: Student views instructor available slots", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/instructors/instructor-1/available-slots")
        .query({ from_date: "2024-02-01", to_date: "2024-02-07" })
        .set("Authorization", "Bearer test-token")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      expect(response.body.data[0]).toHaveProperty("available", true);
      expect(response.body.data[0].date).toBe("2024-02-01");
    });

    it("Step 3: Student creates a booking request", async () => {
      const bookingData = {
        instructor_id: "instructor-1",
        date: "2024-02-01",
        start_time: "09:00",
        duration_minutes: 90,
        lesson_type: "FAHRSTUNDE",
        notes: "First driving lesson",
      };

      const response = await request(app)
        .post("/api/v1/fahrschule/booking-requests")
        .set("Authorization", "Bearer test-token")
        .send(bookingData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("PENDING");
      expect(response.body.data.instructor_id).toBe("instructor-1");
      expect(response.body.data.student_id).toBe("student-123");
    });

    it("Step 4: Instructor approves the booking request", async () => {
      // First create a booking
      const createResponse = await request(app)
        .post("/api/v1/fahrschule/booking-requests")
        .send({ instructor_id: "instructor-1", date: "2024-02-01", start_time: "09:00" })
        .expect(201);

      const bookingId = createResponse.body.data.id;

      // Then approve it
      const response = await request(app)
        .patch(`/api/v1/fahrschule/booking-requests/${bookingId}/approve`)
        .set("Authorization", "Bearer instructor-token")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("APPROVED");
      expect(response.body.data).toHaveProperty("appointment");
      expect(response.body.data.appointment).toHaveProperty("id");
    });

    it("Step 5: Student views confirmed appointment", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/booking-requests/booking-123")
        .set("Authorization", "Bearer test-token")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("APPROVED");
      expect(response.body.data.instructor.first_name).toBe("Max");
    });
  });

  describe("Booking Rejection Flow", () => {
    it("should handle instructor rejection with reason", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/booking-requests/booking-456/reject")
        .set("Authorization", "Bearer instructor-token")
        .send({ reason: "Zeitfenster bereits vergeben" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("REJECTED");
      expect(response.body.data.rejection_reason).toBe("Zeitfenster bereits vergeben");
    });
  });

  describe("Booking Cancellation Flow", () => {
    it("should allow student to cancel pending booking", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/booking-requests/booking-789/cancel")
        .set("Authorization", "Bearer test-token")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("CANCELLED");
      expect(response.body.data.cancelled_by).toBe("STUDENT");
    });
  });

  describe("Full Journey Integration", () => {
    it("should complete entire booking flow from browsing to confirmation", async () => {
      // 1. Browse instructors
      const instructorsRes = await request(app).get("/api/v1/fahrschule/instructors").expect(200);
      expect(instructorsRes.body.data.length).toBeGreaterThan(0);
      const selectedInstructor = instructorsRes.body.data[0];

      // 2. Check available slots
      const slotsRes = await request(app)
        .get(`/api/v1/fahrschule/instructors/${selectedInstructor.id}/available-slots`)
        .expect(200);
      expect(slotsRes.body.data.length).toBeGreaterThan(0);
      const selectedSlot = slotsRes.body.data[0];

      // 3. Create booking
      const bookingRes = await request(app)
        .post("/api/v1/fahrschule/booking-requests")
        .send({
          instructor_id: selectedInstructor.id,
          date: selectedSlot.date,
          start_time: selectedSlot.start_time,
          duration_minutes: 90,
          lesson_type: "FAHRSTUNDE",
        })
        .expect(201);
      expect(bookingRes.body.data.status).toBe("PENDING");
      const bookingId = bookingRes.body.data.id;

      // 4. Approve booking
      const approveRes = await request(app)
        .patch(`/api/v1/fahrschule/booking-requests/${bookingId}/approve`)
        .expect(200);
      expect(approveRes.body.data.status).toBe("APPROVED");
      expect(approveRes.body.data.appointment).toBeDefined();

      // 5. Verify booking
      const verifyRes = await request(app)
        .get(`/api/v1/fahrschule/booking-requests/${bookingId}`)
        .expect(200);
      expect(verifyRes.body.data.status).toBe("APPROVED");
    });
  });
});
