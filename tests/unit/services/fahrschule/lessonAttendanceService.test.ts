import { jest } from "@jest/globals";
import { BadRequestError, NotFoundError } from "../../../../src/middleware/appError.js";

// Mock prisma client
const mockPrisma = {
  lesson: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  lessonAttendance: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    updateMany: jest.fn() as jest.Mock<any>,
    createMany: jest.fn() as jest.Mock<any>,
    count: jest.fn() as jest.Mock<any>,
  },
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  trainingProgress: {
    findFirst: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  chapterCompletion: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    deleteMany: jest.fn() as jest.Mock<any>,
  },
  file: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  $transaction: jest.fn() as jest.Mock<any>,
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock robust file operations
const mockRobustDeleteFile = jest.fn() as jest.Mock<any>;
jest.unstable_mockModule("../../../../src/services/files/robustFileOps.js", () => ({
  robustDeleteFile: mockRobustDeleteFile,
  uploadWithCleanup: jest.fn(),
}));

// Mock admin notification helper
const mockNotifyFileOperationError = jest.fn() as jest.Mock<any>;
jest.unstable_mockModule("../../../../src/utils/admin-notification-helper.js", () => ({
  notifyFileOperationError: mockNotifyFileOperationError,
}));

const mockServiceMessages = {
  validation: {
    recordNotFound: (entity: string) => `${entity} not found`,
    fieldRequired: (field: string) => `${field} is required`,
    invalidStatus: (entity: string, status: string) =>
      `Cannot perform action on ${entity} - current status is ${status}`,
    cannotModifySignedAttendance: () =>
      "Cannot change attendance status - student has already signed as present",
    lessonCompletedOrCancelled: (status: string) =>
      `Cannot modify attendance - lesson is ${status}`,
    cannotSignBeforeLessonStart: () => "Cannot sign attendance before the lesson has started",
    cannotRemoveSignedStudent: () =>
      "Cannot remove student from lesson - they have already signed their attendance",
  },
};
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  serviceMessages: mockServiceMessages,
  createServiceMessages: () => mockServiceMessages,
}));

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/regulatoryValidationService.js",
  () => ({
    validateSigningWindow: jest.fn(),
  })
);

describe("Lesson Attendance Service", () => {
  let attendanceService: any;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    attendanceService = await import(
      "../../../../src/services/db/fahrschule/lessonAttendanceService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getAttendancesByLessonService", () => {
    it("should return all attendances for a lesson", async () => {
      const mockLesson = { id: "lesson-1", deleted_at: null };
      const mockAttendances = [
        {
          id: "att-1",
          lesson_id: "lesson-1",
          student_id: "student-1",
          status: "PENDING",
          student: { id: "student-1", image: null },
          signature: null,
          lesson: {
            id: "lesson-1",
            description: "Test",
            start: new Date(),
            end: new Date(),
            status: "SCHEDULED",
          },
        },
        {
          id: "att-2",
          lesson_id: "lesson-1",
          student_id: "student-2",
          status: "PRESENT",
          student: { id: "student-2", image: null },
          signature: null,
          lesson: {
            id: "lesson-1",
            description: "Test",
            start: new Date(),
            end: new Date(),
            status: "SCHEDULED",
          },
        },
      ];

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.lessonAttendance.findMany as jest.Mock<any>).mockResolvedValue(mockAttendances);

      const result = await attendanceService.getAttendancesByLessonService("lesson-1");

      expect(result).toEqual(mockAttendances);
      expect(prisma.lesson.findUnique).toHaveBeenCalledWith({
        where: { id: "lesson-1", deleted_at: null },
      });
      expect(prisma.lessonAttendance.findMany).toHaveBeenCalledWith({
        where: {
          lesson_id: "lesson-1",
          deleted_at: null,
        },
        include: expect.any(Object),
        orderBy: { created_at: "asc" },
      });
    });

    it("should throw BadRequestError when lessonId is empty", async () => {
      await expect(attendanceService.getAttendancesByLessonService("")).rejects.toThrow(
        BadRequestError
      );
      await expect(attendanceService.getAttendancesByLessonService("")).rejects.toThrow(
        "lessonId is required"
      );
    });

    it("should throw NotFoundError when lesson does not exist", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await expect(attendanceService.getAttendancesByLessonService("non-existent")).rejects.toThrow(
        NotFoundError
      );
      await expect(attendanceService.getAttendancesByLessonService("non-existent")).rejects.toThrow(
        "Lesson not found"
      );
    });
  });

  describe("getAttendanceService", () => {
    it("should return a single attendance record", async () => {
      const mockAttendance = {
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        status: "PENDING",
        student: { id: "student-1", image: null },
        signature: null,
        lesson: {
          id: "lesson-1",
          description: "Test",
          start: new Date(),
          end: new Date(),
          status: "SCHEDULED",
        },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(mockAttendance);

      const result = await attendanceService.getAttendanceService("att-1");

      expect(result).toEqual(mockAttendance);
      expect(prisma.lessonAttendance.findUnique).toHaveBeenCalledWith({
        where: { id: "att-1", deleted_at: null },
        include: expect.any(Object),
      });
    });

    it("should throw BadRequestError when attendanceId is empty", async () => {
      await expect(attendanceService.getAttendanceService("")).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError when attendance does not exist", async () => {
      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await expect(attendanceService.getAttendanceService("non-existent")).rejects.toThrow(
        NotFoundError
      );
    });
  });

  describe("updateAttendanceService", () => {
    const mockExisting = {
      id: "att-1",
      lesson_id: "lesson-1",
      student_id: "student-1",
      status: "PENDING",
      deleted_at: null,
      lesson: { status: "SCHEDULED", chapters: [] },
    };

    it("should update attendance status", async () => {
      const updatedAttendance = {
        ...mockExisting,
        status: "PRESENT",
        student: { id: "student-1", image: null },
        signature: null,
        lesson: {
          id: "lesson-1",
          description: "Test",
          start: new Date(),
          end: new Date(),
          status: "SCHEDULED",
        },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(mockExisting);
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue(updatedAttendance);

      const result = await attendanceService.updateAttendanceService("att-1", {
        status: "PRESENT",
      });

      expect(result.status).toBe("PRESENT");
      expect(prisma.lessonAttendance.update).toHaveBeenCalledWith({
        where: { id: "att-1" },
        data: { status: "PRESENT" },
        include: expect.any(Object),
      });
    });

    it("should throw BadRequestError when attendanceId is empty", async () => {
      await expect(
        attendanceService.updateAttendanceService("", { status: "PRESENT" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError when attendance does not exist", async () => {
      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await expect(
        attendanceService.updateAttendanceService("non-existent", { status: "PRESENT" })
      ).rejects.toThrow(NotFoundError);
    });

    it("should reject status change when attendance has been signed", async () => {
      const signedAttendance = {
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        status: "PRESENT",
        signature_id: "sig-1",
        deleted_at: null,
        lesson: { status: "SCHEDULED", chapters: [] },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(signedAttendance);

      await expect(
        attendanceService.updateAttendanceService("att-1", { status: "ABSENT" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should reject status change when lesson is completed", async () => {
      const completedLessonAttendance = {
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        status: "PENDING",
        deleted_at: null,
        lesson: { status: "COMPLETED", chapters: [] },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(
        completedLessonAttendance
      );

      await expect(
        attendanceService.updateAttendanceService("att-1", { status: "PRESENT" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should reject status change when lesson is cancelled", async () => {
      const cancelledLessonAttendance = {
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        status: "PENDING",
        deleted_at: null,
        lesson: { status: "CANCELLED", chapters: [] },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(
        cancelledLessonAttendance
      );

      await expect(
        attendanceService.updateAttendanceService("att-1", { status: "PRESENT" })
      ).rejects.toThrow(BadRequestError);
    });
  });

  describe("signAttendanceService", () => {
    // Lesson that started in the past
    const pastDate = new Date(Date.now() - 3600000); // 1 hour ago
    const futureDate = new Date(Date.now() + 3600000); // 1 hour in future

    const mockExisting = {
      id: "att-1",
      lesson_id: "lesson-1",
      student_id: "student-1",
      status: "PENDING",
      signature: null,
      signature_id: null,
      progress_counted: false,
      deleted_at: null,
      lesson: {
        start: pastDate,
        status: "SCHEDULED",
        chapters: [],
      },
    };

    const mockFile = {
      id: "file-1",
      filename: "signature.png",
      mime_type: "image/png",
    };

    it("should sign attendance with signature file and auto-change status from AUSSTEHEND to ANWESEND", async () => {
      const signedAttendance = {
        ...mockExisting,
        status: "PRESENT", // Status should change from AUSSTEHEND to ANWESEND
        signature_id: "file-1",
        signed_at: new Date(),
        signature: mockFile,
        student: { id: "student-1", image: null },
        lesson: {
          id: "lesson-1",
          description: "Test",
          start: pastDate,
          end: new Date(),
          status: "SCHEDULED",
        },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(mockExisting);
      (prisma.file.findUnique as jest.Mock<any>).mockResolvedValue(mockFile);
      // Mock transaction since status change + signing triggers progress counting
      (prisma.$transaction as jest.Mock<any>).mockImplementation(async (callback: any) => {
        const txClient = {
          lessonAttendance: {
            update: (jest.fn() as jest.Mock<any>).mockResolvedValue(signedAttendance),
          },
          student: {
            findUnique: (jest.fn() as jest.Mock<any>).mockResolvedValue({ classes: [] }),
          },
          chapterCompletion: {
            findUnique: (jest.fn() as jest.Mock<any>).mockResolvedValue(null),
            create: (jest.fn() as jest.Mock<any>).mockResolvedValue({}),
          },
          trainingProgress: {
            findFirst: (jest.fn() as jest.Mock<any>).mockResolvedValue(null),
          },
        };
        return callback(txClient);
      });

      const result = await attendanceService.signAttendanceService("att-1", "file-1");

      expect(result.signature_id).toBe("file-1");
      expect(result.status).toBe("PRESENT");
      expect(result.signature).toEqual(mockFile);
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it("should reject signing when status is ABWESEND", async () => {
      const absentAttendance = {
        ...mockExisting,
        status: "ABSENT",
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(absentAttendance);

      await expect(attendanceService.signAttendanceService("att-1", "file-1")).rejects.toThrow(
        BadRequestError
      );
    });

    it("should reject signing when status is ENTSCHULDIGT", async () => {
      const excusedAttendance = {
        ...mockExisting,
        status: "EXCUSED",
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(excusedAttendance);

      await expect(attendanceService.signAttendanceService("att-1", "file-1")).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw BadRequestError when attendanceId is empty", async () => {
      await expect(attendanceService.signAttendanceService("", "file-1")).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw BadRequestError when signatureId is empty", async () => {
      await expect(attendanceService.signAttendanceService("att-1", "")).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw NotFoundError when attendance does not exist", async () => {
      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await expect(
        attendanceService.signAttendanceService("non-existent", "file-1")
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError when signature file does not exist", async () => {
      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(mockExisting);
      (prisma.file.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await expect(
        attendanceService.signAttendanceService("att-1", "non-existent-file")
      ).rejects.toThrow(NotFoundError);
      await expect(
        attendanceService.signAttendanceService("att-1", "non-existent-file")
      ).rejects.toThrow("Signature file not found");
    });

    it("should reject signing before lesson start time", async () => {
      const futureLessonAttendance = {
        ...mockExisting,
        lesson: {
          start: futureDate,
          status: "SCHEDULED",
          chapters: [],
        },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(
        futureLessonAttendance
      );

      await expect(attendanceService.signAttendanceService("att-1", "file-1")).rejects.toThrow(
        BadRequestError
      );
    });

    it("should reject signing when lesson is completed", async () => {
      const completedLessonAttendance = {
        ...mockExisting,
        lesson: {
          start: pastDate,
          status: "COMPLETED",
          chapters: [],
        },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(
        completedLessonAttendance
      );

      await expect(attendanceService.signAttendanceService("att-1", "file-1")).rejects.toThrow(
        BadRequestError
      );
    });

    it("should reject signing when lesson is cancelled", async () => {
      const cancelledLessonAttendance = {
        ...mockExisting,
        lesson: {
          start: pastDate,
          status: "CANCELLED",
          chapters: [],
        },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(
        cancelledLessonAttendance
      );

      await expect(attendanceService.signAttendanceService("att-1", "file-1")).rejects.toThrow(
        BadRequestError
      );
    });

    it("should allow re-signing with a new signature file", async () => {
      const existingSignedAttendance = {
        ...mockExisting,
        status: "PRESENT",
        signature_id: "old-file-1",
        progress_counted: true,
        lesson: {
          start: pastDate,
          status: "SCHEDULED",
          chapters: [],
        },
      };

      const newFile = {
        id: "new-file-1",
        filename: "new-signature.png",
        mime_type: "image/png",
      };

      const resignedAttendance = {
        ...existingSignedAttendance,
        signature_id: "new-file-1",
        signed_at: new Date(),
        signature: newFile,
        student: { id: "student-1", image: null },
        lesson: {
          id: "lesson-1",
          description: "Test",
          start: pastDate,
          end: new Date(),
          status: "SCHEDULED",
        },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(
        existingSignedAttendance
      );
      (prisma.file.findUnique as jest.Mock<any>).mockResolvedValue(newFile);
      // Mock transaction - re-signing should not count progress again
      (prisma.$transaction as jest.Mock<any>).mockImplementation(async (callback: any) => {
        const txClient = {
          lessonAttendance: {
            update: (jest.fn() as jest.Mock<any>).mockResolvedValue(resignedAttendance),
          },
          student: {
            findUnique: (jest.fn() as jest.Mock<any>).mockResolvedValue({ classes: [] }),
          },
          chapterCompletion: {
            findUnique: (jest.fn() as jest.Mock<any>).mockResolvedValue(null),
            create: (jest.fn() as jest.Mock<any>).mockResolvedValue({}),
          },
          trainingProgress: {
            findFirst: (jest.fn() as jest.Mock<any>).mockResolvedValue(null),
          },
        };
        return callback(txClient);
      });

      const result = await attendanceService.signAttendanceService("att-1", "new-file-1");

      expect(result.signature_id).toBe("new-file-1");
    });
  });

  describe("updateAndSignAttendanceService", () => {
    const mockExisting = {
      id: "att-1",
      lesson_id: "lesson-1",
      student_id: "student-1",
      status: "PENDING",
      signature: null,
      signature_id: null,
      progress_counted: false,
      deleted_at: null,
      lesson: {
        chapters: [],
      },
    };

    const mockFile = {
      id: "file-1",
      filename: "signature.png",
      mime_type: "image/png",
    };

    it("should update status and sign in one operation", async () => {
      const updatedAndSigned = {
        ...mockExisting,
        status: "PRESENT",
        signature_id: "file-1",
        signed_at: new Date(),
        signature: mockFile,
        student: { id: "student-1", image: null },
        lesson: {
          id: "lesson-1",
          description: "Test",
          start: new Date(),
          end: new Date(),
          status: "SCHEDULED",
        },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(mockExisting);
      (prisma.file.findUnique as jest.Mock<any>).mockResolvedValue(mockFile);
      // Mock transaction since status=ANWESEND + signature triggers progress counting
      (prisma.$transaction as jest.Mock<any>).mockImplementation(async (callback: any) => {
        const txClient = {
          lessonAttendance: {
            update: (jest.fn() as jest.Mock<any>).mockResolvedValue(updatedAndSigned),
          },
          student: {
            findUnique: (jest.fn() as jest.Mock<any>).mockResolvedValue({ classes: [] }),
          },
        };
        return callback(txClient);
      });

      const result = await attendanceService.updateAndSignAttendanceService(
        "att-1",
        { status: "PRESENT" },
        "file-1"
      );

      expect(result.status).toBe("PRESENT");
      expect(result.signature_id).toBe("file-1");
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it("should update status without signature", async () => {
      const updatedAttendance = {
        ...mockExisting,
        status: "ABSENT",
        student: { id: "student-1", image: null },
        signature: null,
        lesson: {
          id: "lesson-1",
          description: "Test",
          start: new Date(),
          end: new Date(),
          status: "SCHEDULED",
        },
      };

      (prisma.lessonAttendance.findUnique as jest.Mock<any>).mockResolvedValue(mockExisting);
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue(updatedAttendance);

      const result = await attendanceService.updateAndSignAttendanceService("att-1", {
        status: "ABSENT",
      });

      expect(result.status).toBe("ABSENT");
      expect(prisma.lessonAttendance.update).toHaveBeenCalledWith({
        where: { id: "att-1" },
        data: { status: "ABSENT" },
        include: expect.any(Object),
      });
    });
  });

  describe("bulkUpdateAttendancesService", () => {
    const mockLesson = {
      id: "lesson-1",
      deleted_at: null,
      chapters: [],
      attendances: [
        {
          id: "att-1",
          student_id: "student-1",
          status: "PENDING",
          signature_id: null,
          progress_counted: false,
        },
        {
          id: "att-2",
          student_id: "student-2",
          status: "PENDING",
          signature_id: null,
          progress_counted: false,
        },
      ],
    };
    const mockUpdatedAttendances = [
      {
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        status: "PRESENT",
        student: { id: "student-1", image: null },
        signature: null,
        lesson: {
          id: "lesson-1",
          description: "Test",
          start: new Date(),
          end: new Date(),
          status: "SCHEDULED",
        },
      },
      {
        id: "att-2",
        lesson_id: "lesson-1",
        student_id: "student-2",
        status: "ABSENT",
        student: { id: "student-2", image: null },
        signature: null,
        lesson: {
          id: "lesson-1",
          description: "Test",
          start: new Date(),
          end: new Date(),
          status: "SCHEDULED",
        },
      },
    ];

    it("should bulk update attendance statuses", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.$transaction as jest.Mock<any>).mockResolvedValue([{ count: 1 }, { count: 1 }]);
      (prisma.lessonAttendance.findMany as jest.Mock<any>).mockResolvedValue(
        mockUpdatedAttendances
      );

      const updates = [
        { studentId: "student-1", status: "PRESENT" },
        { studentId: "student-2", status: "ABSENT" },
      ];

      const result = await attendanceService.bulkUpdateAttendancesService("lesson-1", updates);

      expect(result).toHaveLength(2);
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it("should throw BadRequestError when lessonId is empty", async () => {
      await expect(
        attendanceService.bulkUpdateAttendancesService("", [
          { studentId: "student-1", status: "PRESENT" },
        ])
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError when updates array is empty", async () => {
      await expect(attendanceService.bulkUpdateAttendancesService("lesson-1", [])).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw NotFoundError when lesson does not exist", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await expect(
        attendanceService.bulkUpdateAttendancesService("non-existent", [
          { studentId: "student-1", status: "PRESENT" },
        ])
      ).rejects.toThrow(NotFoundError);
    });

    it("should reject updates when lesson is completed", async () => {
      const completedLesson = {
        id: "lesson-1",
        status: "COMPLETED",
        chapters: [],
        attendances: [
          {
            id: "att-1",
            student_id: "student-1",
            status: "PENDING",
            signature_id: null,
            progress_counted: false,
          },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(completedLesson);

      await expect(
        attendanceService.bulkUpdateAttendancesService("lesson-1", [
          { studentId: "student-1", status: "PRESENT" },
        ])
      ).rejects.toThrow(BadRequestError);
    });

    it("should reject updates when lesson is cancelled", async () => {
      const cancelledLesson = {
        id: "lesson-1",
        status: "CANCELLED",
        chapters: [],
        attendances: [
          {
            id: "att-1",
            student_id: "student-1",
            status: "PENDING",
            signature_id: null,
            progress_counted: false,
          },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(cancelledLesson);

      await expect(
        attendanceService.bulkUpdateAttendancesService("lesson-1", [
          { studentId: "student-1", status: "PRESENT" },
        ])
      ).rejects.toThrow(BadRequestError);
    });
  });

  describe("syncLessonAttendances", () => {
    it("should create attendance records for new students", async () => {
      const mockLesson = {
        id: "lesson-1",
        status: "SCHEDULED",
        chapters: [],
        students: [{ id: "student-1" }, { id: "student-2" }],
        attendances: [], // No existing attendances
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.lessonAttendance.createMany as jest.Mock<any>).mockResolvedValue({ count: 2 });

      const result = await attendanceService.syncLessonAttendances("lesson-1");

      expect(result.created).toBe(2);
      expect(result.removed).toBe(0);
      expect(prisma.lessonAttendance.createMany).toHaveBeenCalledWith({
        data: [
          { lesson_id: "lesson-1", student_id: "student-1", status: "PENDING" },
          { lesson_id: "lesson-1", student_id: "student-2", status: "PENDING" },
        ],
        skipDuplicates: true,
      });
    });

    it("should not create duplicates for existing attendances", async () => {
      const mockLesson = {
        id: "lesson-1",
        status: "SCHEDULED",
        chapters: [],
        students: [{ id: "student-1" }, { id: "student-2" }],
        attendances: [
          {
            id: "att-1",
            student_id: "student-1",
            status: "PENDING",
            signature_id: null,
            progress_counted: false,
          },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.lessonAttendance.createMany as jest.Mock<any>).mockResolvedValue({ count: 1 });

      const result = await attendanceService.syncLessonAttendances("lesson-1");

      expect(result.created).toBe(1); // Only student-2 should be created
      expect(prisma.lessonAttendance.createMany).toHaveBeenCalledWith({
        data: [{ lesson_id: "lesson-1", student_id: "student-2", status: "PENDING" }],
        skipDuplicates: true,
      });
    });

    it("should soft-delete attendance for removed students", async () => {
      const mockLesson = {
        id: "lesson-1",
        status: "SCHEDULED",
        chapters: [],
        students: [{ id: "student-1" }], // student-2 was removed
        attendances: [
          {
            id: "att-1",
            student_id: "student-1",
            status: "PENDING",
            signature_id: null,
            progress_counted: false,
          },
          {
            id: "att-2",
            student_id: "student-2",
            status: "PENDING",
            signature_id: null,
            progress_counted: false,
          },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue({});

      const result = await attendanceService.syncLessonAttendances("lesson-1");

      expect(result.removed).toBe(1);
      expect(result.removedAttendances).toHaveLength(1);
      expect(result.removedAttendances[0].studentId).toBe("student-2");
      expect(prisma.lessonAttendance.update).toHaveBeenCalledWith({
        where: { id: "att-2" },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should reverse progress when removing student with counted progress but no signature", async () => {
      // This tests the edge case where progress was counted but student never signed
      // (e.g., instructor marked as present without signature, or legacy data)
      const mockLesson = {
        id: "lesson-1",
        status: "COMPLETED",
        chapters: [
          {
            id: "chapter-1",
            classes: [{ id: "class-1" }],
          },
        ],
        students: [], // All students removed
        attendances: [
          {
            id: "att-1",
            student_id: "student-1",
            status: "PRESENT",
            signature_id: null, // No signature - can be removed
            progress_counted: true, // But progress was counted
          },
        ],
      };

      // Mock chapter completions that were created when progress was counted
      const mockChapterCompletions = [
        {
          id: "completion-1",
          student_id: "student-1",
          chapter_id: "chapter-1",
          class_id: "class-1",
        },
      ];

      const mockTrainingProgress = {
        id: "progress-1",
        student_id: "student-1",
        class_id: "class-1",
        type: "THEORY",
        completed_hours: 5,
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.chapterCompletion.findMany as jest.Mock<any>).mockResolvedValue(
        mockChapterCompletions
      );
      (prisma.chapterCompletion.deleteMany as jest.Mock<any>).mockResolvedValue({ count: 1 });
      (prisma.trainingProgress.findFirst as jest.Mock<any>).mockResolvedValue(mockTrainingProgress);
      (prisma.trainingProgress.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue({});

      const result = await attendanceService.syncLessonAttendances("lesson-1");

      expect(result.removed).toBe(1);
      expect(result.progressReversed).toBe(1);
      expect(result.removedAttendances[0].progressWasCounted).toBe(true);
      // Progress is now decremented based on actual chapter completions found
      expect(prisma.chapterCompletion.findMany).toHaveBeenCalledWith({
        where: {
          lesson_attendance_id: "att-1",
          student_id: "student-1",
        },
        select: {
          id: true,
          chapter_id: true,
          class_id: true,
        },
      });
      expect(prisma.trainingProgress.update).toHaveBeenCalledWith({
        where: { id: "progress-1" },
        data: { completed_hours: 4 }, // Decremented by 1 (1 chapter completion for class-1)
      });
      expect(prisma.chapterCompletion.deleteMany).toHaveBeenCalledWith({
        where: {
          lesson_attendance_id: "att-1",
          student_id: "student-1",
        },
      });
    });

    it("should throw NotFoundError when lesson does not exist", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await expect(attendanceService.syncLessonAttendances("non-existent")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should throw BadRequestError when trying to remove a signed student", async () => {
      const mockLesson = {
        id: "lesson-1",
        status: "SCHEDULED",
        chapters: [{ id: "chapter-1", classes: [{ id: "class-1" }] }],
        students: [], // No students - implies student-1 is being removed
        attendances: [
          {
            id: "att-1",
            student_id: "student-1",
            status: "PRESENT",
            signature_id: "sig-1", // Student has signed
            progress_counted: true,
          },
        ],
      };

      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);

      await expect(attendanceService.syncLessonAttendances("lesson-1")).rejects.toThrow(
        BadRequestError
      );
    });
  });

  describe("restoreAttendanceIfExists", () => {
    it("should restore soft-deleted attendance", async () => {
      const deletedAttendance = {
        id: "att-1",
        lesson_id: "lesson-1",
        student_id: "student-1",
        deleted_at: new Date(),
      };

      (prisma.lessonAttendance.findFirst as jest.Mock<any>).mockResolvedValue(deletedAttendance);
      (prisma.lessonAttendance.update as jest.Mock<any>).mockResolvedValue({});

      const result = await attendanceService.restoreAttendanceIfExists("lesson-1", "student-1");

      expect(result).toBe(true);
      expect(prisma.lessonAttendance.update).toHaveBeenCalledWith({
        where: { id: "att-1" },
        data: {
          deleted_at: null,
          progress_counted: false,
        },
      });
    });

    it("should return false if no deleted attendance exists", async () => {
      (prisma.lessonAttendance.findFirst as jest.Mock<any>).mockResolvedValue(null);

      const result = await attendanceService.restoreAttendanceIfExists("lesson-1", "student-1");

      expect(result).toBe(false);
      expect(prisma.lessonAttendance.update).not.toHaveBeenCalled();
    });
  });

  describe("bulkSignAttendancesService", () => {
    const mockLesson = {
      id: "lesson-1",
      start: new Date("2020-01-01"), // In the past so signing is allowed
      status: "SCHEDULED",
      chapters: [{ id: "ch-1", classes: [{ id: "class-1" }] }],
    };

    it("should throw if lessonId is missing", async () => {
      await expect(
        attendanceService.bulkSignAttendancesService("", ["s1"], "sig-1")
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw if studentIds is empty", async () => {
      await expect(
        attendanceService.bulkSignAttendancesService("lesson-1", [], "sig-1")
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw if lesson not found", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await expect(
        attendanceService.bulkSignAttendancesService("lesson-1", ["s1"], "sig-1")
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw if lesson is locked (COMPLETED)", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue({
        ...mockLesson,
        status: "COMPLETED",
      });

      await expect(
        attendanceService.bulkSignAttendancesService("lesson-1", ["s1"], "sig-1")
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw if lesson has not started yet", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue({
        ...mockLesson,
        start: new Date("2099-12-31"), // Future date
      });

      await expect(
        attendanceService.bulkSignAttendancesService("lesson-1", ["s1"], "sig-1")
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw if signature file not found", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.file.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await expect(
        attendanceService.bulkSignAttendancesService("lesson-1", ["s1"], "sig-1")
      ).rejects.toThrow(NotFoundError);
    });

    it("should sign eligible attendances and skip ineligible ones", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.file.findUnique as jest.Mock<any>).mockResolvedValue({ id: "sig-1" });

      // Two attendances: one PENDING (eligible), one ABSENT (skip)
      (prisma.lessonAttendance.findMany as jest.Mock<any>).mockResolvedValue([
        {
          id: "att-1",
          student_id: "s1",
          status: "PENDING",
          signature_id: null,
          progress_counted: false,
        },
        {
          id: "att-2",
          student_id: "s2",
          status: "ABSENT",
          signature_id: null,
          progress_counted: false,
        },
      ]);

      // Mock transaction to execute the callback
      const mockTx = {
        lessonAttendance: {
          update: jest.fn().mockResolvedValue({
            id: "att-1",
            student_id: "s1",
            status: "PRESENT",
            signature_id: "sig-1",
            signed_at: new Date(),
            progress_counted: true,
            student: { first_name: "Test", last_name: "Student", image: null },
            signature: { id: "sig-1" },
            lesson: { id: "lesson-1" },
          }),
        },
        student: {
          findUnique: jest.fn().mockResolvedValue({
            id: "s1",
            classes: [{ id: "class-1" }],
          }),
        },
        chapterCompletion: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({}),
        },
        trainingProgress: {
          findFirst: jest.fn().mockResolvedValue({
            id: "tp-1",
            completed_hours: 0,
          }),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      (prisma.$transaction as jest.Mock<any>).mockImplementation(
        async (fn: any) => fn(mockTx)
      );

      const result = await attendanceService.bulkSignAttendancesService(
        "lesson-1",
        ["s1", "s2"],
        "sig-1"
      );

      expect(result.totalSigned).toBe(1);
      expect(result.totalSkipped).toBe(1);
      expect(result.skipped[0]).toEqual({
        studentId: "s2",
        reason: "status_absent",
      });
    });

    it("should skip already signed attendances", async () => {
      (prisma.lesson.findUnique as jest.Mock<any>).mockResolvedValue(mockLesson);
      (prisma.file.findUnique as jest.Mock<any>).mockResolvedValue({ id: "sig-1" });

      (prisma.lessonAttendance.findMany as jest.Mock<any>).mockResolvedValue([
        {
          id: "att-1",
          student_id: "s1",
          status: "PRESENT",
          signature_id: "old-sig", // already signed
          progress_counted: true,
        },
      ]);

      (prisma.$transaction as jest.Mock<any>).mockImplementation(
        async (fn: any) => fn({})
      );

      const result = await attendanceService.bulkSignAttendancesService(
        "lesson-1",
        ["s1"],
        "sig-1"
      );

      expect(result.totalSigned).toBe(0);
      expect(result.totalSkipped).toBe(1);
      expect(result.skipped[0].reason).toBe("already_signed");
    });
  });

  describe("cascadeChapterSoftDelete", () => {
    it("should return zero counts if no completions exist", async () => {
      (prisma.chapterCompletion.findMany as jest.Mock<any>).mockResolvedValue([]);

      const result = await attendanceService.cascadeChapterSoftDelete("ch-1");

      expect(result).toEqual({ completionsRemoved: 0, studentsAffected: 0 });
    });

    it("should decrement progress and remove completions", async () => {
      const mockCompletions = [
        { id: "cc-1", student_id: "s1", class_id: "class-1" },
        { id: "cc-2", student_id: "s1", class_id: "class-1" },
        { id: "cc-3", student_id: "s2", class_id: "class-1" },
      ];

      (prisma.chapterCompletion.findMany as jest.Mock<any>).mockResolvedValue(mockCompletions);

      (prisma.trainingProgress.findFirst as jest.Mock<any>)
        .mockResolvedValueOnce({
          id: "tp-1",
          completed_hours: 5,
        })
        .mockResolvedValueOnce({
          id: "tp-2",
          completed_hours: 3,
        });

      (prisma.trainingProgress.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.chapterCompletion.deleteMany as jest.Mock<any>).mockResolvedValue({ count: 3 });

      const result = await attendanceService.cascadeChapterSoftDelete("ch-1");

      expect(result.completionsRemoved).toBe(3);
      expect(result.studentsAffected).toBe(2);

      // Should have decremented s1 by 2 and s2 by 1
      expect(prisma.trainingProgress.update).toHaveBeenCalledTimes(2);
      expect(prisma.trainingProgress.update).toHaveBeenCalledWith({
        where: { id: "tp-1" },
        data: { completed_hours: 3 }, // 5 - 2
      });
      expect(prisma.trainingProgress.update).toHaveBeenCalledWith({
        where: { id: "tp-2" },
        data: { completed_hours: 2 }, // 3 - 1
      });
    });

    it("should not decrement below zero", async () => {
      (prisma.chapterCompletion.findMany as jest.Mock<any>).mockResolvedValue([
        { id: "cc-1", student_id: "s1", class_id: "class-1" },
        { id: "cc-2", student_id: "s1", class_id: "class-1" },
      ]);

      (prisma.trainingProgress.findFirst as jest.Mock<any>).mockResolvedValue({
        id: "tp-1",
        completed_hours: 1, // Only 1, but decrementing by 2
      });

      (prisma.trainingProgress.update as jest.Mock<any>).mockResolvedValue({});
      (prisma.chapterCompletion.deleteMany as jest.Mock<any>).mockResolvedValue({ count: 2 });

      const result = await attendanceService.cascadeChapterSoftDelete("ch-1");

      expect(result.completionsRemoved).toBe(2);
      expect(prisma.trainingProgress.update).toHaveBeenCalledWith({
        where: { id: "tp-1" },
        data: { completed_hours: 0 }, // Math.max(0, 1-2) = 0
      });
    });
  });
});
