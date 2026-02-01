/**
 * Instructor Student Note Service Unit Tests
 *
 * Tests note operations:
 * - getStudentNotesService - Get all notes for a student
 * - getNoteByIdService - Get a single note by ID
 * - createNoteService - Create a new note
 * - updateNoteService - Update an existing note (ownership check)
 * - deleteNoteService - Soft delete a note (ownership check)
 * - getStudentNotesCountService - Get count of notes for a student
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  instructorStudentNote: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  student: {
    findUnique: jest.fn(),
  },
  drivingInstructor: {
    findUnique: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("InstructorStudentNoteService", () => {
  let noteService: typeof import("../../../../../src/services/db/fahrschule/instructorStudentNoteService.js");

  const mockInstructor = {
    id: "instructor-1",
    first_name: "Hans",
    last_name: "Mueller",
    image: { url: "https://example.com/hans.jpg" },
  };

  const mockNote = {
    id: "note-1",
    student_id: "student-1",
    instructor_id: "instructor-1",
    content: "The student shows great progress in parallel parking.",
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
    instructor: mockInstructor,
  };

  const mockStudent = {
    id: "student-1",
  };

  beforeAll(async () => {
    noteService = await import(
      "../../../../../src/services/db/fahrschule/instructorStudentNoteService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ===========================================================================
  // getStudentNotesService Tests
  // ===========================================================================
  describe("getStudentNotesService", () => {
    it("should return all notes for a student", async () => {
      const notes = [
        mockNote,
        { ...mockNote, id: "note-2", content: "Good highway driving skills." },
      ];
      mockPrisma.instructorStudentNote.findMany.mockResolvedValue(notes);

      const result = await noteService.getStudentNotesService("student-1");

      expect(result).toHaveLength(2);
      expect(mockPrisma.instructorStudentNote.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          deleted_at: null,
        },
        include: {
          instructor: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              image: {
                select: {
                  url: true,
                },
              },
            },
          },
        },
        orderBy: {
          created_at: "desc",
        },
      });
    });

    it("should return empty array when no notes exist", async () => {
      mockPrisma.instructorStudentNote.findMany.mockResolvedValue([]);

      const result = await noteService.getStudentNotesService("student-1");

      expect(result).toEqual([]);
    });

    it("should not return deleted notes", async () => {
      mockPrisma.instructorStudentNote.findMany.mockResolvedValue([]);

      await noteService.getStudentNotesService("student-1");

      expect(mockPrisma.instructorStudentNote.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });

    it("should order notes by created_at descending", async () => {
      mockPrisma.instructorStudentNote.findMany.mockResolvedValue([mockNote]);

      await noteService.getStudentNotesService("student-1");

      expect(mockPrisma.instructorStudentNote.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { created_at: "desc" },
        })
      );
    });

    it("should include instructor information", async () => {
      mockPrisma.instructorStudentNote.findMany.mockResolvedValue([mockNote]);

      const result = await noteService.getStudentNotesService("student-1");

      expect(result[0].instructor).toBeDefined();
      expect(result[0].instructor.first_name).toBe("Hans");
      expect(result[0].instructor.last_name).toBe("Mueller");
    });
  });

  // ===========================================================================
  // getNoteByIdService Tests
  // ===========================================================================
  describe("getNoteByIdService", () => {
    it("should return a note by ID", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(mockNote);

      const result = await noteService.getNoteByIdService("note-1");

      expect(result).toEqual(mockNote);
      expect(mockPrisma.instructorStudentNote.findFirst).toHaveBeenCalledWith({
        where: {
          id: "note-1",
          deleted_at: null,
        },
        include: {
          instructor: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              image: {
                select: {
                  url: true,
                },
              },
            },
          },
        },
      });
    });

    it("should return null when note not found", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(null);

      const result = await noteService.getNoteByIdService("non-existent");

      expect(result).toBeNull();
    });

    it("should not return deleted notes", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(null);

      await noteService.getNoteByIdService("note-1");

      expect(mockPrisma.instructorStudentNote.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });
  });

  // ===========================================================================
  // createNoteService Tests
  // ===========================================================================
  describe("createNoteService", () => {
    it("should create a note successfully", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.instructorStudentNote.create.mockResolvedValue(mockNote);

      const result = await noteService.createNoteService({
        student_id: "student-1",
        instructor_id: "instructor-1",
        content: "The student shows great progress in parallel parking.",
      });

      expect(result).toEqual(mockNote);
      expect(mockPrisma.instructorStudentNote.create).toHaveBeenCalledWith({
        data: {
          student_id: "student-1",
          instructor_id: "instructor-1",
          content: "The student shows great progress in parallel parking.",
        },
        include: expect.any(Object),
      });
    });

    it("should throw error when content is empty", async () => {
      await expect(
        noteService.createNoteService({
          student_id: "student-1",
          instructor_id: "instructor-1",
          content: "",
        })
      ).rejects.toThrow(/Note content cannot be empty/i);
    });

    it("should throw error when content is only whitespace", async () => {
      await expect(
        noteService.createNoteService({
          student_id: "student-1",
          instructor_id: "instructor-1",
          content: "   ",
        })
      ).rejects.toThrow(/Note content cannot be empty/i);
    });

    it("should throw error when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        noteService.createNoteService({
          student_id: "non-existent",
          instructor_id: "instructor-1",
          content: "Test note",
        })
      ).rejects.toThrow(/Student not found/i);
    });

    it("should throw error when instructor not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(
        noteService.createNoteService({
          student_id: "student-1",
          instructor_id: "non-existent",
          content: "Test note",
        })
      ).rejects.toThrow(/Instructor not found/i);
    });

    it("should trim content before saving", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.instructorStudentNote.create.mockResolvedValue(mockNote);

      await noteService.createNoteService({
        student_id: "student-1",
        instructor_id: "instructor-1",
        content: "  Test note with whitespace  ",
      });

      expect(mockPrisma.instructorStudentNote.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            content: "Test note with whitespace",
          }),
        })
      );
    });
  });

  // ===========================================================================
  // updateNoteService Tests
  // ===========================================================================
  describe("updateNoteService", () => {
    it("should update a note successfully", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(mockNote);
      mockPrisma.instructorStudentNote.update.mockResolvedValue({
        ...mockNote,
        content: "Updated content",
      });

      const result = await noteService.updateNoteService("note-1", "instructor-1", {
        content: "Updated content",
      });

      expect(result.content).toBe("Updated content");
      expect(mockPrisma.instructorStudentNote.update).toHaveBeenCalledWith({
        where: { id: "note-1" },
        data: {
          content: "Updated content",
        },
        include: expect.any(Object),
      });
    });

    it("should throw error when content is empty", async () => {
      await expect(
        noteService.updateNoteService("note-1", "instructor-1", {
          content: "",
        })
      ).rejects.toThrow(/Note content cannot be empty/i);
    });

    it("should throw error when content is only whitespace", async () => {
      await expect(
        noteService.updateNoteService("note-1", "instructor-1", {
          content: "   ",
        })
      ).rejects.toThrow(/Note content cannot be empty/i);
    });

    it("should throw error when note not found", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(null);

      await expect(
        noteService.updateNoteService("non-existent", "instructor-1", {
          content: "Updated content",
        })
      ).rejects.toThrow(/Note not found/i);
    });

    it("should throw error when instructor is not the owner", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(mockNote);

      await expect(
        noteService.updateNoteService("note-1", "different-instructor", {
          content: "Updated content",
        })
      ).rejects.toThrow(/Not authorized to edit this note/i);
    });

    it("should trim content before updating", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(mockNote);
      mockPrisma.instructorStudentNote.update.mockResolvedValue(mockNote);

      await noteService.updateNoteService("note-1", "instructor-1", {
        content: "  Updated with whitespace  ",
      });

      expect(mockPrisma.instructorStudentNote.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            content: "Updated with whitespace",
          }),
        })
      );
    });
  });

  // ===========================================================================
  // deleteNoteService Tests
  // ===========================================================================
  describe("deleteNoteService", () => {
    it("should soft delete a note successfully", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(mockNote);
      mockPrisma.instructorStudentNote.update.mockResolvedValue({
        ...mockNote,
        deleted_at: new Date(),
      });

      await noteService.deleteNoteService("note-1", "instructor-1");

      expect(mockPrisma.instructorStudentNote.update).toHaveBeenCalledWith({
        where: { id: "note-1" },
        data: {
          deleted_at: expect.any(Date),
        },
      });
    });

    it("should throw error when note not found", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(null);

      await expect(
        noteService.deleteNoteService("non-existent", "instructor-1")
      ).rejects.toThrow(/Note not found/i);
    });

    it("should throw error when instructor is not the owner", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(mockNote);

      await expect(
        noteService.deleteNoteService("note-1", "different-instructor")
      ).rejects.toThrow(/Not authorized to delete this note/i);
    });

    it("should not delete already deleted notes", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(null);

      await expect(
        noteService.deleteNoteService("note-1", "instructor-1")
      ).rejects.toThrow(/Note not found/i);
    });
  });

  // ===========================================================================
  // getStudentNotesCountService Tests
  // ===========================================================================
  describe("getStudentNotesCountService", () => {
    it("should return the count of notes for a student", async () => {
      mockPrisma.instructorStudentNote.count.mockResolvedValue(5);

      const result = await noteService.getStudentNotesCountService("student-1");

      expect(result).toBe(5);
      expect(mockPrisma.instructorStudentNote.count).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          deleted_at: null,
        },
      });
    });

    it("should return 0 when no notes exist", async () => {
      mockPrisma.instructorStudentNote.count.mockResolvedValue(0);

      const result = await noteService.getStudentNotesCountService("student-1");

      expect(result).toBe(0);
    });

    it("should not count deleted notes", async () => {
      mockPrisma.instructorStudentNote.count.mockResolvedValue(3);

      await noteService.getStudentNotesCountService("student-1");

      expect(mockPrisma.instructorStudentNote.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });
  });

  // ===========================================================================
  // Integration Scenarios
  // ===========================================================================
  describe("Integration Scenarios", () => {
    it("should create, update, and delete a note", async () => {
      // Create
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.instructorStudentNote.create.mockResolvedValue(mockNote);

      const created = await noteService.createNoteService({
        student_id: "student-1",
        instructor_id: "instructor-1",
        content: "Initial note",
      });

      expect(created.id).toBeDefined();

      // Update
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(created);
      mockPrisma.instructorStudentNote.update.mockResolvedValue({
        ...created,
        content: "Updated note",
      });

      const updated = await noteService.updateNoteService(created.id, "instructor-1", {
        content: "Updated note",
      });

      expect(updated.content).toBe("Updated note");

      // Delete
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(updated);
      mockPrisma.instructorStudentNote.update.mockResolvedValue({
        ...updated,
        deleted_at: new Date(),
      });

      await noteService.deleteNoteService(created.id, "instructor-1");

      // Verify note count excludes deleted
      mockPrisma.instructorStudentNote.count.mockResolvedValue(0);
      const count = await noteService.getStudentNotesCountService("student-1");
      expect(count).toBe(0);
    });

    it("should allow multiple instructors to add notes for same student", async () => {
      const instructor2 = { ...mockInstructor, id: "instructor-2", first_name: "Maria" };
      const note2 = { ...mockNote, id: "note-2", instructor_id: "instructor-2", instructor: instructor2 };

      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.drivingInstructor.findUnique
        .mockResolvedValueOnce(mockInstructor)
        .mockResolvedValueOnce(instructor2);
      mockPrisma.instructorStudentNote.create
        .mockResolvedValueOnce(mockNote)
        .mockResolvedValueOnce(note2);

      const note1Result = await noteService.createNoteService({
        student_id: "student-1",
        instructor_id: "instructor-1",
        content: "Note from Hans",
      });

      const note2Result = await noteService.createNoteService({
        student_id: "student-1",
        instructor_id: "instructor-2",
        content: "Note from Maria",
      });

      expect(note1Result.instructor.first_name).toBe("Hans");
      expect(note2Result.instructor.first_name).toBe("Maria");
    });

    it("should prevent instructor from editing another instructor's note", async () => {
      mockPrisma.instructorStudentNote.findFirst.mockResolvedValue(mockNote);

      // Instructor 2 tries to edit Instructor 1's note
      await expect(
        noteService.updateNoteService("note-1", "instructor-2", {
          content: "Trying to edit someone else's note",
        })
      ).rejects.toThrow(/Not authorized/i);
    });
  });
});
