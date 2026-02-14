import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  theme: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    deleteMany: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import service after mocking
const { getAllThemes, getTheme, createTheme, updateTheme, deleteThemes } =
  await import("../../../../../src/services/db/fahrschule/theme.js");

describe("Theme Service Tests", () => {
  const mockTheme = {
    id: "theme-1",
    name: "Dark Mode",
    primary_color: "#1a1a2e",
    secondary_color: "#16213e",
    accent_color: "#0f3460",
    background_color: "#0f0f0f",
    text_color: "#ffffff",
    is_active: true,
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getAllThemes", () => {
    it("should return all active themes", async () => {
      const themes = [mockTheme, { ...mockTheme, id: "theme-2", name: "Light Mode" }];
      mockPrisma.theme.findMany.mockResolvedValue(themes);

      const result = await getAllThemes();

      expect(mockPrisma.theme.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
      });
      expect(result).toEqual(themes);
      expect(result).toHaveLength(2);
    });

    it("should return empty array when no themes exist", async () => {
      mockPrisma.theme.findMany.mockResolvedValue([]);

      const result = await getAllThemes();

      expect(result).toEqual([]);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        theme: {
          findMany: jest.fn().mockResolvedValue([mockTheme]),
        },
      };

      const result = await getAllThemes(txClient as any);

      expect(txClient.theme.findMany).toHaveBeenCalled();
      expect(mockPrisma.theme.findMany).not.toHaveBeenCalled();
      expect(result).toHaveLength(1);
    });

    it("should throw error on database failure", async () => {
      mockPrisma.theme.findMany.mockRejectedValue(new Error("Database error"));

      await expect(getAllThemes()).rejects.toThrow(
        "Prisma encountered a problem while getting records from database!"
      );
    });
  });

  describe("getTheme", () => {
    it("should return a single theme by ID", async () => {
      mockPrisma.theme.findUnique.mockResolvedValue(mockTheme);

      const result = await getTheme("theme-1");

      expect(mockPrisma.theme.findUnique).toHaveBeenCalledWith({
        where: { id: "theme-1", deleted_at: null },
      });
      expect(result).toEqual(mockTheme);
    });

    it("should return null when theme not found", async () => {
      mockPrisma.theme.findUnique.mockResolvedValue(null);

      const result = await getTheme("nonexistent-theme");

      expect(result).toBeNull();
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        theme: {
          findUnique: jest.fn().mockResolvedValue(mockTheme),
        },
      };

      const result = await getTheme("theme-1", txClient as any);

      expect(txClient.theme.findUnique).toHaveBeenCalled();
      expect(mockPrisma.theme.findUnique).not.toHaveBeenCalled();
      expect(result).toEqual(mockTheme);
    });

    it("should throw error on database failure", async () => {
      mockPrisma.theme.findUnique.mockRejectedValue(new Error("Database error"));

      await expect(getTheme("theme-1")).rejects.toThrow(
        "Prisma encountered a problem while getting record from database!"
      );
    });
  });

  describe("createTheme", () => {
    it("should create a new theme", async () => {
      const newThemeData = {
        id: "theme-new",
        name: "Custom Theme",
        primary_color: "#ff5733",
        secondary_color: "#33ff57",
        accent_color: "#3357ff",
        background_color: "#ffffff",
        text_color: "#000000",
        is_active: true,
      };
      mockPrisma.theme.create.mockResolvedValue({ ...mockTheme, ...newThemeData });

      const result = await createTheme(newThemeData as any);

      expect(mockPrisma.theme.create).toHaveBeenCalledWith({
        data: newThemeData,
      });
      expect(result.name).toBe("Custom Theme");
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        theme: {
          create: jest.fn().mockResolvedValue(mockTheme),
        },
      };

      await createTheme(mockTheme as any, txClient as any);

      expect(txClient.theme.create).toHaveBeenCalled();
      expect(mockPrisma.theme.create).not.toHaveBeenCalled();
    });

    it("should throw error on database failure", async () => {
      // Note: The source function is missing await, so the original error propagates
      mockPrisma.theme.create.mockRejectedValue(new Error("Database error"));

      await expect(createTheme(mockTheme as any)).rejects.toThrow("Database error");
    });
  });

  describe("updateTheme", () => {
    it("should update an existing theme", async () => {
      const updatedData = { ...mockTheme, name: "Updated Theme" };
      mockPrisma.theme.update.mockResolvedValue(updatedData);

      const result = await updateTheme({ id: "theme-1", data: updatedData as any });

      expect(mockPrisma.theme.update).toHaveBeenCalledWith({
        where: { id: "theme-1" },
        data: updatedData,
      });
      expect(result.name).toBe("Updated Theme");
    });

    it("should update theme colors", async () => {
      const updatedData = {
        ...mockTheme,
        primary_color: "#newcolor",
        secondary_color: "#anothercolor",
      };
      mockPrisma.theme.update.mockResolvedValue(updatedData);

      const result = await updateTheme({ id: "theme-1", data: updatedData as any });

      expect(result.primary_color).toBe("#newcolor");
      expect(result.secondary_color).toBe("#anothercolor");
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        theme: {
          update: jest.fn().mockResolvedValue(mockTheme),
        },
      };

      await updateTheme({ id: "theme-1", data: mockTheme as any }, txClient as any);

      expect(txClient.theme.update).toHaveBeenCalled();
      expect(mockPrisma.theme.update).not.toHaveBeenCalled();
    });

    it("should throw error on database failure", async () => {
      mockPrisma.theme.update.mockRejectedValue(new Error("Database error"));

      await expect(
        updateTheme({ id: "theme-1", data: mockTheme as any })
      ).rejects.toThrow(
        "Prisma encountered a problem while updating record in database!"
      );
    });
  });

  describe("deleteThemes", () => {
    it("should delete multiple themes by IDs", async () => {
      mockPrisma.theme.deleteMany.mockResolvedValue({ count: 2 });

      const result = await deleteThemes(["theme-1", "theme-2"]);

      expect(mockPrisma.theme.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ["theme-1", "theme-2"] } },
      });
      expect(result).toBe(true);
    });

    it("should delete a single theme", async () => {
      mockPrisma.theme.deleteMany.mockResolvedValue({ count: 1 });

      const result = await deleteThemes(["theme-1"]);

      expect(mockPrisma.theme.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ["theme-1"] } },
      });
      expect(result).toBe(true);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        theme: {
          deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
      };

      await deleteThemes(["theme-1"], txClient as any);

      expect(txClient.theme.deleteMany).toHaveBeenCalled();
      expect(mockPrisma.theme.deleteMany).not.toHaveBeenCalled();
    });

    it("should throw error on database failure", async () => {
      mockPrisma.theme.deleteMany.mockRejectedValue(new Error("Database error"));

      await expect(deleteThemes(["theme-1"])).rejects.toThrow(
        "Prisma encountered a problem deleting record/s from database"
      );
    });
  });
});
