import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    class: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    trainingHours: {
      findMany: jest.fn(),
    },
    trainingProgress: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    priceListItem: {
      findMany: jest.fn(),
    },
    studentDocument: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    documentTemplate: {
      findFirst: jest.fn(),
    },
    trainingAppointment: {
      count: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    chapterCompletion: {
      findMany: jest.fn(),
      createMany: jest.fn(),
    },
    $transaction: jest.fn((callback: any) => callback(mockTx)),
  },
}));

// Mock the classes validation
jest.unstable_mockModule("../../../../src/services/db/fahrschule/classes.js", () => ({
  validateClasses: jest.fn(),
}));

// Mock the document service
jest.unstable_mockModule("../../../../src/services/document-service.js", () => ({
  generateDocumentForClass: jest.fn(),
}));

// Mock the notification service
jest.unstable_mockModule("../../../../src/services/notification-service.js", () => ({
  createNotification: jest.fn(),
  fireWebPushIfEnabled: jest.fn().mockResolvedValue(undefined),
}));

// Create a mock transaction client that mirrors the main prisma mock
const mockTx = {
  student: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  class: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
  },
  trainingHours: {
    findMany: jest.fn(),
  },
  trainingProgress: {
    findMany: jest.fn(),
    updateMany: jest.fn(),
  },
  priceListItem: {
    findMany: jest.fn(),
  },
  studentDocument: {
    findFirst: jest.fn(),
    updateMany: jest.fn(),
  },
  trainingAppointment: {
    count: jest.fn(),
  },
  auditLog: {
    create: jest.fn(),
  },
  chapterCompletion: {
    findMany: jest.fn(),
    createMany: jest.fn(),
  },
};

// ===================================    TESTS FOR assignClassesToStudent    ======================================
describe("assignClassesToStudent", () => {
  let assignClassesToStudent: typeof import("../../../../src/services/db/fahrschule/studentClassAssignment.js").assignClassesToStudent;
  let prisma: any;
  let validateClasses: any;

  const mockStudent = {
    id: "student-1",
    first_name: "John",
    last_name: "Doe",
    branch_id: "branch-1",
    price_list_id: "price-list-1",
    classes: [],
  };

  const mockClass = {
    id: "class-b",
    name: "Class B",
  };

  const mockTrainingHours = [
    { id: "th-1", class_id: "class-b", type: "THEORY", mandatory_hours: 14 },
    { id: "th-2", class_id: "class-b", type: "PRACTICE", mandatory_hours: 12 },
  ];

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const classesModule = await import("../../../../src/services/db/fahrschule/classes.js");
    validateClasses = classesModule.validateClasses;
    const module = await import("../../../../src/services/db/fahrschule/studentClassAssignment.js");
    assignClassesToStudent = module.assignClassesToStudent;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset mock transaction client
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue(mockStudent);
    mockTx.student.update = jest.fn<any>().mockResolvedValue(mockStudent);
    mockTx.class.findMany = jest.fn<any>().mockResolvedValue([mockClass]);
    // class.findUnique needs to return class with chapters array for transferTheoryProgressFromExistingClasses
    mockTx.class.findUnique = jest.fn<any>().mockResolvedValue({
      id: "class-b",
      name: "Class B",
      chapters: [], // No chapters by default - no theory transfer
    });
    mockTx.trainingHours.findMany = jest.fn<any>().mockResolvedValue(mockTrainingHours);
    mockTx.trainingProgress.findMany = jest.fn<any>().mockResolvedValue([]);
    mockTx.trainingProgress.updateMany = jest.fn<any>().mockResolvedValue({ count: 0 });
    mockTx.priceListItem.findMany = jest
      .fn<any>()
      .mockResolvedValue([{ class_id: "class-b", class: { name: "Class B" } }]);
    mockTx.auditLog.create = jest.fn<any>().mockResolvedValue({});
    mockTx.chapterCompletion.findMany = jest.fn<any>().mockResolvedValue([]);
    mockTx.chapterCompletion.createMany = jest.fn<any>().mockResolvedValue({ count: 0 });

    // Mock validateClasses to succeed by default
    (validateClasses as jest.Mock<any>).mockResolvedValue(undefined);

    // Mock document template not found (skip document generation)
    prisma.documentTemplate.findFirst = jest.fn<any>().mockResolvedValue(null);
  });

  it("throws NotFoundError if student does not exist", async () => {
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue(null);

    await expect(
      assignClassesToStudent({
        studentId: "non-existent",
        classIds: ["class-b"],
      })
    ).rejects.toThrow(/not.*found/i);
  });

  it("validates that classes exist before assignment", async () => {
    (validateClasses as jest.Mock<any>).mockRejectedValue(new Error("Class not found"));

    await expect(
      assignClassesToStudent({
        studentId: "student-1",
        classIds: ["invalid-class"],
      })
    ).rejects.toThrow(/Class not found/);

    expect(validateClasses).toHaveBeenCalledWith(["invalid-class"]);
  });

  it("throws error if training hours are not configured for class", async () => {
    mockTx.trainingHours.findMany = jest.fn<any>().mockResolvedValue([]);

    await expect(
      assignClassesToStudent({
        studentId: "student-1",
        classIds: ["class-b"],
      })
    ).rejects.toThrow(/training.*hours/i);
  });

  it("successfully assigns a new class to a student", async () => {
    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
      assignedBy: "admin-1",
    });

    expect(result.success).toBe(true);
    expect(result.studentId).toBe("student-1");
    expect(result.assignedClasses).toContain("class-b");
    expect(result.trainingProgressCreated).toBeGreaterThan(0);
  });

  it("skips classes that are already assigned", async () => {
    // Student already has class-b assigned
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudent,
      classes: [{ id: "class-b", name: "Class B" }],
    });

    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
    });

    expect(result.success).toBe(true);
    expect(result.assignedClasses).toHaveLength(0);
    expect(result.trainingProgressCreated).toBe(0);
  });

  it("adds warning when student has no price list", async () => {
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudent,
      price_list_id: null,
    });

    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
    });

    expect(result.success).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    // The warning should mention either "price list" or "Preisliste" depending on locale fallback
    expect(
      result.warnings.some(
        w => w.toLowerCase().includes("price") || w.toLowerCase().includes("preis")
      )
    ).toBe(true);
  });

  it("adds warning when no pricing configured for class", async () => {
    mockTx.priceListItem.findMany = jest.fn<any>().mockResolvedValue([]);

    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
    });

    expect(result.success).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings.some(w => w.toLowerCase().includes("pricing"))).toBe(true);
  });

  it("creates audit log when assignedBy is provided", async () => {
    await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
      assignedBy: "admin-1",
      reason: "Test assignment",
    });

    expect(mockTx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "CLASS_ASSIGNED",
          account_id: "admin-1",
          entity: "Student",
          entity_id: "student-1",
        }),
      })
    );
  });

  it("restores archived training progress instead of creating new", async () => {
    const archivedProgress = [{ id: "progress-1", class_id: "class-b", archived_at: new Date() }];
    mockTx.trainingProgress.findMany = jest.fn<any>().mockResolvedValue(archivedProgress);
    mockTx.trainingProgress.updateMany = jest.fn<any>().mockResolvedValue({ count: 1 });

    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
    });

    expect(result.success).toBe(true);
    expect(mockTx.trainingProgress.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ["progress-1"] },
        }),
        data: { archived_at: null },
      })
    );
  });
});

// ===================================    TESTS FOR removeClassFromStudent    ======================================
describe("removeClassFromStudent", () => {
  let removeClassFromStudent: typeof import("../../../../src/services/db/fahrschule/studentClassAssignment.js").removeClassFromStudent;
  let prisma: any;

  const mockStudentWithClass = {
    id: "student-1",
    first_name: "John",
    last_name: "Doe",
    branch_id: "branch-1",
    price_list_id: "price-list-1",
    classes: [{ id: "class-b", name: "Class B" }],
  };

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const module = await import("../../../../src/services/db/fahrschule/studentClassAssignment.js");
    removeClassFromStudent = module.removeClassFromStudent;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue(mockStudentWithClass);
    mockTx.student.update = jest.fn<any>().mockResolvedValue(mockStudentWithClass);
    mockTx.class.findUnique = jest.fn<any>().mockResolvedValue({ id: "class-b", name: "Class B" });
    mockTx.trainingProgress.updateMany = jest.fn<any>().mockResolvedValue({ count: 1 });
    mockTx.studentDocument.updateMany = jest.fn<any>().mockResolvedValue({ count: 0 });
    mockTx.trainingAppointment.count = jest.fn<any>().mockResolvedValue(0);
    mockTx.auditLog.create = jest.fn<any>().mockResolvedValue({});
  });

  it("throws NotFoundError if student does not exist", async () => {
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue(null);

    await expect(
      removeClassFromStudent({
        studentId: "non-existent",
        classId: "class-b",
      })
    ).rejects.toThrow(/not.*found/i);
  });

  it("throws BadRequestError if class is not assigned to student", async () => {
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudentWithClass,
      classes: [], // No classes assigned
    });

    await expect(
      removeClassFromStudent({
        studentId: "student-1",
        classId: "class-b",
      })
    ).rejects.toThrow(/not.*assigned/i);
  });

  it("throws BadRequestError when trying to remove the student's only class", async () => {
    // Student has only one class assigned
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudentWithClass,
      classes: [{ id: "class-b", name: "Class B" }], // Only one class
    });

    await expect(
      removeClassFromStudent({
        studentId: "student-1",
        classId: "class-b",
      })
    ).rejects.toThrow(/cannot.*remove.*last|only.*class|deactivate/i);
  });

  it("successfully removes a class from student", async () => {
    // Ensure student has multiple classes so removal is allowed
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudentWithClass,
      classes: [
        { id: "class-b", name: "Class B" },
        { id: "class-a", name: "Class A" },
      ],
    });

    const result = await removeClassFromStudent({
      studentId: "student-1",
      classId: "class-b",
      removedBy: "admin-1",
    });

    expect(result.success).toBe(true);
    expect(result.studentId).toBe("student-1");
    expect(result.removedClassId).toBe("class-b");
  });

  it("archives training progress when removing class", async () => {
    // Ensure student has multiple classes so removal is allowed
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudentWithClass,
      classes: [
        { id: "class-b", name: "Class B" },
        { id: "class-a", name: "Class A" },
      ],
    });

    await removeClassFromStudent({
      studentId: "student-1",
      classId: "class-b",
    });

    expect(mockTx.trainingProgress.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          student_id: "student-1",
          class_id: "class-b",
          archived_at: null,
        }),
        data: expect.objectContaining({
          archived_at: expect.any(Date),
        }),
      })
    );
  });

  it("adds warning when student has future appointments for class", async () => {
    // Ensure student has multiple classes so removal is allowed
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudentWithClass,
      classes: [
        { id: "class-b", name: "Class B" },
        { id: "class-a", name: "Class A" },
      ],
    });
    mockTx.trainingAppointment.count = jest.fn<any>().mockResolvedValue(3);

    const result = await removeClassFromStudent({
      studentId: "student-1",
      classId: "class-b",
    });

    expect(result.success).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    // Verify that a warning is returned as a non-empty string
    expect(result.warnings.every(w => typeof w === "string" && w.length > 0)).toBe(true);
  });

  it("archives documents when archiveDocuments is true", async () => {
    // Ensure student has multiple classes so removal is allowed
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudentWithClass,
      classes: [
        { id: "class-b", name: "Class B" },
        { id: "class-a", name: "Class A" },
      ],
    });

    await removeClassFromStudent({
      studentId: "student-1",
      classId: "class-b",
      archiveDocuments: true,
    });

    expect(mockTx.studentDocument.updateMany).toHaveBeenCalled();
  });

  it("does not archive documents when archiveDocuments is false", async () => {
    // Ensure student has multiple classes so removal is allowed
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudentWithClass,
      classes: [
        { id: "class-b", name: "Class B" },
        { id: "class-a", name: "Class A" },
      ],
    });

    await removeClassFromStudent({
      studentId: "student-1",
      classId: "class-b",
      archiveDocuments: false,
    });

    expect(mockTx.studentDocument.updateMany).not.toHaveBeenCalled();
  });

  it("creates audit log when removedBy is provided", async () => {
    // Ensure student has multiple classes so removal is allowed
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudentWithClass,
      classes: [
        { id: "class-b", name: "Class B" },
        { id: "class-a", name: "Class A" },
      ],
    });

    await removeClassFromStudent({
      studentId: "student-1",
      classId: "class-b",
      removedBy: "admin-1",
      reason: "Test removal",
    });

    expect(mockTx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "CLASS_REMOVED",
          account_id: "admin-1",
          entity: "Student",
          entity_id: "student-1",
        }),
      })
    );
  });
});

// ===================================    TESTS FOR replaceStudentClasses    ======================================
describe("replaceStudentClasses", () => {
  let replaceStudentClasses: typeof import("../../../../src/services/db/fahrschule/studentClassAssignment.js").replaceStudentClasses;
  let prisma: any;
  let validateClasses: any;

  const mockStudentWithClasses = {
    id: "student-1",
    first_name: "John",
    last_name: "Doe",
    branch_id: "branch-1",
    price_list_id: "price-list-1",
    classes: [{ id: "class-a", name: "Class A" }],
  };

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const classesModule = await import("../../../../src/services/db/fahrschule/classes.js");
    validateClasses = classesModule.validateClasses;
    const module = await import("../../../../src/services/db/fahrschule/studentClassAssignment.js");
    replaceStudentClasses = module.replaceStudentClasses;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup for getting current student (outside transaction)
    prisma.student.findUnique = jest.fn<any>().mockResolvedValue(mockStudentWithClasses);

    // Setup transaction mocks
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue(mockStudentWithClasses);
    mockTx.student.update = jest.fn<any>().mockResolvedValue(mockStudentWithClasses);
    mockTx.class.findMany = jest.fn<any>().mockResolvedValue([{ id: "class-b", name: "Class B" }]);
    // class.findUnique needs to return class with chapters array for transferTheoryProgressFromExistingClasses
    mockTx.class.findUnique = jest.fn<any>().mockResolvedValue({
      id: "class-b",
      name: "Class B",
      chapters: [], // No chapters by default - no theory transfer
    });
    mockTx.trainingHours.findMany = jest
      .fn<any>()
      .mockResolvedValue([
        { id: "th-1", class_id: "class-b", type: "THEORY", mandatory_hours: 14 },
      ]);
    mockTx.trainingProgress.findMany = jest.fn<any>().mockResolvedValue([]);
    mockTx.trainingProgress.updateMany = jest.fn<any>().mockResolvedValue({ count: 1 });
    mockTx.priceListItem.findMany = jest
      .fn<any>()
      .mockResolvedValue([{ class_id: "class-b", class: { name: "Class B" } }]);
    mockTx.studentDocument.updateMany = jest.fn<any>().mockResolvedValue({ count: 0 });
    mockTx.trainingAppointment.count = jest.fn<any>().mockResolvedValue(0);
    mockTx.auditLog.create = jest.fn<any>().mockResolvedValue({});
    mockTx.chapterCompletion.findMany = jest.fn<any>().mockResolvedValue([]);
    mockTx.chapterCompletion.createMany = jest.fn<any>().mockResolvedValue({ count: 0 });

    (validateClasses as jest.Mock<any>).mockResolvedValue(undefined);
    prisma.documentTemplate.findFirst = jest.fn<any>().mockResolvedValue(null);
  });

  it("adds new classes and removes old ones", async () => {
    // Student must have at least 2 classes so after removing one, they still have at least 1
    const multiClassStudent = {
      ...mockStudentWithClasses,
      classes: [
        { id: "class-a", name: "Class A" },
        { id: "class-c", name: "Class C" },
      ],
    };
    prisma.student.findUnique = jest.fn<any>().mockResolvedValue(multiClassStudent);
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue(multiClassStudent);

    const result = await replaceStudentClasses({
      studentId: "student-1",
      classIds: ["class-b", "class-c"], // Keep class-c, add class-b, remove class-a
      performedBy: "admin-1",
    });

    expect(result.success).toBe(true);
    expect(result.addedClasses).toContain("class-b");
    expect(result.removedClasses).toContain("class-a");
  });

  it("throws error when trying to remove all classes (empty array)", async () => {
    await expect(
      replaceStudentClasses({
        studentId: "student-1",
        classIds: [],
        performedBy: "admin-1",
      })
    ).rejects.toThrow(/cannot.*remove.*last|only.*class|deactivate/i);
  });

  it("does nothing when classes are the same", async () => {
    const result = await replaceStudentClasses({
      studentId: "student-1",
      classIds: ["class-a"], // Same as current
      performedBy: "admin-1",
    });

    expect(result.success).toBe(true);
    expect(result.addedClasses).toHaveLength(0);
    expect(result.removedClasses).toHaveLength(0);
  });

  it("validates new classes exist", async () => {
    (validateClasses as jest.Mock<any>).mockRejectedValue(new Error("Class not found"));

    await expect(
      replaceStudentClasses({
        studentId: "student-1",
        classIds: ["invalid-class"],
      })
    ).rejects.toThrow(/Class not found/);
  });

  it("aggregates warnings from both add and remove operations", async () => {
    // Student has multiple classes so we can remove one
    prisma.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudentWithClasses,
      classes: [
        { id: "class-a", name: "Class A" },
        { id: "class-c", name: "Class C" },
      ],
    });
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue({
      ...mockStudentWithClasses,
      classes: [
        { id: "class-a", name: "Class A" },
        { id: "class-c", name: "Class C" },
      ],
    });
    // Setup warning conditions
    mockTx.priceListItem.findMany = jest.fn<any>().mockResolvedValue([]); // No pricing - warning
    mockTx.trainingAppointment.count = jest.fn<any>().mockResolvedValue(2); // Future appointments - warning

    const result = await replaceStudentClasses({
      studentId: "student-1",
      classIds: ["class-b"], // Replace both classes with class-b
      performedBy: "admin-1",
    });

    expect(result.success).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});

// ===================================    TESTS FOR Localization    ======================================
describe("Localization", () => {
  let assignClassesToStudent: typeof import("../../../../src/services/db/fahrschule/studentClassAssignment.js").assignClassesToStudent;
  let removeClassFromStudent: typeof import("../../../../src/services/db/fahrschule/studentClassAssignment.js").removeClassFromStudent;
  let prisma: any;
  let validateClasses: any;

  const mockStudent = {
    id: "student-1",
    first_name: "John",
    last_name: "Doe",
    branch_id: "branch-1",
    price_list_id: null, // No price list to trigger warning
    classes: [
      { id: "class-b", name: "Class B" },
      { id: "class-a", name: "Class A" },
    ], // Multiple classes so removal is allowed
  };

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const classesModule = await import("../../../../src/services/db/fahrschule/classes.js");
    validateClasses = classesModule.validateClasses;
    const module = await import("../../../../src/services/db/fahrschule/studentClassAssignment.js");
    assignClassesToStudent = module.assignClassesToStudent;
    removeClassFromStudent = module.removeClassFromStudent;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue(mockStudent);
    mockTx.student.update = jest.fn<any>().mockResolvedValue(mockStudent);
    mockTx.class.findMany = jest.fn<any>().mockResolvedValue([{ id: "class-c", name: "Class C" }]);
    // class.findUnique needs to return class with chapters array for transferTheoryProgressFromExistingClasses
    mockTx.class.findUnique = jest.fn<any>().mockResolvedValue({
      id: "class-c",
      name: "Class C",
      chapters: [], // No chapters by default - no theory transfer
    });
    mockTx.trainingHours.findMany = jest
      .fn<any>()
      .mockResolvedValue([
        { id: "th-1", class_id: "class-c", type: "THEORY", mandatory_hours: 14 },
      ]);
    mockTx.trainingProgress.findMany = jest.fn<any>().mockResolvedValue([]);
    mockTx.priceListItem.findMany = jest.fn<any>().mockResolvedValue([]);
    mockTx.trainingAppointment.count = jest.fn<any>().mockResolvedValue(5);
    mockTx.trainingProgress.updateMany = jest.fn<any>().mockResolvedValue({ count: 1 });
    mockTx.studentDocument.updateMany = jest.fn<any>().mockResolvedValue({ count: 0 });
    mockTx.auditLog.create = jest.fn<any>().mockResolvedValue({});
    mockTx.chapterCompletion.findMany = jest.fn<any>().mockResolvedValue([]);
    mockTx.chapterCompletion.createMany = jest.fn<any>().mockResolvedValue({ count: 0 });

    (validateClasses as jest.Mock<any>).mockResolvedValue(undefined);
    prisma.documentTemplate.findFirst = jest.fn<any>().mockResolvedValue(null);
  });

  it("generates warnings with language parameter 'en'", async () => {
    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-c"],
      language: "en",
    });

    // Verify warnings are generated when language is specified
    expect(result.warnings.length).toBeGreaterThan(0);
    // Verify at least one warning is a non-empty string
    expect(result.warnings.every(w => typeof w === "string" && w.length > 0)).toBe(true);
  });

  it("generates warnings with language parameter 'de'", async () => {
    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-c"],
      language: "de",
    });

    // Verify warnings are generated when German language is specified
    expect(result.warnings.length).toBeGreaterThan(0);
    // Verify at least one warning is a non-empty string
    expect(result.warnings.every(w => typeof w === "string" && w.length > 0)).toBe(true);
  });

  it("generates localized warnings for future appointments in removeClassFromStudent", async () => {
    const resultEn = await removeClassFromStudent({
      studentId: "student-1",
      classId: "class-b",
      language: "en",
    });

    // Verify warning is generated with EN language
    expect(resultEn.warnings.length).toBeGreaterThan(0);
    expect(resultEn.warnings.every(w => typeof w === "string" && w.length > 0)).toBe(true);

    // Reset for German test
    jest.clearAllMocks();
    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue(mockStudent);
    mockTx.student.update = jest.fn<any>().mockResolvedValue(mockStudent);
    mockTx.class.findUnique = jest.fn<any>().mockResolvedValue({ id: "class-b", name: "Class B" });
    mockTx.trainingProgress.updateMany = jest.fn<any>().mockResolvedValue({ count: 1 });
    mockTx.studentDocument.updateMany = jest.fn<any>().mockResolvedValue({ count: 0 });
    mockTx.trainingAppointment.count = jest.fn<any>().mockResolvedValue(5);
    mockTx.auditLog.create = jest.fn<any>().mockResolvedValue({});

    const resultDe = await removeClassFromStudent({
      studentId: "student-1",
      classId: "class-b",
      language: "de",
    });

    // Verify warning is generated with DE language
    expect(resultDe.warnings.length).toBeGreaterThan(0);
    expect(resultDe.warnings.every(w => typeof w === "string" && w.length > 0)).toBe(true);
  });
});

// ===================================    TESTS FOR Theory Progress Transfer    ======================================
describe("Theory Progress Transfer", () => {
  let assignClassesToStudent: typeof import("../../../../src/services/db/fahrschule/studentClassAssignment.js").assignClassesToStudent;
  let prisma: any;
  let validateClasses: any;

  const mockStudentWithExistingClasses = {
    id: "student-1",
    first_name: "John",
    last_name: "Doe",
    branch_id: "branch-1",
    price_list_id: "price-list-1",
    classes: [{ id: "class-a", name: "Class A" }], // Has Class A already
  };

  const mockNewClassWithSharedChapters = {
    id: "class-b",
    name: "Class B",
    chapters: [
      {
        id: "chapter-1",
        name: "Basic Traffic Rules",
        classes: [
          { id: "class-a", name: "Class A" },
          { id: "class-b", name: "Class B" },
        ],
      },
      {
        id: "chapter-2",
        name: "Road Signs",
        classes: [
          { id: "class-a", name: "Class A" },
          { id: "class-b", name: "Class B" },
        ],
      },
      { id: "chapter-3", name: "Class B Specific", classes: [{ id: "class-b", name: "Class B" }] }, // Only for Class B
    ],
  };

  const mockExistingChapterCompletions = [
    {
      chapter_id: "chapter-1",
      class: { name: "Class A" },
      lesson_attendance: { id: "attendance-1" },
    },
    {
      chapter_id: "chapter-2",
      class: { name: "Class A" },
      lesson_attendance: { id: "attendance-2" },
    },
    // Note: chapter-3 not completed - it's Class B specific
  ];

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    const classesModule = await import("../../../../src/services/db/fahrschule/classes.js");
    validateClasses = classesModule.validateClasses;
    const module = await import("../../../../src/services/db/fahrschule/studentClassAssignment.js");
    assignClassesToStudent = module.assignClassesToStudent;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockTx.student.findUnique = jest.fn<any>().mockResolvedValue(mockStudentWithExistingClasses);
    mockTx.student.update = jest.fn<any>().mockResolvedValue(mockStudentWithExistingClasses);
    mockTx.class.findMany = jest.fn<any>().mockResolvedValue([{ id: "class-b", name: "Class B" }]);
    mockTx.class.findUnique = jest.fn<any>().mockResolvedValue(mockNewClassWithSharedChapters);
    mockTx.trainingHours.findMany = jest.fn<any>().mockResolvedValue([
      { id: "th-1", class_id: "class-b", type: "THEORY", mandatory_hours: 14 },
      { id: "th-2", class_id: "class-b", type: "PRACTICAL", mandatory_hours: 12 },
    ]);
    mockTx.trainingProgress.findMany = jest.fn<any>().mockResolvedValue([]);
    mockTx.trainingProgress.updateMany = jest.fn<any>().mockResolvedValue({ count: 1 });
    mockTx.priceListItem.findMany = jest
      .fn<any>()
      .mockResolvedValue([{ class_id: "class-b", class: { name: "Class B" } }]);
    mockTx.auditLog.create = jest.fn<any>().mockResolvedValue({});

    // Set up chapter completion mocks for theory transfer
    mockTx.chapterCompletion.findMany = jest
      .fn<any>()
      .mockResolvedValueOnce(mockExistingChapterCompletions) // First call: get existing completions from other classes
      .mockResolvedValueOnce([]); // Second call: check if already completed for new class
    mockTx.chapterCompletion.createMany = jest.fn<any>().mockResolvedValue({ count: 2 });

    (validateClasses as jest.Mock<any>).mockResolvedValue(undefined);
    prisma.documentTemplate.findFirst = jest.fn<any>().mockResolvedValue(null);
  });

  it("transfers theory progress from existing classes to new class", async () => {
    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
    });

    expect(result.success).toBe(true);
    expect(result.theoryProgressTransferred).toHaveLength(1);
    expect(result.theoryProgressTransferred[0].classId).toBe("class-b");
    expect(result.theoryProgressTransferred[0].className).toBe("Class B");
    expect(result.theoryProgressTransferred[0].chaptersTransferred).toBe(2); // chapter-1 and chapter-2
    expect(result.theoryProgressTransferred[0].sourceClasses).toContain("Class A");
  });

  it("creates chapter completion records for transferred chapters", async () => {
    await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
    });

    // Verify chapterCompletion.createMany was called with correct data
    expect(mockTx.chapterCompletion.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({
            student_id: "student-1",
            class_id: "class-b",
            chapter_id: "chapter-1",
            lesson_attendance_id: "attendance-1",
          }),
          expect.objectContaining({
            student_id: "student-1",
            class_id: "class-b",
            chapter_id: "chapter-2",
            lesson_attendance_id: "attendance-2",
          }),
        ]),
        skipDuplicates: true,
      })
    );
  });

  it("updates training progress with transferred hours", async () => {
    await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
    });

    // Verify trainingProgress.updateMany was called to increment completed hours
    expect(mockTx.trainingProgress.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          student_id: "student-1",
          class_id: "class-b",
          type: "THEORY",
        }),
        data: {
          completed_hours: { increment: 2 },
        },
      })
    );
  });

  it("adds info warning about transferred progress", async () => {
    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
      language: "en",
    });

    // Should have a warning about transferred progress
    const transferWarning = result.warnings.find(
      w => w.includes("transferred") || w.includes("Theory") || w.includes("lesson")
    );
    expect(transferWarning).toBeDefined();
  });

  it("does not transfer progress when no shared chapters exist", async () => {
    // Class with no shared chapters
    mockTx.class.findUnique = jest.fn<any>().mockResolvedValue({
      id: "class-c",
      name: "Class C",
      chapters: [
        {
          id: "chapter-unique",
          name: "Unique Chapter",
          classes: [{ id: "class-c", name: "Class C" }],
        },
      ],
    });
    mockTx.chapterCompletion.findMany = jest.fn<any>().mockResolvedValue([]);

    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-c"],
    });

    expect(result.theoryProgressTransferred).toHaveLength(0);
    expect(mockTx.chapterCompletion.createMany).not.toHaveBeenCalled();
  });

  it("does not transfer progress when class has no chapters", async () => {
    mockTx.class.findUnique = jest.fn<any>().mockResolvedValue({
      id: "class-d",
      name: "Class D",
      chapters: [], // No chapters
    });

    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-d"],
    });

    expect(result.theoryProgressTransferred).toHaveLength(0);
  });

  it("does not duplicate transfer if chapter already completed for new class", async () => {
    // Simulate chapter-1 already completed for class-b
    mockTx.chapterCompletion.findMany = jest
      .fn<any>()
      .mockResolvedValueOnce(mockExistingChapterCompletions) // From other classes
      .mockResolvedValueOnce([{ chapter_id: "chapter-1" }]); // Already completed for class-b

    const result = await assignClassesToStudent({
      studentId: "student-1",
      classIds: ["class-b"],
    });

    // Only chapter-2 should be transferred, not chapter-1
    expect(result.theoryProgressTransferred[0].chaptersTransferred).toBe(1);
  });
});
