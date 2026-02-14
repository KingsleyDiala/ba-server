/**
 * Lesson Template Service Unit Tests
 *
 * Tests for lesson template CRUD operations:
 * - Get all lesson templates with search and pagination
 * - Get single lesson template
 * - Create lesson template
 * - Update lesson template
 * - Delete lesson template (soft delete)
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { appErrorMock } from "../../../helpers/app-error.mock.js";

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

// Mock Prisma client
const mockFindMany = jest.fn();
const mockFindUnique = jest.fn();
const mockCount = jest.fn();
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockInstructorFindUnique = jest.fn();
const mockChapterFindMany = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    lessonTemplate: {
      findMany: mockFindMany,
      findUnique: mockFindUnique,
      count: mockCount,
      create: mockCreate,
      update: mockUpdate,
    },
    drivingInstructor: {
      findUnique: mockInstructorFindUnique,
    },
    chapter: {
      findMany: mockChapterFindMany,
    },
  },
}));

describe("Lesson Template Service Tests", () => {
  let getAllLessonTemplates: typeof import("../../../../src/services/db/fahrschule/lessonTemplateService.js").getAllLessonTemplates;
  let getLessonTemplate: typeof import("../../../../src/services/db/fahrschule/lessonTemplateService.js").getLessonTemplate;
  let createLessonTemplate: typeof import("../../../../src/services/db/fahrschule/lessonTemplateService.js").createLessonTemplate;
  let updateLessonTemplate: typeof import("../../../../src/services/db/fahrschule/lessonTemplateService.js").updateLessonTemplate;
  let deleteLessonTemplate: typeof import("../../../../src/services/db/fahrschule/lessonTemplateService.js").deleteLessonTemplate;

  const mockLessonTemplate = {
    id: "template-123",
    name: "Standard Driving Lesson",
    description: "45-minute standard driving lesson",
    duration_minutes: 45,
    instructor_id: "instructor-1",
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    instructor: {
      id: "instructor-1",
      first_name: "John",
      last_name: "Doe",
      email: "john@example.com",
    },
    chapters: [
      { id: "chapter-1", name: "City Driving", description: "Urban driving skills" },
    ],
  };

  beforeAll(async () => {
    const module = await import("../../../../src/services/db/fahrschule/lessonTemplateService.js");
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
    const mockTemplates = [
      {
        id: "template-1",
        name: "Standard Lesson",
        duration_minutes: 45,
        instructor: { id: "inst-1", first_name: "John", last_name: "Doe" },
        chapters: [],
      },
      {
        id: "template-2",
        name: "Highway Lesson",
        duration_minutes: 90,
        instructor: null,
        chapters: [{ id: "ch-1", name: "Highway Driving" }],
      },
    ];

    it("should return all lesson templates with default pagination", async () => {
      mockFindMany.mockResolvedValue(mockTemplates);
      mockCount.mockResolvedValue(2);

      const result = await getAllLessonTemplates();

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
          take: 50,
          skip: 0,
        })
      );
      expect(result).toEqual({
        templates: mockTemplates,
        total: 2,
        limit: 50,
        offset: 0,
      });
    });

    it("should support custom pagination", async () => {
      mockFindMany.mockResolvedValue([]);
      mockCount.mockResolvedValue(100);

      const result = await getAllLessonTemplates({ limit: 10, offset: 20 });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10,
          skip: 20,
        })
      );
      expect(result.limit).toBe(10);
      expect(result.offset).toBe(20);
    });

    it("should support search by name", async () => {
      mockFindMany.mockResolvedValue(mockTemplates);
      mockCount.mockResolvedValue(2);

      await getAllLessonTemplates({ search: "Highway" });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            deleted_at: null,
            name: {
              contains: "Highway",
              mode: "insensitive",
            },
          },
        })
      );
    });

    it("should return empty array when no templates exist", async () => {
      mockFindMany.mockResolvedValue([]);
      mockCount.mockResolvedValue(0);

      const result = await getAllLessonTemplates();

      expect(result.templates).toEqual([]);
      expect(result.total).toBe(0);
    });
  });

  describe("getLessonTemplate", () => {
    it("should return a single lesson template by ID", async () => {
      mockFindUnique.mockResolvedValue(mockLessonTemplate);

      const result = await getLessonTemplate("template-123");

      expect(mockFindUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "template-123", deleted_at: null },
        })
      );
      expect(result).toEqual(mockLessonTemplate);
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(getLessonTemplate("")).rejects.toThrow(
        "lesson template ID is required"
      );
    });

    it("should throw NotFoundError when template not found", async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(getLessonTemplate("non-existent")).rejects.toThrow(
        "Lesson template not found"
      );
    });
  });

  describe("createLessonTemplate", () => {
    const createData = {
      name: "New Template",
      description: "A new lesson template",
      duration_minutes: 60,
      instructor_id: "instructor-1",
      chapter_ids: ["chapter-1", "chapter-2"],
    };

    it("should create a new lesson template", async () => {
      mockInstructorFindUnique.mockResolvedValue({ id: "instructor-1" });
      mockChapterFindMany.mockResolvedValue([
        { id: "chapter-1" },
        { id: "chapter-2" },
      ]);
      mockCreate.mockResolvedValue({
        ...createData,
        id: "new-template-id",
        instructor: { id: "instructor-1", first_name: "John", last_name: "Doe" },
        chapters: [],
      });

      const result = await createLessonTemplate(createData);

      expect(mockInstructorFindUnique).toHaveBeenCalledWith({
        where: { id: "instructor-1", deleted_at: null },
      });
      expect(mockChapterFindMany).toHaveBeenCalledWith({
        where: { id: { in: ["chapter-1", "chapter-2"] }, deleted_at: null },
      });
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: "New Template",
            duration_minutes: 60,
          }),
        })
      );
      expect(result.id).toBe("new-template-id");
    });

    it("should create template without instructor", async () => {
      const dataWithoutInstructor = {
        name: "No Instructor Template",
        duration_minutes: 45,
      };
      mockCreate.mockResolvedValue({
        ...dataWithoutInstructor,
        id: "template-no-inst",
        instructor: null,
        chapters: [],
      });

      const result = await createLessonTemplate(dataWithoutInstructor);

      expect(mockInstructorFindUnique).not.toHaveBeenCalled();
      expect(result.instructor).toBeNull();
    });

    it("should throw NotFoundError when instructor not found", async () => {
      mockInstructorFindUnique.mockResolvedValue(null);

      await expect(
        createLessonTemplate({
          name: "Test",
          duration_minutes: 45,
          instructor_id: "non-existent",
        })
      ).rejects.toThrow("Instructor not found");
    });

    it("should throw NotFoundError when some chapters not found", async () => {
      mockChapterFindMany.mockResolvedValue([{ id: "chapter-1" }]); // Only one found

      await expect(
        createLessonTemplate({
          name: "Test",
          duration_minutes: 45,
          chapter_ids: ["chapter-1", "chapter-2"],
        })
      ).rejects.toThrow("Invalid chapter IDs: chapter-2");
    });
  });

  describe("updateLessonTemplate", () => {
    const updateData = {
      name: "Updated Template",
      description: "Updated description",
    };

    it("should update a lesson template", async () => {
      mockFindUnique.mockResolvedValue(mockLessonTemplate);
      mockUpdate.mockResolvedValue({
        ...mockLessonTemplate,
        ...updateData,
      });

      const result = await updateLessonTemplate("template-123", updateData);

      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "template-123" },
        })
      );
      expect(result.name).toBe("Updated Template");
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(updateLessonTemplate("", updateData)).rejects.toThrow(
        "lesson template ID is required"
      );
    });

    it("should throw NotFoundError when template not found", async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(
        updateLessonTemplate("non-existent", updateData)
      ).rejects.toThrow("Lesson template not found");
    });

    it("should validate instructor when updating instructor_id", async () => {
      mockFindUnique.mockResolvedValue(mockLessonTemplate);
      mockInstructorFindUnique.mockResolvedValue(null);

      await expect(
        updateLessonTemplate("template-123", { instructor_id: "non-existent" })
      ).rejects.toThrow("Instructor not found");
    });

    it("should validate chapters when updating chapter_ids", async () => {
      mockFindUnique.mockResolvedValue(mockLessonTemplate);
      mockChapterFindMany.mockResolvedValue([{ id: "chapter-1" }]);

      await expect(
        updateLessonTemplate("template-123", { chapter_ids: ["chapter-1", "chapter-2"] })
      ).rejects.toThrow("Invalid chapter IDs: chapter-2");
    });

    it("should disconnect instructor when instructor_id is null", async () => {
      mockFindUnique.mockResolvedValue(mockLessonTemplate);
      mockUpdate.mockResolvedValue({
        ...mockLessonTemplate,
        instructor_id: null,
        instructor: null,
      });

      await updateLessonTemplate("template-123", { instructor_id: null });

      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            instructor: { disconnect: true },
          }),
        })
      );
    });
  });

  describe("deleteLessonTemplate", () => {
    it("should soft delete a lesson template", async () => {
      mockFindUnique.mockResolvedValue(mockLessonTemplate);
      mockUpdate.mockResolvedValue({
        ...mockLessonTemplate,
        deleted_at: new Date(),
      });

      const result = await deleteLessonTemplate("template-123");

      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: "template-123" },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result).toEqual({ id: "template-123", deleted: true });
    });

    it("should throw BadRequestError when ID is not provided", async () => {
      await expect(deleteLessonTemplate("")).rejects.toThrow(
        "lesson template ID is required"
      );
    });

    it("should throw NotFoundError when template not found", async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(deleteLessonTemplate("non-existent")).rejects.toThrow(
        "Lesson template not found"
      );
    });
  });
});
