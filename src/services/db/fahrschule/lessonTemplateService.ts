import { LessonTemplate, Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

// Types
interface CreateLessonTemplateInput {
  name: string;
  description?: string | null;
  duration_minutes: number;
  chapter_ids?: string[] | null;
  instructor_id?: string | null;
  user_id: string;
  branch_id?: string | null;
}

interface UpdateLessonTemplateInput {
  name?: string;
  description?: string | null;
  duration_minutes?: number;
  chapter_ids?: string[] | null;
  instructor_id?: string | null;
}

interface GetLessonTemplatesQuery {
  branch_id?: string;
  search?: string;
  limit?: number;
  offset?: number;
  user_id?: string;
}

// Get all lesson templates
async function getAllLessonTemplates(query: GetLessonTemplatesQuery = {}) {
  const { branch_id, search, limit = 50, offset = 0, user_id } = query;

  const where: Prisma.LessonTemplateWhereInput = {
    deleted_at: null,
    ...(branch_id && { branch_id }),
    ...(user_id && { user_id }),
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
        user: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            email: true,
          },
        },
        branch: {
          select: {
            id: true,
            name: true,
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
      user: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
        },
      },
      branch: {
        select: {
          id: true,
          name: true,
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

  // Validate branch if provided
  if (data.branch_id) {
    const branch = await prisma.branch.findUnique({
      where: { id: data.branch_id, deleted_at: null },
    });
    if (!branch) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));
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
      chapter_ids: data.chapter_ids || [],
      instructor_id: data.instructor_id,
      user_id: data.user_id,
      branch_id: data.branch_id,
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
      user: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
        },
      },
      branch: {
        select: {
          id: true,
          name: true,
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
      ...(data.chapter_ids !== undefined && { chapter_ids: data.chapter_ids || [] }),
      ...(data.instructor_id !== undefined && { instructor_id: data.instructor_id }),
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
      user: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
        },
      },
      branch: {
        select: {
          id: true,
          name: true,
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
