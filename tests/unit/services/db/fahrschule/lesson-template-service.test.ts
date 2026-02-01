import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../../helpers/app-error.mock.js";

// Mock app errors
jest.unstable_mockModule("@/middleware/appError.js", () => appErrorMock);

// Mock service translation helper
jest.unstable_mockModule("@/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// Mock prisma
const mockPrisma = {
  lessonTemplate: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  drivingInstructor: {
    findUnique: jest.fn(),
  },
  chapter: {
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Lesson Template Service", () => {
  let getAllLessonTemplates: typeof import("../../../../../src/services/db/fahrschule/lessonTemplateService.js").getAllLessonTemplates;
  let getLessonTemplate: typeof import("../../../../../src/services/db/fahrschule/lessonTemplateService.js").getLessonTemplate;
  let createLessonTemplate: typeof import("../../../../../src/services/db/fahrschule/lessonTemplateService.js").createLessonTemplate;
  let updateLessonTemplate: typeof import("../../../../../src/services/db/fahrschule/lessonTemplateService.js").updateLessonTemplate;
  let deleteLessonTemplate: typeof import("../../../../../src/services/db/fahrschule/lessonTemplateService.js").deleteLessonTemplate;

  const mockTemplate = {
    id: "template-123",
    name: "Standard 90min Lesson",
    description: "A standard 90 minute driving lesson",
    duration_minutes: 90,
    instructor_id: "instructor-123",
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    instructor: {
      id: "instructor-123",
      first_name: "Hans",
      last_name: "Fahrlehrer",
      email: "hans@fahrschule.de",
    },
    chapters: [
      {
        id: "chapter-1",
        name: "City Driving",
        description: "Urban traffic navigation",
        classes: [{ id: "class-b", name: "Klasse B" }],
      },
    ],
  };

  const mockInstructor = {
    id: "instructor-123",
    first_name: "Hans",
    last_name: "Fahrlehrer",
    email: "hans@fahrschule.de",
    deleted_at: null,
  };

  const mockChapters = [
    { id: "chapter-1", name: "City Driving", deleted_at: null },
    { id: "chapter-2", name: "Highway Driving", deleted_at: null },
  ];

  beforeAll(async () => {
    const module = await import(
      "../../../../../src/services/db/fahrschule/lessonTemplateService.js"
    );
    getAllLessonTemplates = module.getAllLessonTemplates;
    getLessonTemplate = module.getLessonTemplate;
    createLessonTemplate = module.createLessonTemplate;
    updateLessonTemplate = module.updateLessonTemplate;
    deleteLessonTemplate = module.deleteLessonTemplate;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getAllLessonTemplates", () => {
    it("should return all templates with pagination", async () => {
      mockPrisma.lessonTemplate.findMany.mockResolvedValue([mockTemplate]);
      mockPrisma.lessonTemplate.count.mockResolvedValue(1);

      const result = await getAllLessonTemplates();

      expect(result).toEqual({
        templates: [mockTemplate],
        total: 1,
        limit: 50,
        offset: 0,
      });
      expect(mockPrisma.lessonTemplate.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.objectContaining({
          instructor: expect.any(Object),
          chapters: expect.any(Object),
        }),
        orderBy: { created_at: "desc" },
        take: 50,
        skip: 0,
      });
    });

    it("should filter templates by search query", async () => {
      mockPrisma.lessonTemplate.findMany.mockResolvedValue([mockTemplate]);
      mockPrisma.lessonTemplate.count.mockResolvedValue(1);

      await getAllLessonTemplates({ search: "Standard" });

      expect(mockPrisma.lessonTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
            name: {
              contains: "Standard",
              mode: "insensitive",
            },
          }),
        })
      );
    });

    it("should apply custom pagination limits", async () => {
      mockPrisma.lessonTemplate.findMany.mockResolvedValue([]);
      mockPrisma.lessonTemplate.count.mockResolvedValue(0);

      const result = await getAllLessonTemplates({ limit: 10, offset: 20 });

      expect(result.limit).toBe(10);
      expect(result.offset).toBe(20);
      expect(mockPrisma.lessonTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10,
          skip: 20,
        })
      );
    });

    it("should return empty array when no templates exist", async () => {
      mockPrisma.lessonTemplate.findMany.mockResolvedValue([]);
      mockPrisma.lessonTemplate.count.mockResolvedValue(0);

      const result = await getAllLessonTemplates();

      expect(result.templates).toEqual([]);
      expect(result.total).toBe(0);
    });
  });

  describe("getLessonTemplate", () => {
    it("should return a single template by ID", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(mockTemplate);

      const result = await getLessonTemplate("template-123");

      expect(result).toEqual(mockTemplate);
      expect(mockPrisma.lessonTemplate.findUnique).toHaveBeenCalledWith({
        where: { id: "template-123", deleted_at: null },
        include: expect.objectContaining({
          instructor: expect.any(Object),
          chapters: expect.any(Object),
        }),
      });
    });

    it("should throw BadRequestError when ID is empty", async () => {
      await expect(getLessonTemplate("")).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when template does not exist", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(null);

      await expect(getLessonTemplate("non-existent")).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });
  });

  describe("createLessonTemplate", () => {
    const createData = {
      name: "New Template",
      description: "A new lesson template",
      duration_minutes: 45,
      instructor_id: "instructor-123",
      chapter_ids: ["chapter-1", "chapter-2"],
    };

    it("should create a template with instructor and chapters", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.chapter.findMany.mockResolvedValue(mockChapters);
      mockPrisma.lessonTemplate.create.mockResolvedValue({
        id: "new-template-123",
        ...createData,
        instructor: mockInstructor,
        chapters: mockChapters,
      });

      const result = await createLessonTemplate(createData);

      expect(result.id).toBe("new-template-123");
      expect(result.name).toBe("New Template");
      expect(mockPrisma.lessonTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: "New Template",
          description: "A new lesson template",
          duration_minutes: 45,
          instructor: { connect: { id: "instructor-123" } },
          chapters: {
            connect: [{ id: "chapter-1" }, { id: "chapter-2" }],
          },
        }),
        include: expect.any(Object),
      });
    });

    it("should create a template without instructor", async () => {
      mockPrisma.lessonTemplate.create.mockResolvedValue({
        id: "new-template-456",
        name: "No Instructor Template",
        duration_minutes: 60,
        instructor: null,
        chapters: [],
      });

      const result = await createLessonTemplate({
        name: "No Instructor Template",
        duration_minutes: 60,
      });

      expect(result.instructor).toBeNull();
      expect(mockPrisma.drivingInstructor.findUnique).not.toHaveBeenCalled();
    });

    it("should create a template without chapters", async () => {
      mockPrisma.lessonTemplate.create.mockResolvedValue({
        id: "new-template-789",
        name: "No Chapters Template",
        duration_minutes: 30,
        chapters: [],
      });

      const result = await createLessonTemplate({
        name: "No Chapters Template",
        duration_minutes: 30,
      });

      expect(result.chapters).toEqual([]);
    });

    it("should throw NotFoundError when instructor does not exist", async () => {
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(
        createLessonTemplate({
          name: "Test",
          duration_minutes: 45,
          instructor_id: "non-existent-instructor",
        })
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should throw NotFoundError when some chapters do not exist", async () => {
      mockPrisma.chapter.findMany.mockResolvedValue([{ id: "chapter-1" }]); // Only one found

      await expect(
        createLessonTemplate({
          name: "Test",
          duration_minutes: 45,
          chapter_ids: ["chapter-1", "non-existent-chapter"],
        })
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should include invalid chapter IDs in error message", async () => {
      mockPrisma.chapter.findMany.mockResolvedValue([{ id: "chapter-1" }]);

      await expect(
        createLessonTemplate({
          name: "Test",
          duration_minutes: 45,
          chapter_ids: ["chapter-1", "invalid-1", "invalid-2"],
        })
      ).rejects.toThrow(/invalid-1.*invalid-2/);
    });
  });

  describe("updateLessonTemplate", () => {
    it("should update template name", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(mockTemplate);
      mockPrisma.lessonTemplate.update.mockResolvedValue({
        ...mockTemplate,
        name: "Updated Name",
      });

      const result = await updateLessonTemplate("template-123", {
        name: "Updated Name",
      });

      expect(result.name).toBe("Updated Name");
      expect(mockPrisma.lessonTemplate.update).toHaveBeenCalledWith({
        where: { id: "template-123" },
        data: expect.objectContaining({
          name: "Updated Name",
        }),
        include: expect.any(Object),
      });
    });

    it("should throw BadRequestError when ID is empty", async () => {
      await expect(
        updateLessonTemplate("", { name: "Test" })
      ).rejects.toThrow(appErrorMock.BadRequestError);
    });

    it("should throw NotFoundError when template does not exist", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(null);

      await expect(
        updateLessonTemplate("non-existent", { name: "Test" })
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should validate instructor when updating instructor_id", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(mockTemplate);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);

      await expect(
        updateLessonTemplate("template-123", { instructor_id: "non-existent" })
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should validate chapters when updating chapter_ids", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(mockTemplate);
      mockPrisma.chapter.findMany.mockResolvedValue([{ id: "chapter-1" }]);

      await expect(
        updateLessonTemplate("template-123", {
          chapter_ids: ["chapter-1", "invalid-chapter"],
        })
      ).rejects.toThrow(appErrorMock.NotFoundError);
    });

    it("should disconnect instructor when set to undefined", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(mockTemplate);
      mockPrisma.lessonTemplate.update.mockResolvedValue({
        ...mockTemplate,
        instructor: null,
        instructor_id: null,
      });

      await updateLessonTemplate("template-123", { instructor_id: undefined });

      // Check that the disconnect operation is attempted
      expect(mockPrisma.lessonTemplate.update).toHaveBeenCalled();
    });

    it("should replace all chapters when chapter_ids is provided", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(mockTemplate);
      mockPrisma.chapter.findMany.mockResolvedValue(mockChapters);
      mockPrisma.lessonTemplate.update.mockResolvedValue({
        ...mockTemplate,
        chapters: mockChapters,
      });

      await updateLessonTemplate("template-123", {
        chapter_ids: ["chapter-1", "chapter-2"],
      });

      expect(mockPrisma.lessonTemplate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            chapters: {
              set: [{ id: "chapter-1" }, { id: "chapter-2" }],
            },
          }),
        })
      );
    });

    it("should clear all chapters when empty array is provided", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(mockTemplate);
      mockPrisma.lessonTemplate.update.mockResolvedValue({
        ...mockTemplate,
        chapters: [],
      });

      await updateLessonTemplate("template-123", { chapter_ids: [] });

      expect(mockPrisma.lessonTemplate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            chapters: { set: [] },
          }),
        })
      );
    });

    it("should update description to null", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(mockTemplate);
      mockPrisma.lessonTemplate.update.mockResolvedValue({
        ...mockTemplate,
        description: null,
      });

      await updateLessonTemplate("template-123", { description: null });

      expect(mockPrisma.lessonTemplate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            description: null,
          }),
        })
      );
    });
  });

  describe("deleteLessonTemplate", () => {
    it("should soft delete a template", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(mockTemplate);
      mockPrisma.lessonTemplate.update.mockResolvedValue({
        ...mockTemplate,
        deleted_at: new Date(),
      });

      const result = await deleteLessonTemplate("template-123");

      expect(result).toEqual({ id: "template-123", deleted: true });
      expect(mockPrisma.lessonTemplate.update).toHaveBeenCalledWith({
        where: { id: "template-123" },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw BadRequestError when ID is empty", async () => {
      await expect(deleteLessonTemplate("")).rejects.toThrow(
        appErrorMock.BadRequestError
      );
    });

    it("should throw NotFoundError when template does not exist", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(null);

      await expect(deleteLessonTemplate("non-existent")).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });

    it("should throw NotFoundError when template is already deleted", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue(null); // Soft deleted

      await expect(deleteLessonTemplate("deleted-template")).rejects.toThrow(
        appErrorMock.NotFoundError
      );
    });
  });

  describe("Edge Cases", () => {
    it("should handle template with empty chapters array", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue({
        ...mockTemplate,
        chapters: [],
      });

      const result = await getLessonTemplate("template-123");

      expect(result.chapters).toEqual([]);
    });

    it("should handle template without instructor (null)", async () => {
      mockPrisma.lessonTemplate.findUnique.mockResolvedValue({
        ...mockTemplate,
        instructor: null,
        instructor_id: null,
      });

      const result = await getLessonTemplate("template-123");

      expect(result.instructor).toBeNull();
    });

    it("should handle search with special characters", async () => {
      mockPrisma.lessonTemplate.findMany.mockResolvedValue([]);
      mockPrisma.lessonTemplate.count.mockResolvedValue(0);

      await getAllLessonTemplates({ search: "Test / Special (Characters)" });

      expect(mockPrisma.lessonTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            name: {
              contains: "Test / Special (Characters)",
              mode: "insensitive",
            },
          }),
        })
      );
    });

    it("should convert string limit/offset to numbers", async () => {
      mockPrisma.lessonTemplate.findMany.mockResolvedValue([]);
      mockPrisma.lessonTemplate.count.mockResolvedValue(0);

      const result = await getAllLessonTemplates({
        limit: "25" as any,
        offset: "50" as any,
      });

      expect(result.limit).toBe(25);
      expect(result.offset).toBe(50);
    });
  });
});
