import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    contactTag: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    contactTagAssignment: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    contact: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

// ===================================    TEST FOR getAllTags FUNCTION    ======================================
describe("getAllTags", () => {
  let getAllTags: typeof import("../../../../src/services/db/fahrschule/contact-tag-service.js").getAllTags;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    getAllTags = (await import("../../../../src/services/db/fahrschule/contact-tag-service.js"))
      .getAllTags;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return all tags", async () => {
    const mockTags = [
      { id: "t1", name: "VIP", color: "#FF0000", branch: null, _count: { contacts: 5 } },
      { id: "t2", name: "Family", color: "#00FF00", branch: null, _count: { contacts: 3 } },
    ];

    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue(mockTags);

    const result = await getAllTags();

    expect(result).toHaveLength(2);
    expect(result[0].contactCount).toBe(5);
    expect(result[1].contactCount).toBe(3);
  });

  it("should filter by search term", async () => {
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue([]);

    await getAllTags({ search: "VIP" });

    const findManyCall = prisma.contactTag.findMany.mock.calls[0][0];
    expect(findManyCall.where.name.contains).toBe("VIP");
  });

  it("should filter by branch_id", async () => {
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue([]);

    await getAllTags({ branch_id: "branch-1" });

    const findManyCall = prisma.contactTag.findMany.mock.calls[0][0];
    expect(findManyCall.where.branch_id).toBe("branch-1");
  });

  it("should include deleted tags when include_deleted is true", async () => {
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue([]);

    await getAllTags({ include_deleted: true });

    const findManyCall = prisma.contactTag.findMany.mock.calls[0][0];
    expect(findManyCall.where.deleted_at).toBeUndefined();
  });
});

// ===================================    TEST FOR getTag FUNCTION    ======================================
describe("getTag", () => {
  let getTag: typeof import("../../../../src/services/db/fahrschule/contact-tag-service.js").getTag;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    getTag = (await import("../../../../src/services/db/fahrschule/contact-tag-service.js"))
      .getTag;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return a tag by ID", async () => {
    const mockTag = { id: "t1", name: "VIP", color: "#FF0000" };

    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(mockTag);

    const result = await getTag("t1");

    expect(result).toEqual(mockTag);
    expect(prisma.contactTag.findFirst).toHaveBeenCalledWith({
      where: { id: "t1", deleted_at: null },
      include: expect.any(Object),
    });
  });

  it("should throw NotFoundError when tag not found", async () => {
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(null);

    await expect(getTag("nonexistent")).rejects.toThrow(/not found/i);
  });

  it("should throw BadRequestError when id is empty", async () => {
    await expect(getTag("")).rejects.toThrow(/required/i);
  });
});

// ===================================    TEST FOR createTag FUNCTION    ======================================
describe("createTag", () => {
  let createTag: typeof import("../../../../src/services/db/fahrschule/contact-tag-service.js").createTag;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    createTag = (await import("../../../../src/services/db/fahrschule/contact-tag-service.js"))
      .createTag;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should create a tag with valid data", async () => {
    const mockTag = { id: "t1", name: "VIP", color: "#FF0000", branch: null };

    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(null);
    jest.spyOn(prisma.contactTag, "create").mockResolvedValue(mockTag);

    const result = await createTag({ name: "VIP", color: "#FF0000" });

    expect(result).toEqual(mockTag);
  });

  it("should throw BadRequestError for invalid hex color", async () => {
    await expect(createTag({ name: "VIP", color: "red" })).rejects.toThrow(/invalid|format/i);
    await expect(createTag({ name: "VIP", color: "#GGG" })).rejects.toThrow(/invalid|format/i);
  });

  it("should throw ConflictError when tag name already exists", async () => {
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue({ id: "existing", name: "VIP" });

    await expect(createTag({ name: "VIP", color: "#FF0000" })).rejects.toThrow(/exists|already/i);
  });

  it("should uppercase color value", async () => {
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(null);
    jest.spyOn(prisma.contactTag, "create").mockImplementation(async (args: any) => ({
      id: "new",
      ...args.data,
    }));

    await createTag({ name: "Test", color: "#aabbcc" });

    expect(prisma.contactTag.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        color: "#AABBCC",
      }),
      include: expect.any(Object),
    });
  });
});

// ===================================    TEST FOR updateTag FUNCTION    ======================================
describe("updateTag", () => {
  let updateTag: typeof import("../../../../src/services/db/fahrschule/contact-tag-service.js").updateTag;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    updateTag = (await import("../../../../src/services/db/fahrschule/contact-tag-service.js"))
      .updateTag;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should update tag name", async () => {
    const existingTag = { id: "t1", name: "VIP", color: "#FF0000" };
    const updatedTag = { ...existingTag, name: "Premium" };

    // checkTagExists uses findFirst
    jest.spyOn(prisma.contactTag, "findFirst")
      .mockResolvedValueOnce(existingTag) // checkTagExists
      .mockResolvedValueOnce(null); // duplicate check
    jest.spyOn(prisma.contactTag, "update").mockResolvedValue(updatedTag);

    const result = await updateTag("t1", { name: "Premium" });

    expect(result.name).toBe("Premium");
  });

  it("should update tag color", async () => {
    const existingTag = { id: "t1", name: "VIP", color: "#FF0000" };
    const updatedTag = { ...existingTag, color: "#00FF00" };

    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(existingTag);
    jest.spyOn(prisma.contactTag, "update").mockResolvedValue(updatedTag);

    const result = await updateTag("t1", { color: "#00FF00" });

    expect(result.color).toBe("#00FF00");
  });

  it("should throw NotFoundError when tag not found", async () => {
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(null);

    await expect(updateTag("nonexistent", { name: "New" })).rejects.toThrow(/not found/i);
  });

  it("should throw BadRequestError for invalid color format", async () => {
    const existingTag = { id: "t1", name: "VIP", color: "#FF0000" };
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(existingTag);

    await expect(updateTag("t1", { color: "invalid" })).rejects.toThrow(/invalid|format/i);
  });
});

// ===================================    TEST FOR deleteTag FUNCTION    ======================================
describe("deleteTag", () => {
  let deleteTag: typeof import("../../../../src/services/db/fahrschule/contact-tag-service.js").deleteTag;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    deleteTag = (await import("../../../../src/services/db/fahrschule/contact-tag-service.js"))
      .deleteTag;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should soft delete a tag", async () => {
    const existingTag = { id: "t1", name: "VIP", color: "#FF0000" };
    const deletedTag = { ...existingTag, deleted_at: new Date() };

    // checkTagExists uses findFirst
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(existingTag);

    // Mock transaction - it receives a callback and we need to execute it with a mock tx
    const mockTx = {
      contactTag: {
        update: jest.fn().mockResolvedValue(deletedTag),
      },
      contactTagAssignment: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    jest.spyOn(prisma, "$transaction").mockImplementation(async (callback: any) => {
      return callback(mockTx);
    });

    const result = await deleteTag("t1");

    expect(result.deleted_at).toBeDefined();
    expect(mockTx.contactTag.update).toHaveBeenCalledWith({
      where: { id: "t1" },
      data: { deleted_at: expect.any(Date) },
    });
  });

  it("should throw NotFoundError when tag not found", async () => {
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(null);

    await expect(deleteTag("nonexistent")).rejects.toThrow(/not found/i);
  });

  it("should also remove tag assignments", async () => {
    const existingTag = { id: "t1", name: "VIP", color: "#FF0000" };
    const deletedTag = { ...existingTag, deleted_at: new Date() };

    // checkTagExists uses findFirst
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(existingTag);

    // Mock transaction
    const mockTx = {
      contactTag: {
        update: jest.fn().mockResolvedValue(deletedTag),
      },
      contactTagAssignment: {
        deleteMany: jest.fn().mockResolvedValue({ count: 5 }),
      },
    };
    jest.spyOn(prisma, "$transaction").mockImplementation(async (callback: any) => {
      return callback(mockTx);
    });

    await deleteTag("t1");

    expect(mockTx.contactTagAssignment.deleteMany).toHaveBeenCalledWith({
      where: { tag_id: "t1" },
    });
  });
});

// ===================================    TEST FOR deleteTags FUNCTION    ======================================
describe("deleteTags", () => {
  let deleteTags: typeof import("../../../../src/services/db/fahrschule/contact-tag-service.js").deleteTags;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    deleteTags = (await import("../../../../src/services/db/fahrschule/contact-tag-service.js"))
      .deleteTags;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should throw BadRequestError when ids is empty", async () => {
    await expect(deleteTags([])).rejects.toThrow(/required|ids/i);
  });

  it("should throw NotFoundError when some tags not found", async () => {
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue([{ id: "t1" }]);

    await expect(deleteTags(["t1", "t2"])).rejects.toThrow(/not found/i);
  });

  it("should soft delete multiple tags", async () => {
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue([
      { id: "t1" },
      { id: "t2" },
    ]);
    jest.spyOn(prisma.contactTagAssignment, "deleteMany").mockResolvedValue({ count: 0 });
    jest.spyOn(prisma.contactTag, "updateMany").mockResolvedValue({ count: 2 });

    const result = await deleteTags(["t1", "t2"]);

    expect(result).toEqual({ count: 2 });
    expect(prisma.contactTag.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["t1", "t2"] } },
      data: { deleted_at: expect.any(Date) },
    });
  });
});

// ===================================    TEST FOR setContactTags FUNCTION    ======================================
describe("setContactTags", () => {
  let setContactTags: typeof import("../../../../src/services/db/fahrschule/contact-tag-service.js").setContactTags;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    setContactTags = (await import("../../../../src/services/db/fahrschule/contact-tag-service.js"))
      .setContactTags;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should set tags for a contact", async () => {
    const mockContact = { id: "c1" };
    const mockTags = [{ id: "t1" }, { id: "t2" }];

    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue(mockTags);
    jest.spyOn(prisma, "$transaction").mockImplementation(async (operations: any) => {
      return operations;
    });

    await setContactTags("c1", ["t1", "t2"]);

    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it("should throw NotFoundError when contact not found", async () => {
    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(null);

    await expect(setContactTags("nonexistent", ["t1"])).rejects.toThrow(/not found/i);
  });

  it("should throw NotFoundError when some tags not found", async () => {
    const mockContact = { id: "c1" };
    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue([{ id: "t1" }]);

    await expect(setContactTags("c1", ["t1", "t2"])).rejects.toThrow(/not found/i);
  });

  it("should allow setting empty tags array (remove all tags)", async () => {
    const mockContact = { id: "c1" };

    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);
    jest.spyOn(prisma, "$transaction").mockResolvedValue([]);

    await setContactTags("c1", []);

    expect(prisma.$transaction).toHaveBeenCalled();
  });
});

// ===================================    TEST FOR assignTagsToContact FUNCTION    ======================================
describe("assignTagsToContact", () => {
  let assignTagsToContact: typeof import("../../../../src/services/db/fahrschule/contact-tag-service.js").assignTagsToContact;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    assignTagsToContact = (await import("../../../../src/services/db/fahrschule/contact-tag-service.js"))
      .assignTagsToContact;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should assign new tags to a contact", async () => {
    const mockContact = { id: "c1" };
    const mockTags = [{ id: "t1" }, { id: "t2" }];

    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue(mockTags);
    jest.spyOn(prisma.contactTagAssignment, "findMany").mockResolvedValue([]);
    jest.spyOn(prisma.contactTagAssignment, "createMany").mockResolvedValue({ count: 2 });

    await assignTagsToContact("c1", ["t1", "t2"]);

    expect(prisma.contactTagAssignment.createMany).toHaveBeenCalled();
  });

  it("should skip already assigned tags", async () => {
    const mockContact = { id: "c1" };
    const mockTags = [{ id: "t1" }, { id: "t2" }];
    const existingAssignments = [{ tag_id: "t1" }];

    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue(mockTags);
    jest.spyOn(prisma.contactTagAssignment, "findMany").mockResolvedValue(existingAssignments);
    jest.spyOn(prisma.contactTagAssignment, "createMany").mockResolvedValue({ count: 1 });

    await assignTagsToContact("c1", ["t1", "t2"]);

    // Should only create assignment for t2
    const createCall = prisma.contactTagAssignment.createMany.mock.calls[0][0];
    expect(createCall.data).toHaveLength(1);
    expect(createCall.data[0].tag_id).toBe("t2");
  });
});

// ===================================    TEST FOR createPredefinedTags FUNCTION    ======================================
describe("createPredefinedTags", () => {
  let createPredefinedTags: typeof import("../../../../src/services/db/fahrschule/contact-tag-service.js").createPredefinedTags;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    createPredefinedTags = (await import("../../../../src/services/db/fahrschule/contact-tag-service.js"))
      .createPredefinedTags;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should create predefined tags that don't exist", async () => {
    // Simulate no existing tags
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(null);
    jest.spyOn(prisma.contactTag, "create").mockImplementation(async (args: any) => ({
      id: `tag-${args.data.name}`,
      ...args.data,
    }));

    const result = await createPredefinedTags();

    expect(result.length).toBeGreaterThan(0);
    expect(prisma.contactTag.create).toHaveBeenCalled();
  });

  it("should skip predefined tags that already exist", async () => {
    // Simulate all tags already exist
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue({ id: "existing" });

    const result = await createPredefinedTags();

    expect(result).toEqual([]);
    expect(prisma.contactTag.create).not.toHaveBeenCalled();
  });

  it("should create predefined tags with branch_id if provided", async () => {
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(null);
    jest.spyOn(prisma.contactTag, "create").mockImplementation(async (args: any) => ({
      id: `tag-${args.data.name}`,
      ...args.data,
    }));

    await createPredefinedTags("branch-1");

    const createCalls = prisma.contactTag.create.mock.calls;
    createCalls.forEach((call: any) => {
      expect(call[0].data.branch_id).toBe("branch-1");
    });
  });
});

// ===================================    TEST FOR isValidHexColor HELPER    ======================================
describe("isValidHexColor helper (via createTag)", () => {
  let createTag: typeof import("../../../../src/services/db/fahrschule/contact-tag-service.js").createTag;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    createTag = (await import("../../../../src/services/db/fahrschule/contact-tag-service.js"))
      .createTag;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Set up default mock for successful tag creation
    jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(null);
    jest.spyOn(prisma.contactTag, "create").mockImplementation(async (args: any) => ({
      id: "new-tag",
      ...args.data,
    }));
  });

  it("should accept valid 6-digit hex colors", async () => {
    const validColors = ["#FF0000", "#00FF00", "#0000FF", "#FFFFFF", "#000000", "#123ABC"];

    for (const color of validColors) {
      // Reset mocks for each iteration
      jest.clearAllMocks();
      jest.spyOn(prisma.contactTag, "findFirst").mockResolvedValue(null);
      jest.spyOn(prisma.contactTag, "create").mockResolvedValue({ id: "new", name: `Test-${color}`, color: color.toUpperCase() });

      // Valid colors should not throw a format error
      const result = await createTag({ name: `Test-${color}`, color });
      expect(result.color).toBe(color.toUpperCase());
    }
  });

  it("should reject invalid hex colors", async () => {
    const invalidColors = ["red", "#GGG", "FF0000", "#FF00", "#FF00000", "rgb(255,0,0)"];

    for (const color of invalidColors) {
      await expect(createTag({ name: "Test", color })).rejects.toThrow(/invalid|format/i);
    }
  });
});
