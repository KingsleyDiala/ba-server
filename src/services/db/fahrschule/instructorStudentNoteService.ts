/**
 * Instructor Student Note Service
 * Handles all database operations for instructor notes on students
 */

import prisma from "../../../prismaClient.js";
import type { InstructorStudentNote } from "@prisma/client";

// =============================================================================
// Types
// =============================================================================

export interface CreateNoteInput {
  student_id: string;
  instructor_id: string;
  content: string;
}

export interface UpdateNoteInput {
  content: string;
}

export interface NoteWithInstructor extends InstructorStudentNote {
  instructor: {
    id: string;
    first_name: string;
    last_name: string;
    image: { url: string } | null;
  };
}

// =============================================================================
// Service Functions
// =============================================================================

/**
 * Get all notes for a student
 * Returns notes with instructor info, ordered by creation date (newest first)
 */
export async function getStudentNotesService(studentId: string): Promise<NoteWithInstructor[]> {
  const notes = await prisma.instructorStudentNote.findMany({
    where: {
      student_id: studentId,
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

  return notes;
}

/**
 * Get a single note by ID
 */
export async function getNoteByIdService(noteId: string): Promise<NoteWithInstructor | null> {
  const note = await prisma.instructorStudentNote.findFirst({
    where: {
      id: noteId,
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

  return note;
}

/**
 * Create a new note
 */
export async function createNoteService(data: CreateNoteInput): Promise<NoteWithInstructor> {
  // Validate content is not empty
  if (!data.content.trim()) {
    throw new Error("Note content cannot be empty");
  }

  // Verify student exists
  const student = await prisma.student.findUnique({
    where: { id: data.student_id },
    select: { id: true },
  });

  if (!student) {
    throw new Error("Student not found");
  }

  // Verify instructor exists
  const instructor = await prisma.drivingInstructor.findUnique({
    where: { id: data.instructor_id },
    select: { id: true },
  });

  if (!instructor) {
    throw new Error("Instructor not found");
  }

  // Create the note
  const note = await prisma.instructorStudentNote.create({
    data: {
      student_id: data.student_id,
      instructor_id: data.instructor_id,
      content: data.content.trim(),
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

  return note;
}

/**
 * Update an existing note
 * Only the instructor who created the note can update it
 */
export async function updateNoteService(
  noteId: string,
  instructorId: string,
  data: UpdateNoteInput
): Promise<NoteWithInstructor> {
  // Validate content is not empty
  if (!data.content.trim()) {
    throw new Error("Note content cannot be empty");
  }

  // Find the note and verify ownership
  const existingNote = await prisma.instructorStudentNote.findFirst({
    where: {
      id: noteId,
      deleted_at: null,
    },
  });

  if (!existingNote) {
    throw new Error("Note not found");
  }

  if (existingNote.instructor_id !== instructorId) {
    throw new Error("Not authorized to edit this note");
  }

  // Update the note
  const note = await prisma.instructorStudentNote.update({
    where: { id: noteId },
    data: {
      content: data.content.trim(),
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

  return note;
}

/**
 * Soft delete a note
 * Only the instructor who created the note can delete it
 */
export async function deleteNoteService(noteId: string, instructorId: string): Promise<void> {
  // Find the note and verify ownership
  const existingNote = await prisma.instructorStudentNote.findFirst({
    where: {
      id: noteId,
      deleted_at: null,
    },
  });

  if (!existingNote) {
    throw new Error("Note not found");
  }

  if (existingNote.instructor_id !== instructorId) {
    throw new Error("Not authorized to delete this note");
  }

  // Soft delete
  await prisma.instructorStudentNote.update({
    where: { id: noteId },
    data: {
      deleted_at: new Date(),
    },
  });
}

/**
 * Get count of notes for a student
 */
export async function getStudentNotesCountService(studentId: string): Promise<number> {
  return prisma.instructorStudentNote.count({
    where: {
      student_id: studentId,
      deleted_at: null,
    },
  });
}
