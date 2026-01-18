import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============= Module Mocks =============

// Mock Prisma client
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      count: jest.fn(),
      groupBy: jest.fn(),
    },
    trainingAppointment: {
      count: jest.fn(),
      groupBy: jest.fn(),
      aggregate: jest.fn(),
    },
    studentExam: {
      count: jest.fn(),
      groupBy: jest.fn(),
    },
    trainingInvoice: {
      aggregate: jest.fn(),
      groupBy: jest.fn(),
    },
    creditTransaction: {
      groupBy: jest.fn(),
    },
    trainingProgress: {
      groupBy: jest.fn(),
    },
    lessonRating: {
      aggregate: jest.fn(),
    },
    vehicle: {
      count: jest.fn(),
      groupBy: jest.fn(),
    },
    $queryRaw: jest.fn(),
  },
}));

// ============= Test Data =============

const TEST_START_DATE = new Date("2024-01-01T00:00:00Z");
const TEST_END_DATE = new Date("2024-01-31T23:59:59Z");
const TEST_BRANCH_ID = "branch-uuid-12345";

const createAnalyticsParams = (overrides: Partial<any> = {}) => ({
  startDate: TEST_START_DATE,
  endDate: TEST_END_DATE,
  branchId: undefined,
  granularity: "monthly" as const,
  ...overrides,
});

// ============= Test Suite =============

describe("Analytics Service", () => {
  let analyticsService: typeof import("../../../../src/services/db/fahrschule/analytics-service.js");
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../src/prismaClient.js")).default;
    analyticsService = await import(
      "../../../../src/services/db/fahrschule/analytics-service.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============= getOverviewAnalytics Tests =============

  describe("getOverviewAnalytics", () => {
    describe("when fetching dashboard KPIs", () => {
      it("should return correct structure with all KPI fields", async () => {
        // Mock all the parallel queries
        prisma.student.count
          .mockResolvedValueOnce(150) // totalStudents
          .mockResolvedValueOnce(12) // newStudents
          .mockResolvedValueOnce(120) // activeStudents
          .mockResolvedValueOnce(10); // previous period new students

        prisma.trainingAppointment.count
          .mockResolvedValueOnce(500) // totalLessons
          .mockResolvedValueOnce(420) // completedLessons
          .mockResolvedValueOnce(30) // cancelledLessons
          .mockResolvedValueOnce(400); // previous period lessons

        prisma.studentExam.count
          .mockResolvedValueOnce(35) // examsPassed
          .mockResolvedValueOnce(8); // examsFailed

        prisma.trainingInvoice.aggregate
          .mockResolvedValueOnce({ _sum: { total_amount: 45000 } }) // revenue
          .mockResolvedValueOnce({ _sum: { balance_due: 5200 } }) // outstanding
          .mockResolvedValueOnce({ _sum: { total_amount: 38000 } }); // prev revenue

        const params = createAnalyticsParams();
        const result = await analyticsService.getOverviewAnalytics(params);

        expect(result).toHaveProperty("period");
        expect(result).toHaveProperty("kpis");
        expect(result).toHaveProperty("comparison");
        expect(result.period.start).toBe("2024-01-01");
        expect(result.period.end).toBe("2024-01-31");
      });

      it("should calculate KPIs correctly", async () => {
        prisma.student.count
          .mockResolvedValueOnce(150) // totalStudents
          .mockResolvedValueOnce(12) // newStudents
          .mockResolvedValueOnce(120) // activeStudents
          .mockResolvedValueOnce(10); // prev new students

        prisma.trainingAppointment.count
          .mockResolvedValueOnce(500) // totalLessons
          .mockResolvedValueOnce(420) // completedLessons
          .mockResolvedValueOnce(30) // cancelledLessons
          .mockResolvedValueOnce(400); // prev lessons

        prisma.studentExam.count
          .mockResolvedValueOnce(35) // passed
          .mockResolvedValueOnce(8); // failed

        prisma.trainingInvoice.aggregate
          .mockResolvedValueOnce({ _sum: { total_amount: 45000 } })
          .mockResolvedValueOnce({ _sum: { balance_due: 5200 } })
          .mockResolvedValueOnce({ _sum: { total_amount: 38000 } });

        const params = createAnalyticsParams();
        const result = await analyticsService.getOverviewAnalytics(params);

        expect(result.kpis.total_students).toBe(150);
        expect(result.kpis.active_students).toBe(120);
        expect(result.kpis.new_students_this_period).toBe(12);
        expect(result.kpis.total_lessons).toBe(500);
        expect(result.kpis.completed_lessons).toBe(420);
        expect(result.kpis.revenue).toBe(45000);
        expect(result.kpis.outstanding_balance).toBe(5200);
      });

      it("should calculate exam pass rate correctly", async () => {
        prisma.student.count
          .mockResolvedValueOnce(100)
          .mockResolvedValueOnce(10)
          .mockResolvedValueOnce(80)
          .mockResolvedValueOnce(8);

        prisma.trainingAppointment.count
          .mockResolvedValueOnce(100)
          .mockResolvedValueOnce(80)
          .mockResolvedValueOnce(10)
          .mockResolvedValueOnce(90);

        prisma.studentExam.count
          .mockResolvedValueOnce(80) // passed
          .mockResolvedValueOnce(20); // failed (total 100, pass rate 80%)

        prisma.trainingInvoice.aggregate
          .mockResolvedValueOnce({ _sum: { total_amount: 10000 } })
          .mockResolvedValueOnce({ _sum: { balance_due: 1000 } })
          .mockResolvedValueOnce({ _sum: { total_amount: 8000 } });

        const params = createAnalyticsParams();
        const result = await analyticsService.getOverviewAnalytics(params);

        expect(result.kpis.exam_pass_rate).toBe(80);
      });

      it("should calculate completion rate correctly", async () => {
        prisma.student.count
          .mockResolvedValueOnce(100)
          .mockResolvedValueOnce(10)
          .mockResolvedValueOnce(80)
          .mockResolvedValueOnce(8);

        prisma.trainingAppointment.count
          .mockResolvedValueOnce(100) // total
          .mockResolvedValueOnce(90) // completed (90% completion rate)
          .mockResolvedValueOnce(5)
          .mockResolvedValueOnce(80);

        prisma.studentExam.count
          .mockResolvedValueOnce(50)
          .mockResolvedValueOnce(10);

        prisma.trainingInvoice.aggregate
          .mockResolvedValueOnce({ _sum: { total_amount: 10000 } })
          .mockResolvedValueOnce({ _sum: { balance_due: 1000 } })
          .mockResolvedValueOnce({ _sum: { total_amount: 8000 } });

        const params = createAnalyticsParams();
        const result = await analyticsService.getOverviewAnalytics(params);

        expect(result.kpis.completion_rate).toBe(90);
      });

      it("should calculate period comparison percentages", async () => {
        prisma.student.count
          .mockResolvedValueOnce(100) // total
          .mockResolvedValueOnce(20) // new (current)
          .mockResolvedValueOnce(80) // active
          .mockResolvedValueOnce(10); // new (previous) - 100% increase

        prisma.trainingAppointment.count
          .mockResolvedValueOnce(120) // current lessons
          .mockResolvedValueOnce(100)
          .mockResolvedValueOnce(10)
          .mockResolvedValueOnce(100); // previous lessons - 20% increase

        prisma.studentExam.count.mockResolvedValueOnce(40).mockResolvedValueOnce(10);

        prisma.trainingInvoice.aggregate
          .mockResolvedValueOnce({ _sum: { total_amount: 12000 } }) // current revenue
          .mockResolvedValueOnce({ _sum: { balance_due: 1000 } })
          .mockResolvedValueOnce({ _sum: { total_amount: 10000 } }); // previous - 20% increase

        const params = createAnalyticsParams();
        const result = await analyticsService.getOverviewAnalytics(params);

        expect(result.comparison.students_change_percent).toBe(100);
        expect(result.comparison.lessons_change_percent).toBe(20);
        expect(result.comparison.revenue_change_percent).toBe(20);
      });

      it("should filter by branch when branchId is provided", async () => {
        prisma.student.count.mockResolvedValue(50);
        prisma.trainingAppointment.count.mockResolvedValue(100);
        prisma.studentExam.count.mockResolvedValue(20);
        prisma.trainingInvoice.aggregate.mockResolvedValue({ _sum: { total_amount: 5000 } });

        const params = createAnalyticsParams({ branchId: TEST_BRANCH_ID });
        await analyticsService.getOverviewAnalytics(params);

        // Check that student.count was called with branch filter
        expect(prisma.student.count).toHaveBeenCalledWith(
          expect.objectContaining({
            where: expect.objectContaining({
              branch_id: TEST_BRANCH_ID,
            }),
          })
        );
      });
    });

    describe("edge cases", () => {
      it("should handle zero values gracefully", async () => {
        prisma.student.count.mockResolvedValue(0);
        prisma.trainingAppointment.count.mockResolvedValue(0);
        prisma.studentExam.count.mockResolvedValue(0);
        prisma.trainingInvoice.aggregate.mockResolvedValue({
          _sum: { total_amount: null, balance_due: null },
        });

        const params = createAnalyticsParams();
        const result = await analyticsService.getOverviewAnalytics(params);

        expect(result.kpis.exam_pass_rate).toBe(0);
        expect(result.kpis.completion_rate).toBe(0);
        expect(result.kpis.revenue).toBe(0);
        expect(result.comparison.students_change_percent).toBe(0);
      });

      it("should handle null aggregate sums", async () => {
        prisma.student.count.mockResolvedValue(10);
        prisma.trainingAppointment.count.mockResolvedValue(20);
        prisma.studentExam.count.mockResolvedValue(5);
        prisma.trainingInvoice.aggregate.mockResolvedValue({
          _sum: { total_amount: null, balance_due: null },
        });

        const params = createAnalyticsParams();
        const result = await analyticsService.getOverviewAnalytics(params);

        expect(result.kpis.revenue).toBe(0);
        expect(result.kpis.outstanding_balance).toBe(0);
      });
    });
  });

  // ============= getStudentAnalytics Tests =============

  describe("getStudentAnalytics", () => {
    it("should return student totals", async () => {
      prisma.student.count
        .mockResolvedValueOnce(150) // total
        .mockResolvedValueOnce(25); // new

      prisma.student.groupBy.mockResolvedValue([
        { status: "ACTIVE", _count: 120 },
        { status: "INACTIVE", _count: 25 },
        { status: "SUSPENDED", _count: 5 },
      ]);

      prisma.$queryRaw
        .mockResolvedValueOnce([
          { class_name: "B", count: BigInt(80) },
          { class_name: "A", count: BigInt(50) },
        ])
        .mockResolvedValueOnce([
          { month: "2024-01", count: BigInt(15) },
          { month: "2024-02", count: BigInt(10) },
        ]);

      prisma.trainingProgress.groupBy.mockResolvedValue([
        { status: "IN_PROGRESS", _count: 100 },
        { status: "COMPLETED", _count: 45 },
      ]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getStudentAnalytics(params);

      expect(result.totals.total_students).toBe(150);
      expect(result.totals.new_students).toBe(25);
      expect(result.by_status).toHaveLength(3);
      expect(result.by_class).toHaveLength(2);
      expect(result.enrollment_trend).toHaveLength(2);
    });

    it("should format by_status correctly", async () => {
      prisma.student.count.mockResolvedValue(100);
      prisma.student.groupBy.mockResolvedValue([
        { status: "ACTIVE", _count: 80 },
        { status: "INACTIVE", _count: 20 },
      ]);
      prisma.$queryRaw.mockResolvedValue([]);
      prisma.trainingProgress.groupBy.mockResolvedValue([]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getStudentAnalytics(params);

      expect(result.by_status[0]).toEqual({ status: "ACTIVE", count: 80 });
      expect(result.by_status[1]).toEqual({ status: "INACTIVE", count: 20 });
    });

    it("should convert BigInt counts to numbers", async () => {
      prisma.student.count.mockResolvedValue(100);
      prisma.student.groupBy.mockResolvedValue([]);
      prisma.$queryRaw
        .mockResolvedValueOnce([{ class_name: "B", count: BigInt(50) }])
        .mockResolvedValueOnce([{ month: "2024-01", count: BigInt(10) }]);
      prisma.trainingProgress.groupBy.mockResolvedValue([]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getStudentAnalytics(params);

      expect(typeof result.by_class[0].count).toBe("number");
      expect(result.by_class[0].count).toBe(50);
      expect(typeof result.enrollment_trend[0].count).toBe("number");
    });
  });

  // ============= getLessonAnalytics Tests =============

  describe("getLessonAnalytics", () => {
    it("should return lesson totals with cancellation metrics", async () => {
      prisma.trainingAppointment.count
        .mockResolvedValueOnce(500) // total
        .mockResolvedValueOnce(15); // late cancellations

      prisma.trainingAppointment.groupBy
        .mockResolvedValueOnce([
          { status: "COMPLETED", _count: 420 },
          { status: "SCHEDULED", _count: 50 },
          { status: "CANCELLED", _count: 30 },
        ])
        .mockResolvedValueOnce([
          { type: "PRACTICAL", _count: 400 },
          { type: "THEORY", _count: 100 },
        ])
        .mockResolvedValueOnce([
          { type: "PRACTICAL", _sum: { price: 12000 } },
          { type: "THEORY", _sum: { price: 3000 } },
        ]);

      prisma.$queryRaw.mockResolvedValue([
        { hour: 9, count: BigInt(150) },
        { hour: 10, count: BigInt(140) },
        { hour: 14, count: BigInt(120) },
      ]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getLessonAnalytics(params);

      expect(result.totals.total_lessons).toBe(500);
      expect(result.totals.cancelled).toBe(30);
      expect(result.totals.late_cancellations).toBe(15);
      expect(result.totals.cancellation_rate).toBe(6); // 30/500 * 100
    });

    it("should return peak hours sorted by count", async () => {
      prisma.trainingAppointment.count.mockResolvedValue(100);
      prisma.trainingAppointment.groupBy.mockResolvedValue([]);
      prisma.$queryRaw.mockResolvedValue([
        { hour: 9, count: BigInt(50) },
        { hour: 10, count: BigInt(30) },
        { hour: 14, count: BigInt(20) },
      ]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getLessonAnalytics(params);

      expect(result.peak_hours).toHaveLength(3);
      expect(result.peak_hours[0].hour).toBe(9);
      expect(result.peak_hours[0].count).toBe(50);
    });

    it("should calculate revenue by type", async () => {
      prisma.trainingAppointment.count.mockResolvedValue(100);
      prisma.trainingAppointment.groupBy
        .mockResolvedValueOnce([{ status: "COMPLETED", _count: 90 }])
        .mockResolvedValueOnce([{ type: "PRACTICAL", _count: 80 }])
        .mockResolvedValueOnce([{ type: "PRACTICAL", _sum: { price: 8000 } }]);
      prisma.$queryRaw.mockResolvedValue([]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getLessonAnalytics(params);

      expect(result.revenue_by_type[0]).toEqual({
        type: "PRACTICAL",
        revenue: 8000,
      });
    });
  });

  // ============= getExamAnalytics Tests =============

  describe("getExamAnalytics", () => {
    it("should return exam totals with pass rates", async () => {
      prisma.studentExam.count
        .mockResolvedValueOnce(100) // total
        .mockResolvedValueOnce(35) // first attempt passed
        .mockResolvedValueOnce(50); // first attempt total

      prisma.studentExam.groupBy
        .mockResolvedValueOnce([
          { result: "PASSED", _count: 75 },
          { result: "FAILED", _count: 20 },
          { result: null, _count: 5 },
        ])
        .mockResolvedValueOnce([
          { exam_type: "THEORETICAL", _count: 60 },
          { exam_type: "PRACTICAL", _count: 40 },
        ]);

      prisma.$queryRaw.mockResolvedValue([
        { class_name: "B", total: BigInt(80), passed: BigInt(60) },
        { class_name: "A", total: BigInt(20), passed: BigInt(15) },
      ]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getExamAnalytics(params);

      expect(result.totals.total_exams).toBe(100);
      expect(result.totals.passed).toBe(75);
      expect(result.totals.failed).toBe(20);
      expect(result.totals.pass_rate).toBe(78.9); // 75/(75+20) * 100
      expect(result.totals.first_time_pass_rate).toBe(70); // 35/50 * 100
    });

    it("should return exams by type", async () => {
      prisma.studentExam.count.mockResolvedValue(50);
      prisma.studentExam.groupBy
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { exam_type: "THEORETICAL", _count: 30 },
          { exam_type: "PRACTICAL", _count: 20 },
        ]);
      prisma.$queryRaw.mockResolvedValue([]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getExamAnalytics(params);

      expect(result.by_type).toHaveLength(2);
      expect(result.by_type[0]).toEqual({ type: "THEORETICAL", count: 30 });
    });

    it("should calculate pass rate by class", async () => {
      prisma.studentExam.count.mockResolvedValue(100);
      prisma.studentExam.groupBy.mockResolvedValue([]);
      prisma.$queryRaw.mockResolvedValue([
        { class_name: "B", total: BigInt(100), passed: BigInt(75) },
      ]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getExamAnalytics(params);

      expect(result.by_class[0].pass_rate).toBe(75);
    });
  });

  // ============= getFinancialAnalytics Tests =============

  describe("getFinancialAnalytics", () => {
    it("should return financial totals", async () => {
      prisma.trainingInvoice.aggregate
        .mockResolvedValueOnce({
          _count: 200,
          _sum: { total_amount: 50000, amount_paid: 45000, balance_due: 5000 },
        })
        .mockResolvedValueOnce({ _sum: { balance_due: 8000 } });

      prisma.trainingInvoice.groupBy
        .mockResolvedValueOnce([
          { status: "PAID", _count: 150, _sum: { total_amount: 45000 } },
          { status: "SENT", _count: 30, _sum: { total_amount: 3000 } },
          { status: "OVERDUE", _count: 20, _sum: { total_amount: 2000 } },
        ])
        .mockResolvedValueOnce([
          { payment_type: "SEPA", _count: 120, _sum: { total_amount: 36000 } },
          { payment_type: "INVOICE", _count: 80, _sum: { total_amount: 14000 } },
        ]);

      prisma.$queryRaw.mockResolvedValue([
        { month: "2024-01", revenue: 45000, count: BigInt(150) },
      ]);

      prisma.creditTransaction.groupBy.mockResolvedValue([
        { type: "CREDIT_PURCHASE", _sum: { amount: 10000 }, _count: 50 },
        { type: "CREDIT_USAGE", _sum: { amount: 8000 }, _count: 40 },
      ]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getFinancialAnalytics(params);

      expect(result.totals.total_invoices).toBe(200);
      expect(result.totals.total_invoiced).toBe(50000);
      expect(result.totals.total_paid).toBe(45000);
      expect(result.totals.outstanding_balance).toBe(8000);
    });

    it("should return invoices by status", async () => {
      prisma.trainingInvoice.aggregate.mockResolvedValue({
        _count: 100,
        _sum: { total_amount: 25000, amount_paid: 20000, balance_due: 5000 },
      });
      prisma.trainingInvoice.groupBy
        .mockResolvedValueOnce([
          { status: "PAID", _count: 80, _sum: { total_amount: 20000 } },
          { status: "SENT", _count: 20, _sum: { total_amount: 5000 } },
        ])
        .mockResolvedValueOnce([]);
      prisma.$queryRaw.mockResolvedValue([]);
      prisma.creditTransaction.groupBy.mockResolvedValue([]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getFinancialAnalytics(params);

      expect(result.by_status).toHaveLength(2);
      expect(result.by_status[0]).toEqual({
        status: "PAID",
        count: 80,
        amount: 20000,
      });
    });

    it("should return revenue trend", async () => {
      prisma.trainingInvoice.aggregate.mockResolvedValue({
        _count: 50,
        _sum: { total_amount: 10000 },
      });
      prisma.trainingInvoice.groupBy.mockResolvedValue([]);
      prisma.$queryRaw.mockResolvedValue([
        { month: "2024-01", revenue: 8000, count: BigInt(40) },
        { month: "2024-02", revenue: 10000, count: BigInt(50) },
      ]);
      prisma.creditTransaction.groupBy.mockResolvedValue([]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getFinancialAnalytics(params);

      expect(result.revenue_trend).toHaveLength(2);
      expect(result.revenue_trend[0]).toEqual({
        month: "2024-01",
        revenue: 8000,
        invoice_count: 40,
      });
    });
  });

  // ============= getVehicleAnalytics Tests =============

  describe("getVehicleAnalytics", () => {
    it("should return vehicle totals and usage stats", async () => {
      prisma.$queryRaw.mockResolvedValue([
        {
          vehicle_id: "v1",
          vehicle_name: "BMW 3er",
          license_plate: "EF-AB 123",
          total_appointments: BigInt(50),
          total_hours: 75.5,
        },
        {
          vehicle_id: "v2",
          vehicle_name: "VW Golf",
          license_plate: "EF-CD 456",
          total_appointments: BigInt(30),
          total_hours: 45.0,
        },
      ]);

      prisma.vehicle.count.mockResolvedValue(5);
      prisma.vehicle.groupBy.mockResolvedValue([
        { status: "ACTIVE", _count: 4 },
        { status: "MAINTENANCE", _count: 1 },
      ]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getVehicleAnalytics(params);

      expect(result.totals.total_vehicles).toBe(5);
      expect(result.vehicles).toHaveLength(2);
      expect(result.vehicles[0].name).toBe("BMW 3er");
      expect(result.vehicles[0].total_appointments).toBe(50);
      expect(result.vehicles[0].total_hours).toBe(75.5);
    });

    it("should calculate utilization percentage", async () => {
      // 31 days * 8 hours = 248 max hours
      prisma.$queryRaw.mockResolvedValue([
        {
          vehicle_id: "v1",
          vehicle_name: "Test Vehicle",
          license_plate: "TEST-123",
          total_appointments: BigInt(20),
          total_hours: 124.0, // 50% of 248
        },
      ]);
      prisma.vehicle.count.mockResolvedValue(1);
      prisma.vehicle.groupBy.mockResolvedValue([]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getVehicleAnalytics(params);

      // 31 days * 8 hours = 248 hours max
      // 124 / 248 * 100 = 50%
      expect(result.vehicles[0].utilization_percent).toBe(50);
    });

    it("should return vehicles by status", async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      prisma.vehicle.count.mockResolvedValue(10);
      prisma.vehicle.groupBy.mockResolvedValue([
        { status: "ACTIVE", _count: 7 },
        { status: "MAINTENANCE", _count: 2 },
        { status: "RETIRED", _count: 1 },
      ]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getVehicleAnalytics(params);

      expect(result.by_status).toHaveLength(3);
      expect(result.by_status[0]).toEqual({ status: "ACTIVE", count: 7 });
    });
  });

  // ============= getInstructorOwnAnalytics Tests =============

  describe("getInstructorOwnAnalytics", () => {
    const TEST_INSTRUCTOR_ID = "instructor-uuid-12345";

    it("should return instructor's own metrics", async () => {
      prisma.trainingAppointment.count.mockResolvedValue(100);
      prisma.trainingAppointment.groupBy
        .mockResolvedValueOnce([
          { status: "COMPLETED", _count: 85 },
          { status: "CANCELLED", _count: 10 },
          { status: "SCHEDULED", _count: 5 },
        ])
        .mockResolvedValueOnce([
          { type: "PRACTICAL", _count: 80 },
          { type: "THEORY", _count: 20 },
        ])
        .mockResolvedValueOnce([
          { student_id: "s1" },
          { student_id: "s2" },
          { student_id: "s3" },
        ]);

      prisma.lessonRating.aggregate.mockResolvedValue({
        _avg: { rating: 4.5 },
        _count: 75,
      });

      prisma.trainingAppointment.aggregate.mockResolvedValue({
        _sum: { price: 9500 },
      });

      const params = createAnalyticsParams();
      const result = await analyticsService.getInstructorOwnAnalytics(
        TEST_INSTRUCTOR_ID,
        params
      );

      expect(result.instructor_id).toBe(TEST_INSTRUCTOR_ID);
      expect(result.totals.total_lessons).toBe(100);
      expect(result.totals.unique_students).toBe(3);
      expect(result.totals.revenue).toBe(9500);
      expect(result.totals.avg_rating).toBe(4.5);
      expect(result.totals.total_ratings).toBe(75);
    });

    it("should handle null rating when no ratings exist", async () => {
      prisma.trainingAppointment.count.mockResolvedValue(50);
      prisma.trainingAppointment.groupBy.mockResolvedValue([]);
      prisma.lessonRating.aggregate.mockResolvedValue({
        _avg: { rating: null },
        _count: 0,
      });
      prisma.trainingAppointment.aggregate.mockResolvedValue({
        _sum: { price: 5000 },
      });

      const params = createAnalyticsParams();
      const result = await analyticsService.getInstructorOwnAnalytics(
        TEST_INSTRUCTOR_ID,
        params
      );

      expect(result.totals.avg_rating).toBeNull();
      expect(result.totals.total_ratings).toBe(0);
    });
  });

  // ============= getInstructorAnalytics Tests =============

  describe("getInstructorAnalytics", () => {
    it("should return metrics for all instructors", async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([
          {
            instructor_id: "i1",
            first_name: "Max",
            last_name: "Mustermann",
            total_lessons: BigInt(150),
            completed_lessons: BigInt(140),
            revenue: 15000,
          },
          {
            instructor_id: "i2",
            first_name: "Anna",
            last_name: "Schmidt",
            total_lessons: BigInt(120),
            completed_lessons: BigInt(115),
            revenue: 12000,
          },
        ])
        .mockResolvedValueOnce([
          { instructor_id: "i1", avg_rating: 4.8, total_ratings: BigInt(100) },
          { instructor_id: "i2", avg_rating: 4.6, total_ratings: BigInt(80) },
        ]);

      const params = createAnalyticsParams();
      const result = await analyticsService.getInstructorAnalytics(params);

      expect(result.instructors).toHaveLength(2);
      expect(result.instructors[0].name).toBe("Max Mustermann");
      expect(result.instructors[0].total_lessons).toBe(150);
      expect(result.instructors[0].avg_rating).toBe(4.8);
    });

    it("should handle instructors without ratings", async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([
          {
            instructor_id: "i1",
            first_name: "New",
            last_name: "Instructor",
            total_lessons: BigInt(10),
            completed_lessons: BigInt(8),
            revenue: 1000,
          },
        ])
        .mockResolvedValueOnce([]); // No ratings

      const params = createAnalyticsParams();
      const result = await analyticsService.getInstructorAnalytics(params);

      expect(result.instructors[0].avg_rating).toBeNull();
      expect(result.instructors[0].total_ratings).toBe(0);
    });
  });
});
