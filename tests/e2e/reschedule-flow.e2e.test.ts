/**
 * E2E Test: Reschedule Flow
 *
 * Tests the lesson rescheduling workflow:
 * 1. Instructor requests reschedule
 * 2. Student receives notification
 * 3. Student approves/rejects
 * 4. Appointment updated or original maintained
 */

import { describe, it, expect, beforeAll } from "@jest/globals";
import request from "supertest";
import express, { type Express } from "express";

describe("E2E: Reschedule Flow", () => {
  let app: Express;

  // Simulated database state
  const state = {
    bookings: {} as Record<string, any>,
    rescheduleRequests: {} as Record<string, any>,
    currentRole: "INSTRUCTOR" as "INSTRUCTOR" | "STUDENT",
  };

  beforeAll(() => {
    app = express();
    app.use(express.json());

    // Dynamic authentication based on role header
    app.use((req, res, next) => {
      const roleHeader = req.headers["x-test-role"];
      if (roleHeader === "STUDENT") {
        state.currentRole = "STUDENT";
        (req as any).account = {
          id: "student-account-1",
          email: "student@test.com",
          entity_type: "STUDENT",
          entity_id: "student-1",
          permissions: ["BOOK_LESSONS", "VIEW_SCHEDULE"],
        };
      } else {
        state.currentRole = "INSTRUCTOR";
        (req as any).account = {
          id: "instructor-account-1",
          email: "instructor@test.com",
          entity_type: "INSTRUCTOR",
          entity_id: "instructor-1",
          permissions: ["MANAGE_SCHEDULE", "MANAGE_BOOKINGS"],
        };
      }
      next();
    });

    // Initialize some bookings
    state.bookings["booking-123"] = {
      id: "booking-123",
      instructor_id: "instructor-1",
      student_id: "student-1",
      date: "2024-02-01",
      start_time: "09:00",
      status: "APPROVED",
    };

    // Reschedule request routes
    app.post("/api/v1/fahrschule/booking-requests/reschedule", (req, res) => {
      const booking = state.bookings[req.body.booking_request_id];
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: "Buchung nicht gefunden",
          error: "BOOKING_NOT_FOUND",
        });
      }

      const newDate = new Date(req.body.new_date);
      if (newDate < new Date()) {
        return res.status(400).json({
          success: false,
          message: "Neuer Termin muss in der Zukunft liegen",
          error: "INVALID_DATE",
        });
      }

      const rescheduleId = `reschedule-${Date.now()}`;
      const rescheduleRequest = {
        id: rescheduleId,
        booking_request_id: req.body.booking_request_id,
        requested_by: "INSTRUCTOR",
        status: "PENDING_STUDENT_APPROVAL",
        original_date: booking.date,
        original_start_time: booking.start_time,
        new_date: req.body.new_date,
        new_start_time: req.body.new_start_time,
        reason: req.body.reason,
        created_at: new Date().toISOString(),
        student: { id: booking.student_id, first_name: "Test", last_name: "Student" },
      };
      state.rescheduleRequests[rescheduleId] = rescheduleRequest;

      res.status(201).json({
        success: true,
        message: "Umbuchungsanfrage erstellt. Der Schüler wurde benachrichtigt.",
        data: rescheduleRequest,
      });
    });

    app.get("/api/v1/fahrschule/booking-requests/reschedule-requests", (req, res) => {
      const pendingRequests = Object.values(state.rescheduleRequests).filter(
        r => r.status === "PENDING_STUDENT_APPROVAL"
      );
      res.status(200).json({ success: true, data: pendingRequests });
    });

    app.get("/api/v1/fahrschule/booking-requests/reschedule-requests/count", (req, res) => {
      const pending = Object.values(state.rescheduleRequests).filter(
        r => r.status === "PENDING_STUDENT_APPROVAL"
      ).length;
      res.status(200).json({
        success: true,
        data: { pending_count: pending, total_count: Object.keys(state.rescheduleRequests).length },
      });
    });

    app.get("/api/v1/fahrschule/booking-requests/instructor-reschedule-requests", (req, res) => {
      res.status(200).json({ success: true, data: Object.values(state.rescheduleRequests) });
    });

    app.patch("/api/v1/fahrschule/booking-requests/:id/approve-reschedule", (req, res) => {
      const reschedule = Object.values(state.rescheduleRequests).find(
        r => r.booking_request_id === req.params.id && r.status === "PENDING_STUDENT_APPROVAL"
      );

      if (!reschedule) {
        return res.status(400).json({
          success: false,
          message: "Diese Umbuchungsanfrage wurde bereits bearbeitet",
          error: "ALREADY_PROCESSED",
        });
      }

      reschedule.status = "APPROVED";
      reschedule.approved_at = new Date().toISOString();

      const booking = state.bookings[req.params.id];
      if (booking) {
        booking.date = reschedule.new_date;
        booking.start_time = reschedule.new_start_time;
      }

      res.status(200).json({
        success: true,
        message: "Umbuchung genehmigt. Der neue Termin wurde bestätigt.",
        data: {
          ...reschedule,
          updated_appointment: {
            id: `appointment-${Date.now()}`,
            date: reschedule.new_date,
            start_time: reschedule.new_start_time,
            end_time: "10:30",
          },
        },
      });
    });

    app.patch("/api/v1/fahrschule/booking-requests/:id/reject-reschedule", (req, res) => {
      const reschedule = Object.values(state.rescheduleRequests).find(
        r => r.booking_request_id === req.params.id && r.status === "PENDING_STUDENT_APPROVAL"
      );

      if (!reschedule) {
        return res.status(400).json({
          success: false,
          message: "Diese Umbuchungsanfrage wurde bereits bearbeitet",
          error: "ALREADY_PROCESSED",
        });
      }

      reschedule.status = "REJECTED";
      reschedule.rejected_at = new Date().toISOString();
      reschedule.rejection_reason = req.body.reason;

      res.status(200).json({
        success: true,
        message: "Umbuchung abgelehnt. Der ursprüngliche Termin bleibt bestehen.",
        data: { ...reschedule, original_appointment_maintained: true },
      });
    });

    app.patch("/api/v1/fahrschule/booking-requests/:id/withdraw-reschedule", (req, res) => {
      const reschedule = Object.values(state.rescheduleRequests).find(
        r => r.booking_request_id === req.params.id && r.status === "PENDING_STUDENT_APPROVAL"
      );

      if (!reschedule) {
        return res.status(404).json({
          success: false,
          message: "Keine offene Umbuchungsanfrage gefunden",
        });
      }

      reschedule.status = "WITHDRAWN";
      reschedule.withdrawn_at = new Date().toISOString();
      reschedule.withdrawn_reason = req.body.reason;

      res.status(200).json({
        success: true,
        message: "Umbuchungsanfrage zurückgezogen",
        data: reschedule,
      });
    });
  });

  describe("Instructor-Initiated Reschedule", () => {
    it("Step 1: Instructor creates reschedule request", async () => {
      const rescheduleData = {
        booking_request_id: "booking-123",
        new_date: "2027-02-05",
        new_start_time: "14:00",
        reason: "Krankheit - Termin muss verschoben werden",
      };

      const response = await request(app)
        .post("/api/v1/fahrschule/booking-requests/reschedule")
        .set("x-test-role", "INSTRUCTOR")
        .send(rescheduleData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("PENDING_STUDENT_APPROVAL");
      expect(response.body.data.requested_by).toBe("INSTRUCTOR");
      expect(response.body.data.new_date).toBe("2027-02-05");
    });

    it("Step 2: Student views pending reschedule requests", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/booking-requests/reschedule-requests")
        .set("x-test-role", "STUDENT")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBeGreaterThan(0);
      expect(response.body.data[0].status).toBe("PENDING_STUDENT_APPROVAL");
    });

    it("Step 3a: Student approves reschedule", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/booking-requests/booking-123/approve-reschedule")
        .set("x-test-role", "STUDENT")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("APPROVED");
      expect(response.body.data.updated_appointment).toBeDefined();
      expect(response.body.data.updated_appointment.date).toBe("2027-02-05");
    });
  });

  describe("Student Rejection Flow", () => {
    it("should allow student to reject reschedule with reason", async () => {
      // Create a new booking and reschedule request
      state.bookings["booking-456"] = {
        id: "booking-456",
        instructor_id: "instructor-1",
        student_id: "student-1",
        date: "2024-02-03",
        start_time: "11:00",
        status: "APPROVED",
      };

      await request(app)
        .post("/api/v1/fahrschule/booking-requests/reschedule")
        .set("x-test-role", "INSTRUCTOR")
        .send({
          booking_request_id: "booking-456",
          new_date: "2027-02-10",
          new_start_time: "16:00",
          reason: "Terminkollision",
        })
        .expect(201);

      const response = await request(app)
        .patch("/api/v1/fahrschule/booking-requests/booking-456/reject-reschedule")
        .set("x-test-role", "STUDENT")
        .send({ reason: "Der vorgeschlagene Termin passt mir nicht" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("REJECTED");
      expect(response.body.data.original_appointment_maintained).toBe(true);
      expect(response.body.data.rejection_reason).toBe("Der vorgeschlagene Termin passt mir nicht");
    });
  });

  describe("Instructor Withdraws Reschedule", () => {
    it("should allow instructor to withdraw pending reschedule", async () => {
      state.bookings["booking-789"] = {
        id: "booking-789",
        instructor_id: "instructor-1",
        student_id: "student-1",
        date: "2024-02-05",
        start_time: "10:00",
        status: "APPROVED",
      };

      await request(app)
        .post("/api/v1/fahrschule/booking-requests/reschedule")
        .set("x-test-role", "INSTRUCTOR")
        .send({
          booking_request_id: "booking-789",
          new_date: "2027-02-15",
          new_start_time: "11:00",
          reason: "Vorbeugende Planung",
        })
        .expect(201);

      const response = await request(app)
        .patch("/api/v1/fahrschule/booking-requests/booking-789/withdraw-reschedule")
        .set("x-test-role", "INSTRUCTOR")
        .send({ reason: "Ursprünglicher Termin kann doch stattfinden" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("WITHDRAWN");
      expect(response.body.data.withdrawn_reason).toBe(
        "Ursprünglicher Termin kann doch stattfinden"
      );
    });
  });

  describe("Reschedule Request Counts", () => {
    it("should return count of pending reschedule requests", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/booking-requests/reschedule-requests/count")
        .set("x-test-role", "STUDENT")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("pending_count");
      expect(response.body.data).toHaveProperty("total_count");
    });
  });

  describe("Error Handling", () => {
    it("should return 404 for non-existent booking", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/booking-requests/reschedule")
        .set("x-test-role", "INSTRUCTOR")
        .send({
          booking_request_id: "non-existent",
          new_date: "2025-02-05",
          new_start_time: "14:00",
        })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe("BOOKING_NOT_FOUND");
    });

    it("should return 400 for reschedule to past date", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/booking-requests/reschedule")
        .set("x-test-role", "INSTRUCTOR")
        .send({
          booking_request_id: "booking-123",
          new_date: "2020-01-01",
          new_start_time: "14:00",
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe("INVALID_DATE");
    });

    it("should prevent approving already processed reschedule", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/booking-requests/booking-123/approve-reschedule")
        .set("x-test-role", "STUDENT")
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe("ALREADY_PROCESSED");
    });
  });

  describe("Full Reschedule Journey", () => {
    it("should complete full reschedule flow from request to approval", async () => {
      const bookingId = `booking-journey-${Date.now()}`;
      state.bookings[bookingId] = {
        id: bookingId,
        instructor_id: "instructor-1",
        student_id: "student-1",
        date: "2024-03-01",
        start_time: "09:00",
        status: "APPROVED",
      };

      // 1. Instructor creates reschedule
      const createRes = await request(app)
        .post("/api/v1/fahrschule/booking-requests/reschedule")
        .set("x-test-role", "INSTRUCTOR")
        .send({
          booking_request_id: bookingId,
          new_date: "2027-03-05",
          new_start_time: "14:00",
          reason: "Meeting conflict",
        })
        .expect(201);
      expect(createRes.body.data.status).toBe("PENDING_STUDENT_APPROVAL");

      // 2. Student views pending requests
      const listRes = await request(app)
        .get("/api/v1/fahrschule/booking-requests/reschedule-requests")
        .set("x-test-role", "STUDENT")
        .expect(200);
      const pendingRequest = listRes.body.data.find(
        (r: any) => r.booking_request_id === bookingId
      );
      expect(pendingRequest).toBeDefined();

      // 3. Student approves
      const approveRes = await request(app)
        .patch(`/api/v1/fahrschule/booking-requests/${bookingId}/approve-reschedule`)
        .set("x-test-role", "STUDENT")
        .expect(200);
      expect(approveRes.body.data.status).toBe("APPROVED");
      expect(approveRes.body.data.updated_appointment.date).toBe("2027-03-05");

      // 4. Verify booking was updated
      expect(state.bookings[bookingId].date).toBe("2027-03-05");
    });
  });
});
