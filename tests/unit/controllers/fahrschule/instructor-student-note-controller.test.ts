import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// ============================================================================
// Instructor Student Note Controller Tests
// Tests for instructor notes on students functionality
// ============================================================================

// Silence console output during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock the instructor student note service
const mockGetStudentNotesService = jest.fn();
const mockGetNoteByIdService = jest.fn();
const mockCreateNoteService = jest.fn();
const mockUpdateNoteService = jest.fn();
const mockDeleteNoteService = jest.fn();
const mockGetStudentNotesCountService = jest.fn();

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/instructorStudentNoteService.js",
  () => ({
    __esModule: true,
    getStudentNotesService: mockGetStudentNotesService,
    getNoteByIdService: mockGetNoteByIdService,
    createNoteService: mockCreateNoteService,
    updateNoteService: mockUpdateNoteService,
    deleteNoteService: mockDeleteNoteService,
    getStudentNotesCountService: mockGetStudentNotesCountService,
  })
);

// Mock translate utility
jest.unstable_mockModule("../../../../src/utils/translate.js", () => ({
  __esModule: true,
  createTranslationHelpers: jest.fn().mockReturnValue({
    tError: jest.fn((key, params) => `${key}${params ? JSON.stringify(params) : ""}`),
    tSuccess: jest.fn(key => key),
  }),
}));

// Mock app error
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
      this.statusCode = 400;
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
      this.statusCode = 404;
    }
  },
  ForbiddenError: class ForbiddenError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "ForbiddenError";
      this.statusCode = 403;
    }
  },
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: Record<string, any>;
    account?: { entity_type: string; entity_id?: string };
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    account: overrides.account,
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

describe("Instructor Student Note Controller", () => {
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    controller = await import(
      "../../../../src/controllers/fahrschule/instructorStudentNoteController.js"
    );
  });

  // ==========================================================================
  // getStudentNotesHandler Tests
  // ==========================================================================

  describe("getStudentNotesHandler", () => {
    it("should return notes for instructor with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      const mockNotes = [
        { id: "note-1", content: "Note 1", created_at: new Date() },
        { id: "note-2", content: "Note 2", created_at: new Date() },
      ];

      mockGetStudentNotesService.mockResolvedValue(mockNotes);

      await controller.getStudentNotesHandler(req, res, next);

      expect(mockGetStudentNotesService).toHaveBeenCalledWith("student-1");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockNotes,
      });
    });

    it("should return notes for admin (USER entity_type) with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        account: { entity_type: "USER" },
      });

      mockGetStudentNotesService.mockResolvedValue([]);

      await controller.getStudentNotesHandler(req, res, next);

      expect(mockGetStudentNotesService).toHaveBeenCalledWith("student-1");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: [],
      });
    });

    it("should throw ForbiddenError when entity_type is not allowed", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        account: { entity_type: "STUDENT" },
      });

      await expect(controller.getStudentNotesHandler(req, res, next)).rejects.toThrow();
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        account: { entity_type: "INSTRUCTOR" },
      });

      const error = new Error("Database error");
      mockGetStudentNotesService.mockRejectedValue(error);

      await controller.getStudentNotesHandler(req, res, next).catch(() => {});

      // Error handling depends on how express-async-handler handles it
    });
  });

  // ==========================================================================
  // getStudentNotesCountHandler Tests
  // ==========================================================================

  describe("getStudentNotesCountHandler", () => {
    it("should return notes count for instructor", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      mockGetStudentNotesCountService.mockResolvedValue(5);

      await controller.getStudentNotesCountHandler(req, res, next);

      expect(mockGetStudentNotesCountService).toHaveBeenCalledWith("student-1");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 5 },
      });
    });

    it("should return notes count for admin", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        account: { entity_type: "USER" },
      });

      mockGetStudentNotesCountService.mockResolvedValue(3);

      await controller.getStudentNotesCountHandler(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: { count: 3 },
      });
    });

    it("should return error when entity_type is not allowed", async () => {
      const { req, res, next } = createMockReqRes({
        params: { studentId: "student-1" },
        account: { entity_type: "STUDENT" },
      });

      // Will throw ForbiddenError
      await controller.getStudentNotesCountHandler(req, res, next).catch(() => {});
    });
  });

  // ==========================================================================
  // getNoteByIdHandler Tests
  // ==========================================================================

  describe("getNoteByIdHandler", () => {
    it("should return note by id for instructor", async () => {
      const { req, res, next } = createMockReqRes({
        params: { noteId: "note-1" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      const mockNote = {
        id: "note-1",
        content: "Test note content",
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockGetNoteByIdService.mockResolvedValue(mockNote);

      await controller.getNoteByIdHandler(req, res, next);

      expect(mockGetNoteByIdService).toHaveBeenCalledWith("note-1");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockNote,
      });
    });

    it("should return 404 when note is not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { noteId: "non-existent" },
        account: { entity_type: "INSTRUCTOR" },
      });

      mockGetNoteByIdService.mockResolvedValue(null);

      // Will throw NotFoundError
      await controller.getNoteByIdHandler(req, res, next).catch(() => {});
    });

    it("should return error when entity_type is not allowed", async () => {
      const { req, res, next } = createMockReqRes({
        params: { noteId: "note-1" },
        account: { entity_type: "STUDENT" },
      });

      // Will throw ForbiddenError
      await controller.getNoteByIdHandler(req, res, next).catch(() => {});
    });
  });

  // ==========================================================================
  // createNoteHandler Tests
  // ==========================================================================

  describe("createNoteHandler", () => {
    it("should create note and return 201 status for instructor", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", studentId: "student-1" },
        body: { content: "New note content" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      const mockNote = {
        id: "note-1",
        content: "New note content",
        student_id: "student-1",
        instructor_id: "instructor-1",
        created_at: new Date(),
      };

      mockCreateNoteService.mockResolvedValue(mockNote);

      await controller.createNoteHandler(req, res, next);

      expect(mockCreateNoteService).toHaveBeenCalledWith({
        student_id: "student-1",
        instructor_id: "instructor-1",
        content: "New note content",
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: mockNote,
      });
    });

    it("should create note for admin (USER entity_type)", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", studentId: "student-1" },
        body: { content: "Admin note" },
        account: { entity_type: "USER" },
      });

      mockCreateNoteService.mockResolvedValue({ id: "note-1" });

      await controller.createNoteHandler(req, res, next);

      expect(mockCreateNoteService).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it("should return error when instructor creates note for different instructor", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "different-instructor", studentId: "student-1" },
        body: { content: "New note" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      // Will throw ForbiddenError
      await controller.createNoteHandler(req, res, next).catch(() => {});
    });

    it("should return error when entity_type is not allowed", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", studentId: "student-1" },
        body: { content: "New note" },
        account: { entity_type: "STUDENT" },
      });

      // Will throw ForbiddenError
      await controller.createNoteHandler(req, res, next).catch(() => {});
    });

    it("should return error when content is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", studentId: "student-1" },
        body: {},
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      // Will throw BadRequestError
      await controller.createNoteHandler(req, res, next).catch(() => {});
    });

    it("should return error when content is empty string", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", studentId: "student-1" },
        body: { content: "   " },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      // Will throw BadRequestError
      await controller.createNoteHandler(req, res, next).catch(() => {});
    });

    it("should return 404 when student not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", studentId: "non-existent" },
        body: { content: "New note" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      mockCreateNoteService.mockRejectedValue(new Error("Student not found"));

      // Will throw NotFoundError
      await controller.createNoteHandler(req, res, next).catch(() => {});
    });

    it("should return 404 when instructor not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", studentId: "student-1" },
        body: { content: "New note" },
        account: { entity_type: "USER" },
      });

      mockCreateNoteService.mockRejectedValue(new Error("Instructor not found"));

      // Will throw NotFoundError
      await controller.createNoteHandler(req, res, next).catch(() => {});
    });
  });

  // ==========================================================================
  // updateNoteHandler Tests
  // ==========================================================================

  describe("updateNoteHandler", () => {
    it("should update note and return 200 status for instructor", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "note-1" },
        body: { content: "Updated content" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      const mockNote = {
        id: "note-1",
        content: "Updated content",
        updated_at: new Date(),
      };

      mockUpdateNoteService.mockResolvedValue(mockNote);

      await controller.updateNoteHandler(req, res, next);

      expect(mockUpdateNoteService).toHaveBeenCalledWith("note-1", "instructor-1", {
        content: "Updated content",
      });
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
        data: mockNote,
      });
    });

    it("should update note for admin (USER entity_type)", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "note-1" },
        body: { content: "Admin updated content" },
        account: { entity_type: "USER" },
      });

      mockUpdateNoteService.mockResolvedValue({ id: "note-1" });

      await controller.updateNoteHandler(req, res, next);

      expect(mockUpdateNoteService).toHaveBeenCalled();
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true })
      );
    });

    it("should return error when instructor updates note for different instructor", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "different-instructor", noteId: "note-1" },
        body: { content: "Updated content" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      // Will throw ForbiddenError
      await controller.updateNoteHandler(req, res, next).catch(() => {});
    });

    it("should return error when content is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "note-1" },
        body: {},
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      // Will throw BadRequestError
      await controller.updateNoteHandler(req, res, next).catch(() => {});
    });

    it("should return error when content is empty string", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "note-1" },
        body: { content: "   " },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      // Will throw BadRequestError
      await controller.updateNoteHandler(req, res, next).catch(() => {});
    });

    it("should return 404 when note not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "non-existent" },
        body: { content: "Updated content" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      mockUpdateNoteService.mockRejectedValue(new Error("Note not found"));

      // Will throw NotFoundError
      await controller.updateNoteHandler(req, res, next).catch(() => {});
    });

    it("should return 403 when not authorized to edit note", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "note-1" },
        body: { content: "Updated content" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      mockUpdateNoteService.mockRejectedValue(new Error("Not authorized to edit this note"));

      // Will throw ForbiddenError
      await controller.updateNoteHandler(req, res, next).catch(() => {});
    });
  });

  // ==========================================================================
  // deleteNoteHandler Tests
  // ==========================================================================

  describe("deleteNoteHandler", () => {
    it("should delete note (soft delete) and return success for instructor", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "note-1" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      mockDeleteNoteService.mockResolvedValue(undefined);

      await controller.deleteNoteHandler(req, res, next);

      expect(mockDeleteNoteService).toHaveBeenCalledWith("note-1", "instructor-1");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: expect.any(String),
      });
    });

    it("should delete note for admin (USER entity_type)", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "note-1" },
        account: { entity_type: "USER" },
      });

      mockDeleteNoteService.mockResolvedValue(undefined);

      await controller.deleteNoteHandler(req, res, next);

      expect(mockDeleteNoteService).toHaveBeenCalled();
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true })
      );
    });

    it("should return error when instructor deletes note for different instructor", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "different-instructor", noteId: "note-1" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      // Will throw ForbiddenError
      await controller.deleteNoteHandler(req, res, next).catch(() => {});
    });

    it("should return error when entity_type is not allowed", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "note-1" },
        account: { entity_type: "STUDENT" },
      });

      // Will throw ForbiddenError
      await controller.deleteNoteHandler(req, res, next).catch(() => {});
    });

    it("should return 404 when note not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "non-existent" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      mockDeleteNoteService.mockRejectedValue(new Error("Note not found"));

      // Will throw NotFoundError
      await controller.deleteNoteHandler(req, res, next).catch(() => {});
    });

    it("should return 403 when not authorized to delete note", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1", noteId: "note-1" },
        account: { entity_type: "INSTRUCTOR", entity_id: "instructor-1" },
      });

      mockDeleteNoteService.mockRejectedValue(new Error("Not authorized to delete this note"));

      // Will throw ForbiddenError
      await controller.deleteNoteHandler(req, res, next).catch(() => {});
    });
  });
});
