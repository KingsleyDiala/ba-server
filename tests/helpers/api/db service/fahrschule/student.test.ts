import { getAllStudents } from '../../../../../src/helper/db/fahrschule/students'
import { PrismaClient } from "@prisma/client";

// Create a mock PrismaClient instance
const mockPrisma = new PrismaClient();

// Mock the prisma.student.findMany method
jest.mock("@prisma/client", () => {
  return {
    PrismaClient: jest.fn(() => ({
      student: {
        findMany: jest.fn(),
      },
      $disconnect: jest.fn(),
    })),
  };
});

describe("getAllStudents", () => {
  it("should return all students", async () => {
    // Mock the behavior of prisma.student.findMany to return sample data
    const sampleData = [
      { id: 1, name: "John" },
      { id: 2, name: "Alice" },
    ];
    (mockPrisma.student.findMany as jest.Mock).mockResolvedValue(sampleData);

    // Call the function and expect it to return the sample data
    const result = await getAllStudents();
    expect(result).toEqual(sampleData);
  });

  it("should handle Prisma errors", async () => {
    // Mock the behavior of prisma.student.findMany to throw an error
    (mockPrisma.student.findMany as jest.Mock).mockRejectedValue(
      new Error("Prisma error")
    );

    // Call the function and expect it to throw an error
    await expect(getAllStudents()).rejects.toThrow(
      "Prisma encountered a problem while getting records from database!"
    );
  });
});
