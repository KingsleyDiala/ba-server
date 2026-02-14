import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  contactTag: {
    findFirst: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    updateMany: jest.fn() as jest.Mock<any>,
  },
  contactTagAssignment: {
    findMany: jest.fn() as jest.Mock<any>,
    createMany: jest.fn() as jest.Mock<any>,
    deleteMany: jest.fn() as jest.Mock<any>,
  },
  contact: {
    findFirst: jest.fn() as jest.Mock<any>,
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
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  ConflictError: class ConflictError extends Error {
    statusCode = 409;
    constructor(message: string) {
      super(message);
      this.name = "ConflictError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      idRequired: (entity: string) => `${entity} ID is required`,
      idsRequired: (entity: string) => `${entity} IDs are required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
      alreadyExists: (entity: string) => `${entity} already exists`,
      invalidFormat: (field: string) => `Invalid ${field} format`,
    },
  },
}));

// Mock branch check
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/branches.js", () => ({
  __esModule: true,
  checkBranchExist: jest.fn().mockResolvedValue(true),
}));

// Mock include objects
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/include-objects.js", () => ({
  __esModule: true,
  contactTagInclude: { branch: true },
}));

// Import error classes and service functions
const { BadRequestError, NotFoundError, ConflictError } = await import(
  "../../../../../src/middleware/appError.js"
);

const {
  getAllTags,
  getTag,
  createTag,
  updateTag,
  deleteTag,
  deleteTags,
  checkTagExists,
  assignTagsToContact,
  removeTagsFromContact,
  setContactTags,
  createPredefinedTags,
} = await import("../../../../../src/services/db/fahrschule/contact-tag-service.js");

describe("Contact Tag Service Tests", () => {
  const mockTag = {
    id: "tag-1",
    name: "VIP",
    color: "#9C27B0",
    branch_id: null,
    branch: null,
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Setup $transaction to execute the callback
    mockPrisma.$transaction.mockImplementation(async (callbackOrOperations: any) => {
      if (typeof callbackOrOperations === "function") {
        return callbackOrOperations({
          contactTag: mockPrisma.contactTag,
          contactTagAssignment: mockPrisma.contactTagAssignment,
        });
      }
      // Array of operations
      return Promise.all(callbackOrOperations);
    });
  });

  describe("getAllTags", () => {
    it("should return all tags with contact counts", async () => {
      const tags = [
        { ...mockTag, _count: { contacts: 5 } },
        { ...mockTag, id: "tag-2", name: "Familie", _count: { contacts: 10 } },
      ];
      mockPrisma.contactTag.findMany.mockResolvedValue(tags);

      const result = await getAllTags();

      expect(result).toHaveLength(2);
      expect(result[0].contactCount).toBe(5);
      expect(result[1].contactCount).toBe(10);
    });

    it("should filter by search term", async () => {
      mockPrisma.contactTag.findMany.mockResolvedValue([]);

      await getAllTags({ search: "VIP" });

      expect(mockPrisma.contactTag.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            name: { contains: "VIP", mode: "insensitive" },
          }),
        })
      );
    });

    it("should filter by branch_id", async () => {
      mockPrisma.contactTag.findMany.mockResolvedValue([]);

      await getAllTags({ branch_id: "branch-1" });

      expect(mockPrisma.contactTag.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            branch_id: "branch-1",
          }),
        })
      );
    });
  });

  describe("getTag", () => {
    it("should return a single tag by ID", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(mockTag);

      const result = await getTag("tag-1");

      expect(result).toEqual(mockTag);
    });

    it("should throw BadRequestError when ID is empty", async () => {
      await expect(getTag("")).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError when tag not found", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(null);

      await expect(getTag("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("createTag", () => {
    it("should create a tag with valid hex color", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(null); // No duplicate
      mockPrisma.contactTag.create.mockResolvedValue(mockTag);

      const result = await createTag({ name: "VIP", color: "#9C27B0" });

      expect(mockPrisma.contactTag.create).toHaveBeenCalledWith({
        data: {
          name: "VIP",
          color: "#9C27B0",
          branch_id: undefined,
        },
        include: { branch: true },
      });
      expect(result).toEqual(mockTag);
    });

    it("should throw BadRequestError for invalid color format", async () => {
      await expect(createTag({ name: "Test", color: "red" })).rejects.toThrow(BadRequestError);
      await expect(createTag({ name: "Test", color: "#GGG" })).rejects.toThrow(BadRequestError);
      await expect(createTag({ name: "Test", color: "9C27B0" })).rejects.toThrow(BadRequestError);
    });

    it("should throw ConflictError when tag name already exists", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(mockTag);

      await expect(createTag({ name: "VIP", color: "#FF0000" })).rejects.toThrow(ConflictError);
    });
  });

  describe("updateTag", () => {
    beforeEach(() => {
      mockPrisma.contactTag.findFirst
        .mockResolvedValueOnce(mockTag) // checkTagExists
        .mockResolvedValueOnce(null); // duplicate check
      mockPrisma.contactTag.update.mockResolvedValue({ ...mockTag, name: "Updated" });
    });

    it("should update a tag", async () => {
      const result = await updateTag("tag-1", { name: "Updated" });

      expect(mockPrisma.contactTag.update).toHaveBeenCalledWith({
        where: { id: "tag-1" },
        data: { name: "Updated" },
        include: { branch: true },
      });
      expect(result.name).toBe("Updated");
    });

    it("should throw BadRequestError for invalid color format", async () => {
      await expect(updateTag("tag-1", { color: "invalid" })).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError when tag not found", async () => {
      mockPrisma.contactTag.findFirst.mockReset();
      mockPrisma.contactTag.findFirst.mockResolvedValue(null);

      await expect(updateTag("nonexistent", { name: "Test" })).rejects.toThrow(NotFoundError);
    });

    it("should throw ConflictError when new name already exists", async () => {
      mockPrisma.contactTag.findFirst.mockReset();
      mockPrisma.contactTag.findFirst
        .mockResolvedValueOnce(mockTag) // exists
        .mockResolvedValueOnce({ id: "other-tag" }); // duplicate

      await expect(updateTag("tag-1", { name: "Duplicate" })).rejects.toThrow(ConflictError);
    });
  });

  describe("deleteTag", () => {
    it("should soft delete a tag and remove assignments", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(mockTag);
      mockPrisma.contactTag.update.mockResolvedValue({ ...mockTag, deleted_at: new Date() });
      mockPrisma.contactTagAssignment.deleteMany.mockResolvedValue({ count: 5 });

      const result = await deleteTag("tag-1");

      expect(result.deleted_at).toBeDefined();
    });

    it("should throw NotFoundError when tag not found", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(null);

      await expect(deleteTag("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("deleteTags", () => {
    it("should soft delete multiple tags", async () => {
      mockPrisma.contactTag.findMany.mockResolvedValue([mockTag, { ...mockTag, id: "tag-2" }]);
      mockPrisma.contactTagAssignment.deleteMany.mockResolvedValue({ count: 10 });
      mockPrisma.contactTag.updateMany.mockResolvedValue({ count: 2 });

      const result = await deleteTags(["tag-1", "tag-2"]);

      expect(mockPrisma.contactTagAssignment.deleteMany).toHaveBeenCalledWith({
        where: { tag_id: { in: ["tag-1", "tag-2"] } },
      });
      expect(result.count).toBe(2);
    });

    it("should throw BadRequestError when IDs array is empty", async () => {
      await expect(deleteTags([])).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError for invalid IDs", async () => {
      mockPrisma.contactTag.findMany.mockResolvedValue([mockTag]); // Only 1 found

      await expect(deleteTags(["tag-1", "invalid"])).rejects.toThrow(NotFoundError);
    });
  });

  describe("checkTagExists", () => {
    it("should return true when tag exists", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(mockTag);

      const result = await checkTagExists("tag-1");

      expect(result).toBe(true);
    });

    it("should return false when tag not found", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(null);

      const result = await checkTagExists("nonexistent");

      expect(result).toBe(false);
    });
  });

  describe("assignTagsToContact", () => {
    it("should assign tags to a contact", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue({ id: "contact-1" });
      mockPrisma.contactTag.findMany.mockResolvedValue([mockTag]);
      mockPrisma.contactTagAssignment.findMany.mockResolvedValue([]); // No existing
      mockPrisma.contactTagAssignment.createMany.mockResolvedValue({ count: 1 });

      await assignTagsToContact("contact-1", ["tag-1"]);

      expect(mockPrisma.contactTagAssignment.createMany).toHaveBeenCalledWith({
        data: [{ contact_id: "contact-1", tag_id: "tag-1" }],
        skipDuplicates: true,
      });
    });

    it("should skip already assigned tags", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue({ id: "contact-1" });
      mockPrisma.contactTag.findMany.mockResolvedValue([mockTag]);
      mockPrisma.contactTagAssignment.findMany.mockResolvedValue([{ tag_id: "tag-1" }]);

      await assignTagsToContact("contact-1", ["tag-1"]);

      expect(mockPrisma.contactTagAssignment.createMany).not.toHaveBeenCalled();
    });

    it("should throw NotFoundError when contact not found", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(null);

      await expect(assignTagsToContact("invalid", ["tag-1"])).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError when tags not found", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue({ id: "contact-1" });
      mockPrisma.contactTag.findMany.mockResolvedValue([]); // None found

      await expect(assignTagsToContact("contact-1", ["invalid"])).rejects.toThrow(NotFoundError);
    });
  });

  describe("removeTagsFromContact", () => {
    it("should remove tags from a contact", async () => {
      mockPrisma.contactTagAssignment.deleteMany.mockResolvedValue({ count: 2 });

      await removeTagsFromContact("contact-1", ["tag-1", "tag-2"]);

      expect(mockPrisma.contactTagAssignment.deleteMany).toHaveBeenCalledWith({
        where: {
          contact_id: "contact-1",
          tag_id: { in: ["tag-1", "tag-2"] },
        },
      });
    });
  });

  describe("setContactTags", () => {
    it("should replace all tags for a contact", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue({ id: "contact-1" });
      mockPrisma.contactTag.findMany.mockResolvedValue([mockTag]);
      mockPrisma.contactTagAssignment.deleteMany.mockResolvedValue({ count: 3 });
      mockPrisma.contactTagAssignment.createMany.mockResolvedValue({ count: 1 });

      await setContactTags("contact-1", ["tag-1"]);

      // Transaction should be called
      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should throw NotFoundError when contact not found", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(null);

      await expect(setContactTags("invalid", ["tag-1"])).rejects.toThrow(NotFoundError);
    });
  });

  describe("createPredefinedTags", () => {
    it("should create predefined tags if they do not exist", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(null); // None exist
      mockPrisma.contactTag.create.mockResolvedValue(mockTag);

      const result = await createPredefinedTags();

      // Should create 6 predefined tags
      expect(mockPrisma.contactTag.create).toHaveBeenCalledTimes(6);
      expect(result).toHaveLength(6);
    });

    it("should skip existing predefined tags", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(mockTag); // All exist

      const result = await createPredefinedTags();

      expect(mockPrisma.contactTag.create).not.toHaveBeenCalled();
      expect(result).toHaveLength(0);
    });

    it("should create predefined tags for a specific branch", async () => {
      mockPrisma.contactTag.findFirst.mockResolvedValue(null);
      mockPrisma.contactTag.create.mockResolvedValue(mockTag);

      await createPredefinedTags("branch-1");

      expect(mockPrisma.contactTag.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            branch_id: "branch-1",
          }),
        })
      );
    });
  });
});
