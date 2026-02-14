/**
 * Instructor Student Note Controller
 * Handles HTTP requests for instructor notes on students
 */

import expressAsyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import {
  getStudentNotesService,
  getNoteByIdService,
  createNoteService,
  updateNoteService,
  deleteNoteService,
  getStudentNotesCountService,
} from "../../services/db/fahrschule/instructorStudentNoteService.js";
import { createTranslationHelpers } from "@/utils/translate.js";
import { BadRequestError, NotFoundError, ForbiddenError } from "@/middleware/appError.js";

// =============================================================================
// Types
// =============================================================================

interface CreateNoteBody {
  content: string;
}

interface UpdateNoteBody {
  content: string;
}

// =============================================================================
// Controllers
// =============================================================================

/**
 * GET /instructors/:instructorId/students/:studentId/notes
 * Get all notes for a student
 */
export const getStudentNotesHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const { studentId } = req.params;
  const account = (req as any).account;
  const { tError } = createTranslationHelpers(req);

  // Only instructors and admins can view notes
  if (account.entity_type !== "INSTRUCTOR" && account.entity_type !== "USER") {
    throw new ForbiddenError(tError("common.forbidden"));
  }

  const notes = await getStudentNotesService(studentId);

  res.json({
    success: true,
    data: notes,
  });
});

/**
 * GET /instructors/:instructorId/students/:studentId/notes/count
 * Get count of notes for a student
 */
export const getStudentNotesCountHandler = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const { studentId } = req.params;
    const account = (req as any).account;
    const { tError } = createTranslationHelpers(req);

    // Only instructors and admins can view notes
    if (account.entity_type !== "INSTRUCTOR" && account.entity_type !== "USER") {
      throw new ForbiddenError(tError("common.forbidden"));
    }

    const count = await getStudentNotesCountService(studentId);

    res.json({
      success: true,
      data: { count },
    });
  }
);

/**
 * GET /instructors/:instructorId/students/:studentId/notes/:noteId
 * Get a specific note by ID
 */
export const getNoteByIdHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const { noteId } = req.params;
  const account = (req as any).account;
  const { tError } = createTranslationHelpers(req);

  // Only instructors and admins can view notes
  if (account.entity_type !== "INSTRUCTOR" && account.entity_type !== "USER") {
    throw new ForbiddenError(tError("common.forbidden"));
  }

  const note = await getNoteByIdService(noteId);

  if (!note) {
    throw new NotFoundError(tError("notes.not_found"));
  }

  res.json({
    success: true,
    data: note,
  });
});

/**
 * POST /instructors/:instructorId/students/:studentId/notes
 * Create a new note
 */
export const createNoteHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const { instructorId, studentId } = req.params;
  const account = (req as any).account;
  const { tSuccess, tError } = createTranslationHelpers(req);
  const { content } = req.body as CreateNoteBody;

  // Only instructors and admins can create notes
  if (account.entity_type !== "INSTRUCTOR" && account.entity_type !== "USER") {
    throw new ForbiddenError(tError("common.forbidden"));
  }

  // Verify the instructor is creating notes for themselves
  if (account.entity_type === "INSTRUCTOR" && account.entity_id !== instructorId) {
    throw new ForbiddenError(tError("common.forbidden"));
  }

  // Validate content
  if (!content || !content.trim()) {
    throw new BadRequestError(tError("validation.required_field", { field: "content" }));
  }

  try {
    const note = await createNoteService({
      student_id: studentId,
      instructor_id: instructorId,
      content,
    });

    res.status(201).json({
      success: true,
      message: tSuccess("notes.created"),
      data: note,
    });
  } catch (error: any) {
    if (error.message === "Student not found") {
      throw new NotFoundError(tError("student.not_found"));
    }
    if (error.message === "Instructor not found") {
      throw new NotFoundError(tError("instructor.not_found"));
    }
    if (error.message === "Note content cannot be empty") {
      throw new BadRequestError(tError("validation.required_field", { field: "content" }));
    }
    throw error;
  }
});

/**
 * PATCH /instructors/:instructorId/students/:studentId/notes/:noteId
 * Update a note
 */
export const updateNoteHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const { instructorId, noteId } = req.params;
  const account = (req as any).account;
  const { tSuccess, tError } = createTranslationHelpers(req);
  const { content } = req.body as UpdateNoteBody;

  // Only instructors and admins can update notes
  if (account.entity_type !== "INSTRUCTOR" && account.entity_type !== "USER") {
    throw new ForbiddenError(tError("common.forbidden"));
  }

  // Verify the instructor is updating their own notes
  if (account.entity_type === "INSTRUCTOR" && account.entity_id !== instructorId) {
    throw new ForbiddenError(tError("common.forbidden"));
  }

  // Validate content
  if (!content || !content.trim()) {
    throw new BadRequestError(tError("validation.required_field", { field: "content" }));
  }

  try {
    const note = await updateNoteService(noteId, instructorId, { content });

    res.json({
      success: true,
      message: tSuccess("notes.updated"),
      data: note,
    });
  } catch (error: any) {
    if (error.message === "Note not found") {
      throw new NotFoundError(tError("notes.not_found"));
    }
    if (error.message === "Not authorized to edit this note") {
      throw new ForbiddenError(tError("notes.not_authorized_edit"));
    }
    if (error.message === "Note content cannot be empty") {
      throw new BadRequestError(tError("validation.required_field", { field: "content" }));
    }
    throw error;
  }
});

/**
 * DELETE /instructors/:instructorId/students/:studentId/notes/:noteId
 * Delete a note (soft delete)
 */
export const deleteNoteHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const { instructorId, noteId } = req.params;
  const account = (req as any).account;
  const { tSuccess, tError } = createTranslationHelpers(req);

  // Only instructors and admins can delete notes
  if (account.entity_type !== "INSTRUCTOR" && account.entity_type !== "USER") {
    throw new ForbiddenError(tError("common.forbidden"));
  }

  // Verify the instructor is deleting their own notes
  if (account.entity_type === "INSTRUCTOR" && account.entity_id !== instructorId) {
    throw new ForbiddenError(tError("common.forbidden"));
  }

  try {
    await deleteNoteService(noteId, instructorId);

    res.json({
      success: true,
      message: tSuccess("notes.deleted"),
    });
  } catch (error: any) {
    if (error.message === "Note not found") {
      throw new NotFoundError(tError("notes.not_found"));
    }
    if (error.message === "Not authorized to delete this note") {
      throw new ForbiddenError(tError("notes.not_authorized_delete"));
    }
    throw error;
  }
});
