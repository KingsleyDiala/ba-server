import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  contact: {
    findFirst: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    updateMany: jest.fn() as jest.Mock<any>,
    count: jest.fn() as jest.Mock<any>,
  },
  contactEmail: {
    updateMany: jest.fn() as jest.Mock<any>,
    deleteMany: jest.fn() as jest.Mock<any>,
    createMany: jest.fn() as jest.Mock<any>,
  },
  contactPhone: {
    updateMany: jest.fn() as jest.Mock<any>,
    deleteMany: jest.fn() as jest.Mock<any>,
    createMany: jest.fn() as jest.Mock<any>,
  },
  contactTag: {
    findMany: jest.fn() as jest.Mock<any>,
  },
  contactTagAssignment: {
    deleteMany: jest.fn() as jest.Mock<any>,
    createMany: jest.fn() as jest.Mock<any>,
  },
  contactEntityLink: {
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  contactGuardianLink: {
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    delete: jest.fn() as jest.Mock<any>,
    updateMany: jest.fn() as jest.Mock<any>,
  },
  student: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  drivingInstructor: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  benefactor: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  customer: {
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
  contactInclude: { emails: true, phones: true, tags: true },
  contactListInclude: { emails: true, phones: true },
}));

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
  },
}));

// Import error classes and service functions
const { BadRequestError, NotFoundError, ConflictError } = await import(
  "../../../../../src/middleware/appError.js"
);

const {
  getAllContacts,
  getContact,
  createContact,
  updateContact,
  deleteContacts,
  toggleFavorite,
  addEntityLink,
  removeEntityLink,
  addGuardianLink,
  removeGuardianLink,
  checkDuplicates,
  checkContactExists,
  getContactStats,
  autoCreateContactForEntity,
} = await import("../../../../../src/services/db/fahrschule/contact-service.js");

describe("Contact Service Tests", () => {
  const mockContact = {
    id: "contact-1",
    first_name: "Max",
    last_name: "Mustermann",
    company: "Test GmbH",
    position: "Manager",
    birthday: new Date("1990-01-15"),
    notes: "Test notes",
    avatar_url: null,
    is_favorite: false,
    street: "Teststr. 1",
    city: "Berlin",
    postal_code: "10115",
    country: "Deutschland",
    branch_id: "branch-1",
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
    emails: [{ id: "email-1", email: "max@test.de", label: "PRIMARY", is_primary: true }],
    phones: [{ id: "phone-1", phone: "+49123456789", label: "MOBILE", is_primary: true }],
    tags: [],
    entity_links: [],
    guardian_links: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Setup $transaction to execute the callback
    mockPrisma.$transaction.mockImplementation(async (callback: any) => {
      return callback({
        contactEmail: mockPrisma.contactEmail,
        contactPhone: mockPrisma.contactPhone,
        contactTagAssignment: mockPrisma.contactTagAssignment,
        contact: mockPrisma.contact,
      });
    });
  });

  describe("getAllContacts", () => {
    it("should return paginated contacts", async () => {
      const contacts = [mockContact, { ...mockContact, id: "contact-2" }];
      mockPrisma.contact.findMany.mockResolvedValue(contacts);
      mockPrisma.contact.count.mockResolvedValue(2);

      const result = await getAllContacts({ page: 1, limit: 10 });

      expect(result.data).toHaveLength(2);
      expect(result.pagination.total).toBe(2);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.limit).toBe(10);
    });

    it("should filter by search term", async () => {
      mockPrisma.contact.findMany.mockResolvedValue([mockContact]);
      mockPrisma.contact.count.mockResolvedValue(1);

      await getAllContacts({ filters: { search: "Max" } });

      expect(mockPrisma.contact.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { first_name: { contains: "Max", mode: "insensitive" } },
            ]),
          }),
        })
      );
    });

    it("should filter by favorite status", async () => {
      mockPrisma.contact.findMany.mockResolvedValue([mockContact]);
      mockPrisma.contact.count.mockResolvedValue(1);

      await getAllContacts({ filters: { is_favorite: true } });

      expect(mockPrisma.contact.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            is_favorite: true,
          }),
        })
      );
    });

    it("should filter by letter", async () => {
      mockPrisma.contact.findMany.mockResolvedValue([mockContact]);
      mockPrisma.contact.count.mockResolvedValue(1);

      await getAllContacts({ filters: { letter: "M" } });

      expect(mockPrisma.contact.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            last_name: { startsWith: "M", mode: "insensitive" },
          }),
        })
      );
    });
  });

  describe("getContact", () => {
    it("should return a single contact by ID", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);

      const result = await getContact("contact-1");

      expect(mockPrisma.contact.findFirst).toHaveBeenCalledWith({
        where: { id: "contact-1", deleted_at: null },
        include: expect.any(Object),
      });
      expect(result).toEqual(mockContact);
    });

    it("should throw BadRequestError when ID is empty", async () => {
      await expect(getContact("")).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError when contact not found", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(null);

      await expect(getContact("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("createContact", () => {
    it("should create a contact with emails and phones", async () => {
      mockPrisma.contactTag.findMany.mockResolvedValue([]);
      mockPrisma.contact.create.mockResolvedValue(mockContact);

      const input = {
        first_name: "Max",
        last_name: "Mustermann",
        emails: [{ email: "max@test.de" }],
        phones: [{ phone: "+49123456789" }],
      };

      const result = await createContact(input);

      expect(mockPrisma.contact.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            first_name: "Max",
            last_name: "Mustermann",
          }),
        })
      );
      expect(result).toEqual(mockContact);
    });

    it("should set first email as primary if none specified", async () => {
      mockPrisma.contactTag.findMany.mockResolvedValue([]);
      mockPrisma.contact.create.mockResolvedValue(mockContact);

      const input = {
        first_name: "Max",
        last_name: "Mustermann",
        emails: [{ email: "max@test.de" }, { email: "alt@test.de" }],
      };

      await createContact(input);

      expect(mockPrisma.contact.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            emails: expect.objectContaining({
              create: expect.arrayContaining([
                expect.objectContaining({ is_primary: true }),
              ]),
            }),
          }),
        })
      );
    });

    it("should throw NotFoundError when tags not found", async () => {
      mockPrisma.contactTag.findMany.mockResolvedValue([{ id: "tag-1" }]); // Only 1 found

      const input = {
        first_name: "Max",
        last_name: "Mustermann",
        tag_ids: ["tag-1", "tag-2"], // 2 requested
      };

      await expect(createContact(input)).rejects.toThrow(NotFoundError);
    });
  });

  describe("updateContact", () => {
    beforeEach(() => {
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);
      mockPrisma.contact.update.mockResolvedValue({ ...mockContact, first_name: "Updated" });
    });

    it("should update contact basic fields", async () => {
      const result = await updateContact("contact-1", { first_name: "Updated" });

      expect(result.first_name).toBe("Updated");
    });

    it("should throw NotFoundError when contact not found", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(null);

      await expect(updateContact("nonexistent", { first_name: "Test" })).rejects.toThrow(
        NotFoundError
      );
    });

    it("should replace emails when provided", async () => {
      const newEmails = [{ email: "new@test.de" }];

      await updateContact("contact-1", { emails: newEmails });

      expect(mockPrisma.contactEmail.deleteMany).toHaveBeenCalledWith({
        where: { contact_id: "contact-1" },
      });
      expect(mockPrisma.contactEmail.createMany).toHaveBeenCalled();
    });
  });

  describe("deleteContacts", () => {
    it("should soft delete contacts", async () => {
      mockPrisma.contact.findMany.mockResolvedValue([mockContact]);
      mockPrisma.contact.updateMany.mockResolvedValue({ count: 1 });

      const result = await deleteContacts(["contact-1"]);

      expect(mockPrisma.contact.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["contact-1"] } },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result.count).toBe(1);
    });

    it("should throw BadRequestError when IDs array is empty", async () => {
      await expect(deleteContacts([])).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError for invalid IDs", async () => {
      mockPrisma.contact.findMany.mockResolvedValue([]); // None found

      await expect(deleteContacts(["invalid-1"])).rejects.toThrow(NotFoundError);
    });
  });

  describe("toggleFavorite", () => {
    it("should toggle favorite to true", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue({ ...mockContact, is_favorite: false });
      mockPrisma.contact.update.mockResolvedValue({ ...mockContact, is_favorite: true });

      const result = await toggleFavorite("contact-1");

      expect(mockPrisma.contact.update).toHaveBeenCalledWith({
        where: { id: "contact-1" },
        data: { is_favorite: true },
        include: expect.any(Object),
      });
      expect(result.is_favorite).toBe(true);
    });

    it("should toggle favorite to false", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue({ ...mockContact, is_favorite: true });
      mockPrisma.contact.update.mockResolvedValue({ ...mockContact, is_favorite: false });

      const result = await toggleFavorite("contact-1");

      expect(mockPrisma.contact.update).toHaveBeenCalledWith({
        where: { id: "contact-1" },
        data: { is_favorite: false },
        include: expect.any(Object),
      });
    });

    it("should throw NotFoundError when contact not found", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(null);

      await expect(toggleFavorite("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("addEntityLink", () => {
    it("should add a student entity link", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);
      mockPrisma.contactEntityLink.findFirst.mockResolvedValue(null);
      mockPrisma.student.findFirst.mockResolvedValue({ id: "student-1" });
      mockPrisma.contactEntityLink.create.mockResolvedValue({});

      await addEntityLink("contact-1", {
        entity_type: "STUDENT",
        entity_id: "student-1",
      });

      expect(mockPrisma.contactEntityLink.create).toHaveBeenCalledWith({
        data: {
          contact_id: "contact-1",
          entity_type: "STUDENT",
          entity_id: "student-1",
          relationship: undefined,
        },
      });
    });

    it("should throw ConflictError when link already exists", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);
      mockPrisma.contactEntityLink.findFirst.mockResolvedValue({ id: "link-1" });

      await expect(
        addEntityLink("contact-1", { entity_type: "STUDENT", entity_id: "student-1" })
      ).rejects.toThrow(ConflictError);
    });

    it("should throw NotFoundError when entity not found", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);
      mockPrisma.contactEntityLink.findFirst.mockResolvedValue(null);
      mockPrisma.student.findFirst.mockResolvedValue(null);

      await expect(
        addEntityLink("contact-1", { entity_type: "STUDENT", entity_id: "invalid" })
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe("removeEntityLink", () => {
    it("should remove entity link", async () => {
      mockPrisma.contactEntityLink.findFirst.mockResolvedValue({ id: "link-1" });
      mockPrisma.contactEntityLink.update.mockResolvedValue({});
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);

      await removeEntityLink("contact-1", "link-1");

      expect(mockPrisma.contactEntityLink.update).toHaveBeenCalledWith({
        where: { id: "link-1" },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw NotFoundError when link not found", async () => {
      mockPrisma.contactEntityLink.findFirst.mockResolvedValue(null);

      await expect(removeEntityLink("contact-1", "invalid")).rejects.toThrow(NotFoundError);
    });
  });

  describe("addGuardianLink", () => {
    it("should add a guardian link", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);
      mockPrisma.student.findFirst.mockResolvedValue({ id: "student-1" });
      mockPrisma.contactGuardianLink.findFirst.mockResolvedValue(null);
      mockPrisma.contactGuardianLink.create.mockResolvedValue({});

      await addGuardianLink("contact-1", { student_id: "student-1" });

      expect(mockPrisma.contactGuardianLink.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          contact_id: "contact-1",
          student_id: "student-1",
          relationship_type: "PARENT",
        }),
      });
    });

    it("should unset other primary guardians when adding primary", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);
      mockPrisma.student.findFirst.mockResolvedValue({ id: "student-1" });
      mockPrisma.contactGuardianLink.findFirst.mockResolvedValue(null);
      mockPrisma.contactGuardianLink.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.contactGuardianLink.create.mockResolvedValue({});

      await addGuardianLink("contact-1", { student_id: "student-1", is_primary: true });

      expect(mockPrisma.contactGuardianLink.updateMany).toHaveBeenCalledWith({
        where: { student_id: "student-1", is_primary: true },
        data: { is_primary: false },
      });
    });

    it("should throw ConflictError when link already exists", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);
      mockPrisma.student.findFirst.mockResolvedValue({ id: "student-1" });
      mockPrisma.contactGuardianLink.findFirst.mockResolvedValue({ id: "existing" });

      await expect(
        addGuardianLink("contact-1", { student_id: "student-1" })
      ).rejects.toThrow(ConflictError);
    });
  });

  describe("removeGuardianLink", () => {
    it("should remove guardian link", async () => {
      mockPrisma.contactGuardianLink.findFirst.mockResolvedValue({ id: "link-1" });
      mockPrisma.contactGuardianLink.delete.mockResolvedValue({});
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);

      await removeGuardianLink("contact-1", "link-1");

      expect(mockPrisma.contactGuardianLink.delete).toHaveBeenCalledWith({
        where: { id: "link-1" },
      });
    });

    it("should throw NotFoundError when link not found", async () => {
      mockPrisma.contactGuardianLink.findFirst.mockResolvedValue(null);

      await expect(removeGuardianLink("contact-1", "invalid")).rejects.toThrow(NotFoundError);
    });
  });

  describe("checkDuplicates", () => {
    it("should find duplicates by name", async () => {
      mockPrisma.contact.findMany.mockResolvedValue([mockContact]);

      const result = await checkDuplicates({
        first_name: "Max",
        last_name: "Mustermann",
      });

      expect(result.hasDuplicates).toBe(true);
      expect(result.duplicates).toHaveLength(1);
    });

    it("should return no duplicates when none found", async () => {
      mockPrisma.contact.findMany.mockResolvedValue([]);

      const result = await checkDuplicates({
        first_name: "New",
        last_name: "Person",
      });

      expect(result.hasDuplicates).toBe(false);
      expect(result.duplicates).toHaveLength(0);
    });
  });

  describe("checkContactExists", () => {
    it("should return true when contact exists", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(mockContact);

      const result = await checkContactExists("contact-1");

      expect(result).toBe(true);
    });

    it("should return false when contact not found", async () => {
      mockPrisma.contact.findFirst.mockResolvedValue(null);

      const result = await checkContactExists("nonexistent");

      expect(result).toBe(false);
    });
  });

  describe("getContactStats", () => {
    it("should return contact statistics", async () => {
      mockPrisma.contact.count
        .mockResolvedValueOnce(100) // total
        .mockResolvedValueOnce(10) // favorites
        .mockResolvedValueOnce(25); // with entity links
      mockPrisma.contactTag.findMany.mockResolvedValue([
        { id: "tag-1", name: "VIP", color: "#ff0000", _count: { contacts: 5 } },
      ]);

      const result = await getContactStats();

      expect(result.total).toBe(100);
      expect(result.favorites).toBe(10);
      expect(result.withEntityLinks).toBe(25);
      expect(result.byTag).toHaveLength(1);
    });

    it("should filter by branch when provided", async () => {
      mockPrisma.contact.count.mockResolvedValue(50);
      mockPrisma.contactTag.findMany.mockResolvedValue([]);

      await getContactStats("branch-1");

      expect(mockPrisma.contact.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            branch_id: "branch-1",
          }),
        })
      );
    });
  });

  describe("autoCreateContactForEntity", () => {
    it("should create contact and link to entity", async () => {
      mockPrisma.contactEntityLink.findFirst.mockResolvedValue(null);
      mockPrisma.contact.create.mockResolvedValue(mockContact);

      const result = await autoCreateContactForEntity({
        entity_type: "STUDENT",
        entity_id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@test.de",
        phone: "+49123456789",
      });

      expect(mockPrisma.contact.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            first_name: "Max",
            last_name: "Mustermann",
            entity_links: {
              create: {
                entity_type: "STUDENT",
                entity_id: "student-1",
              },
            },
          }),
        })
      );
      expect(result).toEqual(mockContact);
    });

    it("should return existing contact if entity link already exists", async () => {
      mockPrisma.contactEntityLink.findFirst.mockResolvedValue({
        contact: mockContact,
      });

      const result = await autoCreateContactForEntity({
        entity_type: "STUDENT",
        entity_id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
      });

      expect(mockPrisma.contact.create).not.toHaveBeenCalled();
      expect(result).toEqual(mockContact);
    });

    it("should return null on error without throwing", async () => {
      mockPrisma.contactEntityLink.findFirst.mockResolvedValue(null);
      mockPrisma.contact.create.mockRejectedValue(new Error("Database error"));

      const result = await autoCreateContactForEntity({
        entity_type: "STUDENT",
        entity_id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
      });

      expect(result).toBeNull();
    });
  });
});
