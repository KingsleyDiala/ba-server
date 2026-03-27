import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  websiteTeamMember: {
    findMany: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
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
  getActiveTeamMembers,
  getAllTeamMembers,
  createTeamMember,
  updateTeamMember,
  deleteTeamMember,
} = await import("../../../../../src/services/db/fahrschule/website-team-member-service.js");

describe("Website Team Member Service", () => {
  const mockImage = {
    id: "img-1",
    url: "https://example.com/photo.jpg",
    original_name: "photo.jpg",
  };

  const mockMember = {
    id: "member-1",
    name: "Max Mustermann",
    role: "Fahrlehrer",
    section: "instructors",
    bio_de: "Erfahrener Fahrlehrer",
    bio_en: "Experienced driving instructor",
    email: "max@fahrschule.de",
    phone: "+49 30 1234567",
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
  // getActiveTeamMembers
  // ============================================================

  describe("getActiveTeamMembers", () => {
    it("should return all active team members", async () => {
      const members = [mockMember, { ...mockMember, id: "member-2", name: "Anna Schmidt" }];
      mockPrisma.websiteTeamMember.findMany.mockResolvedValue(members);

      const result = await getActiveTeamMembers();

      expect(mockPrisma.websiteTeamMember.findMany).toHaveBeenCalledWith({
        where: { is_active: true, deleted_at: null },
        include: { image: true },
        orderBy: [{ section: "asc" }, { sort_order: "asc" }],
      });
      expect(result).toEqual(members);
      expect(result).toHaveLength(2);
    });

    it("should filter by section when provided", async () => {
      mockPrisma.websiteTeamMember.findMany.mockResolvedValue([mockMember]);

      const result = await getActiveTeamMembers("instructors");

      expect(mockPrisma.websiteTeamMember.findMany).toHaveBeenCalledWith({
        where: { is_active: true, deleted_at: null, section: "instructors" },
        include: { image: true },
        orderBy: [{ section: "asc" }, { sort_order: "asc" }],
      });
      expect(result).toHaveLength(1);
    });

    it("should not include section in where when not provided", async () => {
      mockPrisma.websiteTeamMember.findMany.mockResolvedValue([]);

      await getActiveTeamMembers();

      const callArgs = mockPrisma.websiteTeamMember.findMany.mock.calls[0][0];
      expect(callArgs.where).not.toHaveProperty("section");
    });

    it("should return empty array when no active members exist", async () => {
      mockPrisma.websiteTeamMember.findMany.mockResolvedValue([]);

      const result = await getActiveTeamMembers();

      expect(result).toEqual([]);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        websiteTeamMember: {
          findMany: jest.fn().mockResolvedValue([mockMember]),
        },
      };

      const result = await getActiveTeamMembers(undefined, txClient as any);

      expect(txClient.websiteTeamMember.findMany).toHaveBeenCalled();
      expect(mockPrisma.websiteTeamMember.findMany).not.toHaveBeenCalled();
      expect(result).toHaveLength(1);
    });
  });

  // ============================================================
  // getAllTeamMembers
  // ============================================================

  describe("getAllTeamMembers", () => {
    it("should return all non-deleted team members including inactive", async () => {
      const inactiveMember = { ...mockMember, id: "member-3", is_active: false };
      const members = [mockMember, inactiveMember];
      mockPrisma.websiteTeamMember.findMany.mockResolvedValue(members);

      const result = await getAllTeamMembers();

      expect(mockPrisma.websiteTeamMember.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: { image: true },
        orderBy: [{ section: "asc" }, { sort_order: "asc" }],
      });
      expect(result).toHaveLength(2);
    });

    it("should return empty array when no members exist", async () => {
      mockPrisma.websiteTeamMember.findMany.mockResolvedValue([]);

      const result = await getAllTeamMembers();

      expect(result).toEqual([]);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        websiteTeamMember: {
          findMany: jest.fn().mockResolvedValue([mockMember]),
        },
      };

      const result = await getAllTeamMembers(txClient as any);

      expect(txClient.websiteTeamMember.findMany).toHaveBeenCalled();
      expect(mockPrisma.websiteTeamMember.findMany).not.toHaveBeenCalled();
      expect(result).toHaveLength(1);
    });
  });

  // ============================================================
  // createTeamMember
  // ============================================================

  describe("createTeamMember", () => {
    it("should create a team member with all fields", async () => {
      const input = {
        name: "Lisa Meier",
        role: "Bueroleitung",
        section: "office",
        bio_de: "Organisiert das Buero",
        bio_en: "Manages the office",
        email: "lisa@fahrschule.de",
        phone: "+49 30 7654321",
        image_id: "img-2",
        sort_order: 1,
        is_active: true,
      };
      mockPrisma.websiteTeamMember.create.mockResolvedValue({
        ...mockMember,
        ...input,
        id: "member-new",
      });

      const result = await createTeamMember(input);

      expect(mockPrisma.websiteTeamMember.create).toHaveBeenCalledWith({
        data: {
          name: "Lisa Meier",
          role: "Bueroleitung",
          section: "office",
          bio_de: "Organisiert das Buero",
          bio_en: "Manages the office",
          email: "lisa@fahrschule.de",
          phone: "+49 30 7654321",
          image_id: "img-2",
          sort_order: 1,
          is_active: true,
        },
        include: { image: true },
      });
      expect(result.name).toBe("Lisa Meier");
    });

    it("should use default values for optional fields", async () => {
      const input = {
        name: "Minimal Member",
        role: "Fahrlehrer",
        section: "instructors",
      };
      mockPrisma.websiteTeamMember.create.mockResolvedValue({
        ...mockMember,
        ...input,
        bio_de: null,
        bio_en: null,
        email: null,
        phone: null,
        image_id: null,
        sort_order: 0,
        is_active: true,
      });

      await createTeamMember(input);

      expect(mockPrisma.websiteTeamMember.create).toHaveBeenCalledWith({
        data: {
          name: "Minimal Member",
          role: "Fahrlehrer",
          section: "instructors",
          bio_de: null,
          bio_en: null,
          email: null,
          phone: null,
          image_id: null,
          sort_order: 0,
          is_active: true,
        },
        include: { image: true },
      });
    });

    it("should create an inactive member when is_active is false", async () => {
      const input = {
        name: "Draft Member",
        role: "Fahrlehrer",
        section: "instructors",
        is_active: false,
      };
      mockPrisma.websiteTeamMember.create.mockResolvedValue({ ...mockMember, ...input });

      await createTeamMember(input);

      expect(mockPrisma.websiteTeamMember.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ is_active: false }),
        })
      );
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        websiteTeamMember: {
          create: jest.fn().mockResolvedValue(mockMember),
        },
      };

      const input = { name: "Test", role: "Test", section: "test" };
      await createTeamMember(input, txClient as any);

      expect(txClient.websiteTeamMember.create).toHaveBeenCalled();
      expect(mockPrisma.websiteTeamMember.create).not.toHaveBeenCalled();
    });
  });

  // ============================================================
  // updateTeamMember
  // ============================================================

  describe("updateTeamMember", () => {
    it("should update a team member", async () => {
      mockPrisma.websiteTeamMember.findFirst.mockResolvedValue(mockMember);
      mockPrisma.websiteTeamMember.update.mockResolvedValue({
        ...mockMember,
        name: "Updated Name",
      });

      const result = await updateTeamMember("member-1", { name: "Updated Name" });

      expect(mockPrisma.websiteTeamMember.findFirst).toHaveBeenCalledWith({
        where: { id: "member-1", deleted_at: null },
      });
      expect(mockPrisma.websiteTeamMember.update).toHaveBeenCalledWith({
        where: { id: "member-1" },
        data: { name: "Updated Name" },
        include: { image: true },
      });
      expect(result.name).toBe("Updated Name");
    });

    it("should throw NotFoundError when updating a nonexistent member", async () => {
      mockPrisma.websiteTeamMember.findFirst.mockResolvedValue(null);

      await expect(updateTeamMember("nonexistent", { name: "New" })).rejects.toThrow(
        "Team member not found"
      );
      expect(mockPrisma.websiteTeamMember.update).not.toHaveBeenCalled();
    });

    it("should update multiple fields at once", async () => {
      mockPrisma.websiteTeamMember.findFirst.mockResolvedValue(mockMember);
      const updateData = {
        name: "Neue Name",
        role: "Neue Rolle",
        section: "management",
        is_active: false,
      };
      mockPrisma.websiteTeamMember.update.mockResolvedValue({ ...mockMember, ...updateData });

      const result = await updateTeamMember("member-1", updateData);

      expect(mockPrisma.websiteTeamMember.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: updateData })
      );
      expect(result.name).toBe("Neue Name");
      expect(result.is_active).toBe(false);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        websiteTeamMember: {
          findFirst: jest.fn().mockResolvedValue(mockMember),
          update: jest.fn().mockResolvedValue({ ...mockMember, name: "Updated" }),
        },
      };

      await updateTeamMember("member-1", { name: "Updated" }, txClient as any);

      expect(txClient.websiteTeamMember.findFirst).toHaveBeenCalled();
      expect(txClient.websiteTeamMember.update).toHaveBeenCalled();
      expect(mockPrisma.websiteTeamMember.findFirst).not.toHaveBeenCalled();
      expect(mockPrisma.websiteTeamMember.update).not.toHaveBeenCalled();
    });
  });

  // ============================================================
  // deleteTeamMember
  // ============================================================

  describe("deleteTeamMember", () => {
    it("should soft delete a team member", async () => {
      mockPrisma.websiteTeamMember.findFirst.mockResolvedValue(mockMember);
      mockPrisma.websiteTeamMember.update.mockResolvedValue({
        ...mockMember,
        deleted_at: new Date(),
      });

      const result = await deleteTeamMember("member-1");

      expect(mockPrisma.websiteTeamMember.findFirst).toHaveBeenCalledWith({
        where: { id: "member-1", deleted_at: null },
      });
      expect(mockPrisma.websiteTeamMember.update).toHaveBeenCalledWith({
        where: { id: "member-1" },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result.deleted_at).not.toBeNull();
    });

    it("should throw NotFoundError when deleting a nonexistent member", async () => {
      mockPrisma.websiteTeamMember.findFirst.mockResolvedValue(null);

      await expect(deleteTeamMember("nonexistent")).rejects.toThrow("Team member not found");
      expect(mockPrisma.websiteTeamMember.update).not.toHaveBeenCalled();
    });

    it("should throw NotFoundError when deleting an already deleted member", async () => {
      mockPrisma.websiteTeamMember.findFirst.mockResolvedValue(null);

      await expect(deleteTeamMember("already-deleted")).rejects.toThrow("Team member not found");
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        websiteTeamMember: {
          findFirst: jest.fn().mockResolvedValue(mockMember),
          update: jest.fn().mockResolvedValue({ ...mockMember, deleted_at: new Date() }),
        },
      };

      await deleteTeamMember("member-1", txClient as any);

      expect(txClient.websiteTeamMember.findFirst).toHaveBeenCalled();
      expect(txClient.websiteTeamMember.update).toHaveBeenCalled();
      expect(mockPrisma.websiteTeamMember.findFirst).not.toHaveBeenCalled();
      expect(mockPrisma.websiteTeamMember.update).not.toHaveBeenCalled();
    });
  });
});
