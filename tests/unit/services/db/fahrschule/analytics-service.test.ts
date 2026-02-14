import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  student: {
    count: jest.fn() as jest.Mock<any>,
    groupBy: jest.fn() as jest.Mock<any>,
  },
  trainingAppointment: {
    count: jest.fn() as jest.Mock<any>,
    groupBy: jest.fn() as jest.Mock<any>,
    aggregate: jest.fn() as jest.Mock<any>,
  },
  studentExam: {
    count: jest.fn() as jest.Mock<any>,
    groupBy: jest.fn() as jest.Mock<any>,
  },
  trainingInvoice: {
    aggregate: jest.fn() as jest.Mock<any>,
    groupBy: jest.fn() as jest.Mock<any>,
  },
  trainingProgress: {
    groupBy: jest.fn() as jest.Mock<any>,
  },
  creditTransaction: {
    groupBy: jest.fn() as jest.Mock<any>,
  },
  lessonRating: {
    aggregate: jest.fn() as jest.Mock<any>,
  },
  vehicle: {
    count: jest.fn() as jest.Mock<any>,
    groupBy: jest.fn() as jest.Mock<any>,
  },
  bookingRequest: {
    count: jest.fn() as jest.Mock<any>,
    groupBy: jest.fn() as jest.Mock<any>,
  },
  cancellationRequest: {
    count: jest.fn() as jest.Mock<any>,
  },
  studentComplianceDocument: {
    groupBy: jest.fn() as jest.Mock<any>,
    count: jest.fn() as jest.Mock<any>,
  },
  $queryRaw: jest.fn() as jest.Mock<any>,
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import service after mocking
const {
  getOverviewAnalytics,
  getStudentAnalytics,
  getLessonAnalytics,
  getInstructorOwnAnalytics,
  getExamAnalytics,
  getFinancialAnalytics,
} = await import("../../../../../src/services/db/fahrschule/analytics-service.js");

describe("Analytics Service Tests", () => {
  const mockStartDate = new Date("2024-01-01");
  const mockEndDate = new Date("2024-01-31");
  const mockParams = {
    startDate: mockStartDate,
    endDate: mockEndDate,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getOverviewAnalytics", () => {
    it("should return overview KPIs for the period", async () => {
      // Setup mocks for all parallel queries
      mockPrisma.student.count
        .mockResolvedValueOnce(100) // totalStudents
        .mockResolvedValueOnce(10) // newStudents
        .mockResolvedValueOnce(80) // activeStudents
        .mockResolvedValueOnce(5); // prevNewStudents

      mockPrisma.trainingAppointment.count
        .mockResolvedValueOnce(200) // totalLessons
        .mockResolvedValueOnce(180) // completedLessons
        .mockResolvedValueOnce(10) // cancelledLessons
        .mockResolvedValueOnce(150); // prevLessons

      mockPrisma.studentExam.count
        .mockResolvedValueOnce(20) // examsPassed
        .mockResolvedValueOnce(5); // examsFailed

      mockPrisma.trainingInvoice.aggregate
        .mockResolvedValueOnce({ _sum: { total_amount: 50000 } }) // revenueData
        .mockResolvedValueOnce({ _sum: { balance_due: 5000 } }) // outstandingBalance
        .mockResolvedValueOnce({ _sum: { total_amount: 40000 } }); // prevRevenue

      const result = await getOverviewAnalytics(mockParams);

      expect(result).toHaveProperty("period");
      expect(result).toHaveProperty("kpis");
      expect(result).toHaveProperty("comparison");
      expect(result.period.start).toBe("2024-01-01");
      expect(result.period.end).toBe("2024-01-31");
      expect(result.kpis.total_students).toBe(100);
      expect(result.kpis.active_students).toBe(80);
      expect(result.kpis.new_students_this_period).toBe(10);
      expect(result.kpis.total_lessons).toBe(200);
      expect(result.kpis.completed_lessons).toBe(180);
      expect(result.kpis.cancelled_lessons).toBe(10);
      expect(result.kpis.revenue).toBe(50000);
      expect(result.kpis.outstanding_balance).toBe(5000);
    });

    it("should filter by branch when branchId is provided", async () => {
      mockPrisma.student.count
        .mockResolvedValueOnce(50)
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(40)
        .mockResolvedValueOnce(3);

      mockPrisma.trainingAppointment.count
        .mockResolvedValueOnce(100)
        .mockResolvedValueOnce(90)
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(80);

      mockPrisma.studentExam.count
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(2);

      mockPrisma.trainingInvoice.aggregate
        .mockResolvedValueOnce({ _sum: { total_amount: 25000 } })
        .mockResolvedValueOnce({ _sum: { balance_due: 2500 } })
        .mockResolvedValueOnce({ _sum: { total_amount: 20000 } });

      const result = await getOverviewAnalytics({
        ...mockParams,
        branchId: "branch-1",
      });

      expect(result.kpis.total_students).toBe(50);
      // Verify branch filter was applied
      expect(mockPrisma.student.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ branch_id: "branch-1" }),
        })
      );
    });

    it("should calculate percentage changes correctly", async () => {
      // Current period: 10 new students, Previous period: 5 new students = 100% increase
      mockPrisma.student.count
        .mockResolvedValueOnce(100)
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(80)
        .mockResolvedValueOnce(5); // prevNewStudents

      mockPrisma.trainingAppointment.count
        .mockResolvedValueOnce(200)
        .mockResolvedValueOnce(180)
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(100); // prevLessons = 100% increase

      mockPrisma.studentExam.count.mockResolvedValueOnce(20).mockResolvedValueOnce(5);

      mockPrisma.trainingInvoice.aggregate
        .mockResolvedValueOnce({ _sum: { total_amount: 50000 } })
        .mockResolvedValueOnce({ _sum: { balance_due: 5000 } })
        .mockResolvedValueOnce({ _sum: { total_amount: 25000 } }); // 100% increase

      const result = await getOverviewAnalytics(mockParams);

      expect(result.comparison.students_change_percent).toBe(100);
      expect(result.comparison.lessons_change_percent).toBe(100);
      expect(result.comparison.revenue_change_percent).toBe(100);
    });

    it("should handle zero previous values gracefully", async () => {
      mockPrisma.student.count
        .mockResolvedValueOnce(100)
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(80)
        .mockResolvedValueOnce(0); // zero prev students

      mockPrisma.trainingAppointment.count
        .mockResolvedValueOnce(200)
        .mockResolvedValueOnce(180)
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(0); // zero prev lessons

      mockPrisma.studentExam.count.mockResolvedValueOnce(20).mockResolvedValueOnce(5);

      mockPrisma.trainingInvoice.aggregate
        .mockResolvedValueOnce({ _sum: { total_amount: 50000 } })
        .mockResolvedValueOnce({ _sum: { balance_due: 5000 } })
        .mockResolvedValueOnce({ _sum: { total_amount: 0 } }); // zero prev revenue

      const result = await getOverviewAnalytics(mockParams);

      // When previous is 0 and current > 0, should return 100%
      expect(result.comparison.students_change_percent).toBe(100);
      expect(result.comparison.lessons_change_percent).toBe(100);
      expect(result.comparison.revenue_change_percent).toBe(100);
    });
  });

  describe("getStudentAnalytics", () => {
    it("should return student analytics with status breakdown", async () => {
      mockPrisma.student.count.mockResolvedValueOnce(100).mockResolvedValueOnce(10);

      mockPrisma.student.groupBy.mockResolvedValueOnce([
        { status: "ACTIVE", _count: 80 },
        { status: "COMPLETED", _count: 15 },
        { status: "INACTIVE", _count: 5 },
      ]);

      mockPrisma.$queryRaw
        .mockResolvedValueOnce([
          // byClass
          { class_name: "B", count: BigInt(60) },
          { class_name: "A", count: BigInt(30) },
        ])
        .mockResolvedValueOnce([
          // enrollmentTrend
          { month: "2024-01", count: BigInt(10) },
        ]);

      mockPrisma.trainingProgress.groupBy.mockResolvedValueOnce([
        { status: "IN_PROGRESS", _count: 50 },
        { status: "COMPLETED", _count: 30 },
      ]);

      const result = await getStudentAnalytics(mockParams);

      expect(result.totals.total_students).toBe(100);
      expect(result.totals.new_students).toBe(10);
      expect(result.by_status).toHaveLength(3);
      expect(result.by_class).toHaveLength(2);
      expect(result.enrollment_trend).toHaveLength(1);
    });

    it("should filter by branch when provided", async () => {
      mockPrisma.student.count.mockResolvedValueOnce(50).mockResolvedValueOnce(5);
      mockPrisma.student.groupBy.mockResolvedValueOnce([]);
      mockPrisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
      mockPrisma.trainingProgress.groupBy.mockResolvedValueOnce([]);

      const result = await getStudentAnalytics({
        ...mockParams,
        branchId: "branch-1",
      });

      expect(result.totals.total_students).toBe(50);
    });
  });

  describe("getLessonAnalytics", () => {
    it("should return lesson analytics with status and type breakdown", async () => {
      mockPrisma.trainingAppointment.count.mockResolvedValueOnce(200).mockResolvedValueOnce(15);

      mockPrisma.trainingAppointment.groupBy
        .mockResolvedValueOnce([
          // byStatus
          { status: "COMPLETED", _count: 180 },
          { status: "CANCELLED", _count: 15 },
          { status: "SCHEDULED", _count: 5 },
        ])
        .mockResolvedValueOnce([
          // byType
          { type: "NORMAL", _count: 150 },
          { type: "HIGHWAY", _count: 30 },
          { type: "NIGHT", _count: 20 },
        ])
        .mockResolvedValueOnce([
          // revenueByType
          { type: "NORMAL", _sum: { price: 30000 } },
          { type: "HIGHWAY", _sum: { price: 9000 } },
        ]);

      mockPrisma.$queryRaw.mockResolvedValueOnce([
        { hour: 9, count: BigInt(50) },
        { hour: 10, count: BigInt(45) },
        { hour: 14, count: BigInt(40) },
      ]);

      const result = await getLessonAnalytics(mockParams);

      expect(result.totals.total_lessons).toBe(200);
      expect(result.by_status).toHaveLength(3);
      expect(result.by_type).toHaveLength(3);
      expect(result.peak_hours).toHaveLength(3);
      expect(result.revenue_by_type).toHaveLength(2);
    });

    it("should calculate cancellation rates correctly", async () => {
      mockPrisma.trainingAppointment.count.mockResolvedValueOnce(100).mockResolvedValueOnce(10);

      mockPrisma.trainingAppointment.groupBy
        .mockResolvedValueOnce([
          { status: "COMPLETED", _count: 80 },
          { status: "CANCELLED", _count: 20 },
        ])
        .mockResolvedValueOnce([{ type: "NORMAL", _count: 100 }])
        .mockResolvedValueOnce([]);

      mockPrisma.$queryRaw.mockResolvedValueOnce([]);

      const result = await getLessonAnalytics(mockParams);

      expect(result.totals.cancellation_rate).toBe(20); // 20/100 = 20%
    });
  });

  describe("getInstructorOwnAnalytics", () => {
    const instructorId = "instructor-1";

    it("should return instructor's own analytics", async () => {
      mockPrisma.trainingAppointment.count.mockResolvedValueOnce(50);
      mockPrisma.trainingAppointment.groupBy
        .mockResolvedValueOnce([
          // byStatus
          { status: "COMPLETED", _count: 45 },
          { status: "CANCELLED", _count: 5 },
        ])
        .mockResolvedValueOnce([
          // byType
          { type: "NORMAL", _count: 40 },
          { type: "HIGHWAY", _count: 10 },
        ])
        .mockResolvedValueOnce([
          // unique students
          { student_id: "s1" },
          { student_id: "s2" },
          { student_id: "s3" },
        ]);

      mockPrisma.lessonRating.aggregate.mockResolvedValueOnce({
        _avg: { rating: 4.5 },
        _count: 20,
      });

      mockPrisma.trainingAppointment.aggregate.mockResolvedValueOnce({
        _sum: { price: 10000 },
      });

      const result = await getInstructorOwnAnalytics(instructorId, mockParams);

      expect(result.instructor_id).toBe(instructorId);
      expect(result.totals.total_lessons).toBe(50);
      expect(result.totals.unique_students).toBe(3);
      expect(result.totals.avg_rating).toBe(4.5);
      expect(result.totals.total_ratings).toBe(20);
      expect(result.totals.revenue).toBe(10000);
    });

    it("should handle instructor with no ratings", async () => {
      mockPrisma.trainingAppointment.count.mockResolvedValueOnce(10);
      mockPrisma.trainingAppointment.groupBy
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      mockPrisma.lessonRating.aggregate.mockResolvedValueOnce({
        _avg: { rating: null },
        _count: 0,
      });

      mockPrisma.trainingAppointment.aggregate.mockResolvedValueOnce({
        _sum: { price: null },
      });

      const result = await getInstructorOwnAnalytics(instructorId, mockParams);

      expect(result.totals.avg_rating).toBeNull();
      expect(result.totals.total_ratings).toBe(0);
      expect(result.totals.revenue).toBe(0);
    });
  });

  describe("getExamAnalytics", () => {
    it("should return exam analytics with pass rates", async () => {
      mockPrisma.studentExam.count.mockResolvedValueOnce(50).mockResolvedValueOnce(15); // first attempt pass

      mockPrisma.studentExam.groupBy
        .mockResolvedValueOnce([
          // byResult
          { result: "PASSED", _count: 40 },
          { result: "FAILED", _count: 10 },
        ])
        .mockResolvedValueOnce([
          // byType
          { exam_type: "THEORY", _count: 25 },
          { exam_type: "PRACTICAL", _count: 25 },
        ]);

      mockPrisma.$queryRaw.mockResolvedValueOnce([
        { class_name: "B", total: BigInt(40), passed: BigInt(32) },
        { class_name: "A", total: BigInt(10), passed: BigInt(8) },
      ]);

      const result = await getExamAnalytics(mockParams);

      expect(result.totals.total_exams).toBe(50);
      expect(result.totals.passed).toBe(40);
      expect(result.totals.failed).toBe(10);
      expect(result.totals.pass_rate).toBe(80); // 40/50 = 80%
    });

    it("should calculate first time pass rate correctly", async () => {
      mockPrisma.studentExam.count
        .mockResolvedValueOnce(50) // total
        .mockResolvedValueOnce(30) // first attempt pass
        .mockResolvedValueOnce(40); // first attempt total

      mockPrisma.studentExam.groupBy
        .mockResolvedValueOnce([
          { result: "PASSED", _count: 40 },
          { result: "FAILED", _count: 10 },
        ])
        .mockResolvedValueOnce([{ exam_type: "THEORY", _count: 50 }]);

      mockPrisma.$queryRaw.mockResolvedValueOnce([]);

      const result = await getExamAnalytics(mockParams);

      expect(result.totals.first_time_pass_rate).toBe(75); // 30/40 = 75%
    });
  });

  describe("getFinancialAnalytics", () => {
    it("should return financial analytics with invoice totals", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: { total_amount: 100000, amount_paid: 90000, balance_due: 10000 },
        _count: 200,
      });

      mockPrisma.trainingInvoice.groupBy
        .mockResolvedValueOnce([
          // byStatus
          { status: "PAID", _count: 180, _sum: { total_amount: 90000 } },
          { status: "SENT", _count: 15, _sum: { total_amount: 7500 } },
          { status: "OVERDUE", _count: 5, _sum: { total_amount: 2500 } },
        ])
        .mockResolvedValueOnce([
          // byPaymentType
          { payment_type: "SEPA", _count: 150, _sum: { total_amount: 75000 } },
          { payment_type: "CASH", _count: 50, _sum: { total_amount: 25000 } },
        ]);

      mockPrisma.trainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: { balance_due: 10000 },
      });

      mockPrisma.$queryRaw.mockResolvedValueOnce([
        { month: "2024-01", revenue: 50000, count: BigInt(100) },
      ]);

      mockPrisma.creditTransaction.groupBy.mockResolvedValueOnce([
        { type: "CREDIT", _sum: { amount: 5000 }, _count: 10 },
        { type: "DEBIT", _sum: { amount: 3000 }, _count: 8 },
      ]);

      const result = await getFinancialAnalytics(mockParams);

      expect(result.totals.total_invoices).toBe(200);
      expect(result.totals.total_invoiced).toBe(100000);
      expect(result.totals.total_paid).toBe(90000);
      expect(result.by_status).toHaveLength(3);
      expect(result.by_payment_type).toHaveLength(2);
    });
  });
});
