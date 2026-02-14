import { LessonTemplate, Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

// Types
interface CreateLessonTemplateInput {
  name: string;
  description?: string | null;
  duration_minutes: number;
  chapter_ids?: string[] | null; // IDs to validate and connect
  instructor_id?: string | null;
}

interface UpdateLessonTemplateInput {
  name?: string;
  description?: string | null;
  duration_minutes?: number;
  chapter_ids?: string[] | null;
  instructor_id?: string | null;
}

interface GetLessonTemplatesQuery {
  search?: string;
  limit?: number;
  offset?: number;
}

// Get all lesson templates
async function getAllLessonTemplates(query: GetLessonTemplatesQuery = {}) {
  const { search, limit = 50, offset = 0 } = query;

  const where: Prisma.LessonTemplateWhereInput = {
    deleted_at: null,
    ...(search && {
      name: {
        contains: search,
        mode: "insensitive" as Prisma.QueryMode,
      },
    }),
  };

  const [templates, total] = await Promise.all([
    prisma.lessonTemplate.findMany({
      where,
      include: {
        instructor: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            email: true,
          },
        },
        chapters: {
          select: {
            id: true,
            name: true,
            description: true,
            classes: {
              select: { id: true, name: true },
            },
          },
        },
      },
      orderBy: { created_at: "desc" },
      take: Number(limit),
      skip: Number(offset),
    }),
    prisma.lessonTemplate.count({ where }),
  ]);

  return {
    templates,
    total,
    limit: Number(limit),
    offset: Number(offset),
  };
}

// Get single lesson template
async function getLessonTemplate(id: string): Promise<LessonTemplate> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("lesson template"));
  }

  const template = await prisma.lessonTemplate.findUnique({
    where: { id, deleted_at: null },
    include: {
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
        },
      },
      chapters: {
        select: {
          id: true,
          name: true,
          description: true,
          classes: {
            select: { id: true, name: true },
          },
        },
      },
    },
  });

  if (!template) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Lesson template"));
  }

  return template;
}

// Create lesson template
async function createLessonTemplate(data: CreateLessonTemplateInput) {
  // Validate instructor if provided
  if (data.instructor_id) {
    const instructor = await prisma.drivingInstructor.findUnique({
      where: { id: data.instructor_id, deleted_at: null },
    });
    if (!instructor) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Instructor"));
    }
  }

  // Validate chapters if provided
  if (data.chapter_ids && data.chapter_ids.length > 0) {
    const chapters = await prisma.chapter.findMany({
      where: {
        id: { in: data.chapter_ids },
        deleted_at: null,
      },
    });
    if (chapters.length !== data.chapter_ids.length) {
      const foundIds = chapters.map(c => c.id);
      const invalidIds = data.chapter_ids.filter(id => !foundIds.includes(id));
      throw new NotFoundError(`Invalid chapter IDs: ${invalidIds.join(", ")}`);
    }
  }

  const template = await prisma.lessonTemplate.create({
    data: {
      name: data.name,
      description: data.description,
      duration_minutes: data.duration_minutes,
      ...(data.instructor_id && {
        instructor: {
          connect: { id: data.instructor_id },
        },
      }),
      chapters: {
        connect: data.chapter_ids?.map(id => ({ id })) || [],
      },
    },
    include: {
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
        },
      },
      chapters: {
        select: {
          id: true,
          name: true,
          description: true,
          classes: {
            select: { id: true, name: true },
          },
        },
      },
    },
  });

  return template;
}

// Update lesson template
async function updateLessonTemplate(id: string, data: UpdateLessonTemplateInput) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("lesson template"));
  }

  // Check if template exists
  const existingTemplate = await prisma.lessonTemplate.findUnique({
    where: { id, deleted_at: null },
  });

  if (!existingTemplate) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Lesson template"));
  }

  // Validate instructor if provided
  if (data.instructor_id) {
    const instructor = await prisma.drivingInstructor.findUnique({
      where: { id: data.instructor_id, deleted_at: null },
    });
    if (!instructor) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Instructor"));
    }
  }

  // Validate chapters if provided
  if (data.chapter_ids && data.chapter_ids.length > 0) {
    const chapters = await prisma.chapter.findMany({
      where: {
        id: { in: data.chapter_ids },
        deleted_at: null,
      },
    });
    if (chapters.length !== data.chapter_ids.length) {
      const foundIds = chapters.map(c => c.id);
      const invalidIds = data.chapter_ids.filter(id => !foundIds.includes(id));
      throw new NotFoundError(`Invalid chapter IDs: ${invalidIds.join(", ")}`);
    }
  }

  const template = await prisma.lessonTemplate.update({
    where: { id },
    data: {
      ...(data.name && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.duration_minutes && { duration_minutes: data.duration_minutes }),
      ...(data.instructor_id !== undefined && {
        instructor: data.instructor_id
          ? { connect: { id: data.instructor_id } }
          : { disconnect: true },
      }),
      ...(data.chapter_ids !== undefined && {
        chapters: {
          set: data.chapter_ids?.map(id => ({ id })) || [],
        },
      }),
    },
    include: {
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
        },
      },
      chapters: {
        select: {
          id: true,
          name: true,
          description: true,
          classes: {
            select: { id: true, name: true },
          },
        },
      },
    },
  });

  return template;
}

// Delete lesson template (soft delete)
async function deleteLessonTemplate(id: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("lesson template"));
  }

  // Check if template exists
  const existingTemplate = await prisma.lessonTemplate.findUnique({
    where: { id, deleted_at: null },
  });

  if (!existingTemplate) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Lesson template"));
  }

  await prisma.lessonTemplate.update({
    where: { id },
    data: { deleted_at: new Date() },
  });

  return { id, deleted: true };
}

export {
  getAllLessonTemplates,
  getLessonTemplate,
  createLessonTemplate,
  updateLessonTemplate,
  deleteLessonTemplate,
};
