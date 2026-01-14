import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { ContactEmailLabel, ContactPhoneLabel, ContactEntityType, GuardianRelationType } from "@prisma/client";

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    contact: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
    contactEmail: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      updateMany: jest.fn(),
    },
    contactPhone: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      updateMany: jest.fn(),
    },
    contactTag: {
      findMany: jest.fn(),
    },
    contactTagAssignment: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    contactEntityLink: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    contactGuardianLink: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    student: {
      findFirst: jest.fn(),
    },
    drivingInstructor: {
      findFirst: jest.fn(),
    },
    benefactor: {
      findFirst: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

// Mock branch check function
jest.unstable_mockModule("../../../../src/services/db/fahrschule/branches.js", () => ({
  checkBranchExist: jest.fn().mockResolvedValue(true),
}));

// ===================================    TEST FOR getAllContacts FUNCTION    ======================================
describe("getAllContacts", () => {
  let getAllContacts: typeof import("../../../../src/services/db/fahrschule/contact-service.js").getAllContacts;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    getAllContacts = (await import("../../../../src/services/db/fahrschule/contact-service.js"))
      .getAllContacts;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return paginated contacts with default parameters", async () => {
    const mockContacts = [
      { id: "c1", first_name: "John", last_name: "Doe", emails: [], phones: [], tags: [] },
      { id: "c2", first_name: "Jane", last_name: "Smith", emails: [], phones: [], tags: [] },
    ];

    jest.spyOn(prisma.contact, "findMany").mockResolvedValue(mockContacts);
    jest.spyOn(prisma.contact, "count").mockResolvedValue(2);

    const result = await getAllContacts({});

    expect(result.data).toEqual(mockContacts);
    expect(result.pagination.total).toBe(2);
    expect(prisma.contact.findMany).toHaveBeenCalled();
  });

  it("should filter by search term across name and email", async () => {
    jest.spyOn(prisma.contact, "findMany").mockResolvedValue([]);
    jest.spyOn(prisma.contact, "count").mockResolvedValue(0);

    await getAllContacts({ filters: { search: "john" } });

    const findManyCall = prisma.contact.findMany.mock.calls[0][0];
    // Service uses where.OR for search
    expect(findManyCall.where.OR).toBeDefined();
    expect(findManyCall.where.OR.some((condition: any) => condition.first_name)).toBe(true);
  });

  it("should filter by tag IDs", async () => {
    jest.spyOn(prisma.contact, "findMany").mockResolvedValue([]);
    jest.spyOn(prisma.contact, "count").mockResolvedValue(0);

    await getAllContacts({ filters: { tag_ids: ["tag1", "tag2"] } });

    const findManyCall = prisma.contact.findMany.mock.calls[0][0];
    expect(findManyCall.where.tags).toBeDefined();
    expect(findManyCall.where.tags.some.tag_id.in).toEqual(["tag1", "tag2"]);
  });

  it("should filter favorites only when specified", async () => {
    jest.spyOn(prisma.contact, "findMany").mockResolvedValue([]);
    jest.spyOn(prisma.contact, "count").mockResolvedValue(0);

    await getAllContacts({ filters: { is_favorite: true } });

    const findManyCall = prisma.contact.findMany.mock.calls[0][0];
    expect(findManyCall.where.is_favorite).toBe(true);
  });

  it("should filter by first letter when specified", async () => {
    jest.spyOn(prisma.contact, "findMany").mockResolvedValue([]);
    jest.spyOn(prisma.contact, "count").mockResolvedValue(0);

    await getAllContacts({ filters: { letter: "A" } });

    const findManyCall = prisma.contact.findMany.mock.calls[0][0];
    expect(findManyCall.where.last_name.startsWith).toBe("A");
  });

  it("should include archived contacts when includeArchived is true", async () => {
    jest.spyOn(prisma.contact, "findMany").mockResolvedValue([]);
    jest.spyOn(prisma.contact, "count").mockResolvedValue(0);

    await getAllContacts({ filters: { include_archived: true } });

    const findManyCall = prisma.contact.findMany.mock.calls[0][0];
    // deleted_at should not be in where clause when includeArchived is true
    expect(findManyCall.where.deleted_at).toBeUndefined();
  });
});

// ===================================    TEST FOR getContact FUNCTION    ======================================
describe("getContact", () => {
  let getContact: typeof import("../../../../src/services/db/fahrschule/contact-service.js").getContact;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    getContact = (await import("../../../../src/services/db/fahrschule/contact-service.js"))
      .getContact;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return contact when found", async () => {
    const mockContact = {
      id: "c1",
      first_name: "John",
      last_name: "Doe",
      emails: [],
      phones: [],
      tags: [],
      entity_links: [],
      guardian_of: [],
    };

    // Service uses findFirst
    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);

    const result = await getContact("c1");

    expect(result).toEqual(mockContact);
    expect(prisma.contact.findFirst).toHaveBeenCalledWith({
      where: { id: "c1", deleted_at: null },
      include: expect.any(Object),
    });
  });

  it("should throw NotFoundError when contact not found", async () => {
    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(null);

    await expect(getContact("nonexistent")).rejects.toThrow(/not found/i);
  });
});

// ===================================    TEST FOR createContact FUNCTION    ======================================
describe("createContact", () => {
  let createContact: typeof import("../../../../src/services/db/fahrschule/contact-service.js").createContact;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    createContact = (await import("../../../../src/services/db/fahrschule/contact-service.js"))
      .createContact;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should create contact with emails and phones", async () => {
    const inputData = {
      first_name: "John",
      last_name: "Doe",
      emails: [
        { email: "john@example.com", label: ContactEmailLabel.PRIMARY, is_primary: true },
      ],
      phones: [
        { phone: "+49123456789", label: ContactPhoneLabel.MOBILE, is_primary: true },
      ],
    };

    const mockCreatedContact = {
      id: "new-id",
      first_name: "John",
      last_name: "Doe",
      emails: [{ id: "email-1", contact_id: "new-id", email: "john@example.com" }],
      phones: [{ id: "phone-1", contact_id: "new-id", phone: "+49123456789" }],
      tags: [],
      entity_links: [],
      guardian_of: [],
    };

    // createContact uses prisma.contact.create directly (not $transaction)
    jest.spyOn(prisma.contact, "create").mockResolvedValue(mockCreatedContact);

    const result = await createContact(inputData);

    expect(result).toEqual(mockCreatedContact);
    expect(prisma.contact.create).toHaveBeenCalled();
  });

  it("should validate tags if provided", async () => {
    const inputData = {
      first_name: "John",
      last_name: "Doe",
      tag_ids: ["t1", "t2"],
    };

    // Tags validation - return only one tag (not both)
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue([{ id: "t1" }]);

    await expect(createContact(inputData)).rejects.toThrow(/not found/i);
  });
});

// ===================================    TEST FOR deleteContacts FUNCTION    ======================================
describe("deleteContacts", () => {
  let deleteContacts: typeof import("../../../../src/services/db/fahrschule/contact-service.js").deleteContacts;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    deleteContacts = (await import("../../../../src/services/db/fahrschule/contact-service.js"))
      .deleteContacts;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should throw BadRequestError when ids is empty", async () => {
    await expect(deleteContacts([])).rejects.toThrow(/required|ids/i);
  });

  it("should throw NotFoundError when some contacts not found", async () => {
    jest.spyOn(prisma.contact, "findMany").mockResolvedValue([{ id: "c1" }]);

    await expect(deleteContacts(["c1", "c2"])).rejects.toThrow(/not found/i);
  });

  it("should soft delete contacts and return batch payload", async () => {
    jest.spyOn(prisma.contact, "findMany").mockResolvedValue([
      { id: "c1" },
      { id: "c2" },
    ]);
    jest.spyOn(prisma.contact, "updateMany").mockResolvedValue({ count: 2 });

    // deleteContacts returns Prisma.BatchPayload, not boolean
    const result = await deleteContacts(["c1", "c2"]);

    expect(result).toEqual({ count: 2 });
    expect(prisma.contact.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["c1", "c2"] } },
      data: { deleted_at: expect.any(Date) },
    });
  });
});

// ===================================    TEST FOR toggleFavorite FUNCTION    ======================================
describe("toggleFavorite", () => {
  let toggleFavorite: typeof import("../../../../src/services/db/fahrschule/contact-service.js").toggleFavorite;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    toggleFavorite = (await import("../../../../src/services/db/fahrschule/contact-service.js"))
      .toggleFavorite;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should toggle favorite from false to true", async () => {
    const mockContact = { id: "c1", is_favorite: false };
    const updatedContact = { ...mockContact, is_favorite: true };

    // toggleFavorite uses findFirst then update
    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);
    jest.spyOn(prisma.contact, "update").mockResolvedValue(updatedContact);

    const result = await toggleFavorite("c1");

    expect(result.is_favorite).toBe(true);
  });

  it("should toggle favorite from true to false", async () => {
    const mockContact = { id: "c1", is_favorite: true };
    const updatedContact = { ...mockContact, is_favorite: false };

    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);
    jest.spyOn(prisma.contact, "update").mockResolvedValue(updatedContact);

    const result = await toggleFavorite("c1");

    expect(result.is_favorite).toBe(false);
  });

  it("should throw NotFoundError when contact not found", async () => {
    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(null);

    await expect(toggleFavorite("nonexistent")).rejects.toThrow(/not found/i);
  });
});

// ===================================    TEST FOR addEntityLink FUNCTION    ======================================
describe("addEntityLink", () => {
  let addEntityLink: typeof import("../../../../src/services/db/fahrschule/contact-service.js").addEntityLink;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    addEntityLink = (await import("../../../../src/services/db/fahrschule/contact-service.js"))
      .addEntityLink;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should create entity link for valid student and return updated contact", async () => {
    const mockContact = { id: "c1", first_name: "John" };

    // checkContactExists uses findFirst
    jest.spyOn(prisma.contact, "findFirst")
      .mockResolvedValueOnce(mockContact) // checkContactExists
      .mockResolvedValueOnce(mockContact); // getContact return
    jest.spyOn(prisma.contactEntityLink, "findFirst").mockResolvedValue(null);
    jest.spyOn(prisma.student, "findFirst").mockResolvedValue({ id: "s1" });
    jest.spyOn(prisma.contactEntityLink, "create").mockResolvedValue({ id: "link1" });

    const result = await addEntityLink("c1", {
      entity_type: ContactEntityType.STUDENT,
      entity_id: "s1",
      relationship: "Emergency Contact",
    });

    // Returns the updated contact, not the link
    expect(result.id).toBe("c1");
  });

  it("should throw error when entity does not exist", async () => {
    const mockContact = { id: "c1", first_name: "John" };

    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);
    jest.spyOn(prisma.contactEntityLink, "findFirst").mockResolvedValue(null);
    jest.spyOn(prisma.student, "findFirst").mockResolvedValue(null);

    await expect(
      addEntityLink("c1", {
        entity_type: ContactEntityType.STUDENT,
        entity_id: "nonexistent",
      })
    ).rejects.toThrow(/not found/i);
  });

  it("should throw conflict error when link already exists", async () => {
    const mockContact = { id: "c1", first_name: "John" };

    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);
    jest.spyOn(prisma.contactEntityLink, "findFirst").mockResolvedValue({ id: "existing" });

    await expect(
      addEntityLink("c1", {
        entity_type: ContactEntityType.STUDENT,
        entity_id: "s1",
      })
    ).rejects.toThrow(/exists|already/i);
  });
});

// ===================================    TEST FOR addGuardianLink FUNCTION    ======================================
describe("addGuardianLink", () => {
  let addGuardianLink: typeof import("../../../../src/services/db/fahrschule/contact-service.js").addGuardianLink;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    addGuardianLink = (await import("../../../../src/services/db/fahrschule/contact-service.js"))
      .addGuardianLink;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should create guardian link for valid student and return updated contact", async () => {
    const mockContact = { id: "c1", first_name: "Parent" };

    jest.spyOn(prisma.contact, "findFirst")
      .mockResolvedValueOnce(mockContact) // checkContactExists
      .mockResolvedValueOnce(mockContact); // getContact return
    jest.spyOn(prisma.student, "findFirst").mockResolvedValue({ id: "s1" });
    jest.spyOn(prisma.contactGuardianLink, "findFirst").mockResolvedValue(null);
    jest.spyOn(prisma.contactGuardianLink, "create").mockResolvedValue({ id: "glink1" });

    const result = await addGuardianLink("c1", {
      student_id: "s1",
      relationship_type: GuardianRelationType.PARENT,
      is_primary: false,
    });

    // Returns the updated contact, not the link
    expect(result.id).toBe("c1");
  });

  it("should throw error when student does not exist", async () => {
    const mockContact = { id: "c1", first_name: "Parent" };

    jest.spyOn(prisma.contact, "findFirst").mockResolvedValue(mockContact);
    jest.spyOn(prisma.student, "findFirst").mockResolvedValue(null);

    await expect(
      addGuardianLink("c1", {
        student_id: "nonexistent",
        relationship_type: GuardianRelationType.GUARDIAN,
      })
    ).rejects.toThrow(/not found/i);
  });

  it("should unset other primary guardians when is_primary is true", async () => {
    const mockContact = { id: "c1", first_name: "Parent" };

    jest.spyOn(prisma.contact, "findFirst")
      .mockResolvedValueOnce(mockContact)
      .mockResolvedValueOnce(mockContact);
    jest.spyOn(prisma.student, "findFirst").mockResolvedValue({ id: "s1" });
    jest.spyOn(prisma.contactGuardianLink, "findFirst").mockResolvedValue(null);
    jest.spyOn(prisma.contactGuardianLink, "updateMany").mockResolvedValue({ count: 1 });
    jest.spyOn(prisma.contactGuardianLink, "create").mockResolvedValue({ id: "glink1" });

    await addGuardianLink("c1", {
      student_id: "s1",
      relationship_type: GuardianRelationType.PARENT,
      is_primary: true,
    });

    expect(prisma.contactGuardianLink.updateMany).toHaveBeenCalledWith({
      where: { student_id: "s1", is_primary: true },
      data: { is_primary: false },
    });
  });
});

// ===================================    TEST FOR checkDuplicates FUNCTION    ======================================
describe("checkDuplicates", () => {
  let checkDuplicates: typeof import("../../../../src/services/db/fahrschule/contact-service.js").checkDuplicates;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    checkDuplicates = (await import("../../../../src/services/db/fahrschule/contact-service.js"))
      .checkDuplicates;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should find duplicates by name", async () => {
    const duplicates = [
      { id: "c1", first_name: "John", last_name: "Doe" },
    ];

    jest.spyOn(prisma.contact, "findMany").mockResolvedValue(duplicates);

    // checkDuplicates returns { hasDuplicates: boolean, duplicates: Contact[] }
    const result = await checkDuplicates({ first_name: "John", last_name: "Doe" });

    expect(result.hasDuplicates).toBe(true);
    expect(result.duplicates).toEqual(duplicates);
  });

  it("should find duplicates by email", async () => {
    const duplicates = [
      { id: "c1", first_name: "John", last_name: "Doe", emails: [{ email: "john@example.com" }] },
    ];

    jest.spyOn(prisma.contact, "findMany").mockResolvedValue(duplicates);

    const result = await checkDuplicates({
      first_name: "John",
      last_name: "Doe",
      emails: ["john@example.com"],
    });

    expect(result.hasDuplicates).toBe(true);
    expect(result.duplicates).toEqual(duplicates);
  });

  it("should return hasDuplicates false when no duplicates found", async () => {
    jest.spyOn(prisma.contact, "findMany").mockResolvedValue([]);

    const result = await checkDuplicates({ first_name: "Unique", last_name: "Name" });

    expect(result.hasDuplicates).toBe(false);
    expect(result.duplicates).toEqual([]);
  });
});

// ===================================    TEST FOR getContactStats FUNCTION    ======================================
describe("getContactStats", () => {
  let getContactStats: typeof import("../../../../src/services/db/fahrschule/contact-service.js").getContactStats;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    getContactStats = (await import("../../../../src/services/db/fahrschule/contact-service.js"))
      .getContactStats;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return contact statistics", async () => {
    const mockTags = [
      { id: "t1", name: "VIP", color: "#FF0000", _count: { contacts: 5 } },
      { id: "t2", name: "Family", color: "#00FF00", _count: { contacts: 3 } },
    ];

    jest.spyOn(prisma.contact, "count")
      .mockResolvedValueOnce(100) // total
      .mockResolvedValueOnce(10) // favorites
      .mockResolvedValueOnce(15); // withEntityLinks
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue(mockTags);

    const result = await getContactStats();

    // getContactStats returns { total, favorites, withEntityLinks, byTag }
    expect(result).toEqual({
      total: 100,
      favorites: 10,
      withEntityLinks: 15,
      byTag: [
        { id: "t1", name: "VIP", color: "#FF0000", count: 5 },
        { id: "t2", name: "Family", color: "#00FF00", count: 3 },
      ],
    });
  });

  it("should filter by branch_id when provided", async () => {
    jest.spyOn(prisma.contact, "count")
      .mockResolvedValueOnce(50)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(8);
    jest.spyOn(prisma.contactTag, "findMany").mockResolvedValue([]);

    const result = await getContactStats("branch-1");

    expect(result.total).toBe(50);
    expect(prisma.contact.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          branch_id: "branch-1",
        }),
      })
    );
  });
});
