import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  websiteCarouselSlide: {
    findMany: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  $transaction: jest.fn() as jest.Mock<any>,
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock appError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Import service after mocking
const {
  getActiveSlides,
  getAllSlides,
  getSlide,
  createSlide,
  updateSlide,
  deleteSlide,
  reorderSlides,
} = await import("../../../../../src/services/db/fahrschule/website-carousel-service.js");

describe("Website Carousel Service", () => {
  const mockImage = { id: "img-1", url: "https://example.com/image.jpg", original_name: "slide.jpg" };

  const mockSlide = {
    id: "slide-1",
    language: "de",
    title: "Willkommen",
    subtitle: "Ihre Fahrschule",
    image_id: "img-1",
    image: mockImage,
    sort_order: 0,
    is_active: true,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============================================================
  // getActiveSlides
  // ============================================================

  describe("getActiveSlides", () => {
    it("should return active slides for a given language", async () => {
      const slides = [mockSlide, { ...mockSlide, id: "slide-2", title: "Slide 2", sort_order: 1 }];
      mockPrisma.websiteCarouselSlide.findMany.mockResolvedValue(slides);

      const result = await getActiveSlides("de");

      expect(mockPrisma.websiteCarouselSlide.findMany).toHaveBeenCalledWith({
        where: { language: "de", is_active: true, deleted_at: null },
        include: {
          image: { select: { id: true, url: true, original_name: true } },
        },
        orderBy: { sort_order: "asc" },
      });
      expect(result).toEqual(slides);
      expect(result).toHaveLength(2);
    });

    it("should return empty array when no active slides exist", async () => {
      mockPrisma.websiteCarouselSlide.findMany.mockResolvedValue([]);

      const result = await getActiveSlides("en");

      expect(result).toEqual([]);
    });

    it("should filter by language", async () => {
      mockPrisma.websiteCarouselSlide.findMany.mockResolvedValue([]);

      await getActiveSlides("en");

      expect(mockPrisma.websiteCarouselSlide.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ language: "en" }),
        })
      );
    });
  });

  // ============================================================
  // getAllSlides
  // ============================================================

  describe("getAllSlides", () => {
    it("should return all non-deleted slides", async () => {
      const slides = [mockSlide];
      mockPrisma.websiteCarouselSlide.findMany.mockResolvedValue(slides);

      const result = await getAllSlides();

      expect(mockPrisma.websiteCarouselSlide.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: {
          image: { select: { id: true, url: true, original_name: true } },
        },
        orderBy: [{ language: "asc" }, { sort_order: "asc" }],
      });
      expect(result).toEqual(slides);
    });

    it("should filter by language when provided", async () => {
      mockPrisma.websiteCarouselSlide.findMany.mockResolvedValue([]);

      await getAllSlides("de");

      expect(mockPrisma.websiteCarouselSlide.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null, language: "de" },
        })
      );
    });

    it("should not filter by language when not provided", async () => {
      mockPrisma.websiteCarouselSlide.findMany.mockResolvedValue([]);

      await getAllSlides();

      expect(mockPrisma.websiteCarouselSlide.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
        })
      );
    });

    it("should return empty array when no slides exist", async () => {
      mockPrisma.websiteCarouselSlide.findMany.mockResolvedValue([]);

      const result = await getAllSlides();

      expect(result).toEqual([]);
    });
  });

  // ============================================================
  // getSlide
  // ============================================================

  describe("getSlide", () => {
    it("should return a slide by ID", async () => {
      mockPrisma.websiteCarouselSlide.findFirst.mockResolvedValue(mockSlide);

      const result = await getSlide("slide-1");

      expect(mockPrisma.websiteCarouselSlide.findFirst).toHaveBeenCalledWith({
        where: { id: "slide-1", deleted_at: null },
        include: {
          image: { select: { id: true, url: true, original_name: true } },
        },
      });
      expect(result).toEqual(mockSlide);
    });

    it("should throw NotFoundError when slide does not exist", async () => {
      mockPrisma.websiteCarouselSlide.findFirst.mockResolvedValue(null);

      await expect(getSlide("nonexistent")).rejects.toThrow("Carousel slide not found");
    });

    it("should not return soft-deleted slides", async () => {
      mockPrisma.websiteCarouselSlide.findFirst.mockResolvedValue(null);

      await expect(getSlide("deleted-slide")).rejects.toThrow("Carousel slide not found");
      expect(mockPrisma.websiteCarouselSlide.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deleted_at: null }),
        })
      );
    });
  });

  // ============================================================
  // createSlide
  // ============================================================

  describe("createSlide", () => {
    it("should create a slide with all fields", async () => {
      const input = {
        language: "de",
        title: "Neue Folie",
        subtitle: "Untertitel",
        image_id: "img-1",
        sort_order: 5,
        is_active: true,
      };
      mockPrisma.websiteCarouselSlide.create.mockResolvedValue({ ...mockSlide, ...input });

      const result = await createSlide(input);

      expect(mockPrisma.websiteCarouselSlide.create).toHaveBeenCalledWith({
        data: {
          language: "de",
          title: "Neue Folie",
          subtitle: "Untertitel",
          image_id: "img-1",
          sort_order: 5,
          is_active: true,
        },
        include: {
          image: { select: { id: true, url: true, original_name: true } },
        },
      });
      expect(result.title).toBe("Neue Folie");
    });

    it("should use default values for optional fields", async () => {
      const input = {
        language: "de",
        title: "Minimal Slide",
        image_id: "img-1",
      };
      mockPrisma.websiteCarouselSlide.create.mockResolvedValue({
        ...mockSlide,
        ...input,
        subtitle: null,
        sort_order: 0,
        is_active: true,
      });

      await createSlide(input);

      expect(mockPrisma.websiteCarouselSlide.create).toHaveBeenCalledWith({
        data: {
          language: "de",
          title: "Minimal Slide",
          subtitle: null,
          image_id: "img-1",
          sort_order: 0,
          is_active: true,
        },
        include: expect.any(Object),
      });
    });

    it("should handle null subtitle explicitly", async () => {
      const input = {
        language: "en",
        title: "No Subtitle",
        subtitle: null,
        image_id: "img-2",
      };
      mockPrisma.websiteCarouselSlide.create.mockResolvedValue({ ...mockSlide, ...input });

      await createSlide(input);

      expect(mockPrisma.websiteCarouselSlide.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ subtitle: null }),
        })
      );
    });

    it("should create an inactive slide when is_active is false", async () => {
      const input = {
        language: "de",
        title: "Draft Slide",
        image_id: "img-1",
        is_active: false,
      };
      mockPrisma.websiteCarouselSlide.create.mockResolvedValue({ ...mockSlide, ...input });

      await createSlide(input);

      expect(mockPrisma.websiteCarouselSlide.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ is_active: false }),
        })
      );
    });
  });

  // ============================================================
  // updateSlide
  // ============================================================

  describe("updateSlide", () => {
    it("should update a slide", async () => {
      mockPrisma.websiteCarouselSlide.findFirst.mockResolvedValue(mockSlide);
      mockPrisma.websiteCarouselSlide.update.mockResolvedValue({
        ...mockSlide,
        title: "Updated Title",
      });

      const result = await updateSlide("slide-1", { title: "Updated Title" });

      expect(mockPrisma.websiteCarouselSlide.findFirst).toHaveBeenCalledWith({
        where: { id: "slide-1", deleted_at: null },
      });
      expect(mockPrisma.websiteCarouselSlide.update).toHaveBeenCalledWith({
        where: { id: "slide-1" },
        data: { title: "Updated Title" },
        include: {
          image: { select: { id: true, url: true, original_name: true } },
        },
      });
      expect(result.title).toBe("Updated Title");
    });

    it("should throw NotFoundError when updating a nonexistent slide", async () => {
      mockPrisma.websiteCarouselSlide.findFirst.mockResolvedValue(null);

      await expect(updateSlide("nonexistent", { title: "New" })).rejects.toThrow(
        "Carousel slide not found"
      );
      expect(mockPrisma.websiteCarouselSlide.update).not.toHaveBeenCalled();
    });

    it("should update multiple fields at once", async () => {
      mockPrisma.websiteCarouselSlide.findFirst.mockResolvedValue(mockSlide);
      const updateData = { title: "New Title", subtitle: "New Subtitle", is_active: false };
      mockPrisma.websiteCarouselSlide.update.mockResolvedValue({ ...mockSlide, ...updateData });

      const result = await updateSlide("slide-1", updateData);

      expect(mockPrisma.websiteCarouselSlide.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: updateData,
        })
      );
      expect(result.title).toBe("New Title");
      expect(result.is_active).toBe(false);
    });
  });

  // ============================================================
  // deleteSlide
  // ============================================================

  describe("deleteSlide", () => {
    it("should soft delete a slide", async () => {
      mockPrisma.websiteCarouselSlide.findFirst.mockResolvedValue(mockSlide);
      mockPrisma.websiteCarouselSlide.update.mockResolvedValue({
        ...mockSlide,
        deleted_at: new Date(),
      });

      const result = await deleteSlide("slide-1");

      expect(mockPrisma.websiteCarouselSlide.findFirst).toHaveBeenCalledWith({
        where: { id: "slide-1", deleted_at: null },
      });
      expect(mockPrisma.websiteCarouselSlide.update).toHaveBeenCalledWith({
        where: { id: "slide-1" },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result.deleted_at).not.toBeNull();
    });

    it("should throw NotFoundError when deleting a nonexistent slide", async () => {
      mockPrisma.websiteCarouselSlide.findFirst.mockResolvedValue(null);

      await expect(deleteSlide("nonexistent")).rejects.toThrow("Carousel slide not found");
      expect(mockPrisma.websiteCarouselSlide.update).not.toHaveBeenCalled();
    });

    it("should throw NotFoundError when deleting an already deleted slide", async () => {
      mockPrisma.websiteCarouselSlide.findFirst.mockResolvedValue(null);

      await expect(deleteSlide("already-deleted")).rejects.toThrow("Carousel slide not found");
    });
  });

  // ============================================================
  // reorderSlides
  // ============================================================

  describe("reorderSlides", () => {
    it("should reorder slides by updating sort_order", async () => {
      const ids = ["slide-3", "slide-1", "slide-2"];
      const mockUpdates = ids.map((id, index) => ({ id, sort_order: index }));
      mockPrisma.$transaction.mockResolvedValue(mockUpdates);

      await reorderSlides(ids);

      expect(mockPrisma.$transaction).toHaveBeenCalledWith([
        expect.any(Object), // Prisma update promise for slide-3 -> sort_order 0
        expect.any(Object), // Prisma update promise for slide-1 -> sort_order 1
        expect.any(Object), // Prisma update promise for slide-2 -> sort_order 2
      ]);
    });

    it("should handle empty array", async () => {
      mockPrisma.$transaction.mockResolvedValue([]);

      await reorderSlides([]);

      expect(mockPrisma.$transaction).toHaveBeenCalledWith([]);
    });

    it("should handle single slide", async () => {
      mockPrisma.$transaction.mockResolvedValue([{ id: "slide-1", sort_order: 0 }]);

      await reorderSlides(["slide-1"]);

      expect(mockPrisma.$transaction).toHaveBeenCalledWith([expect.any(Object)]);
    });

    it("should assign sequential sort_order values starting from 0", async () => {
      const ids = ["a", "b", "c"];
      // The function creates Prisma promises, so we verify by checking
      // that the update calls are made with correct sort_order
      mockPrisma.websiteCarouselSlide.update.mockImplementation((args: any) => {
        return Promise.resolve({ id: args.where.id, sort_order: args.data.sort_order });
      });
      mockPrisma.$transaction.mockImplementation(async (updates: any[]) => {
        return Promise.all(updates);
      });

      await reorderSlides(ids);

      expect(mockPrisma.websiteCarouselSlide.update).toHaveBeenCalledWith({
        where: { id: "a" },
        data: { sort_order: 0 },
      });
      expect(mockPrisma.websiteCarouselSlide.update).toHaveBeenCalledWith({
        where: { id: "b" },
        data: { sort_order: 1 },
      });
      expect(mockPrisma.websiteCarouselSlide.update).toHaveBeenCalledWith({
        where: { id: "c" },
        data: { sort_order: 2 },
      });
    });
  });
});
