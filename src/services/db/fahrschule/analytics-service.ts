import { Prisma, StudentStatus } from "@prisma/client";
import prisma from "../../../prismaClient.js";

// ============================================================================
// Types
// ============================================================================

export interface AnalyticsParams {
  startDate: Date;
  endDate: Date;
  branchId?: string;
  granularity?: "daily" | "weekly" | "monthly";
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get the previous period for comparison (same length as current period)
 */
function getPreviousPeriod(startDate: Date, endDate: Date): { start: Date; end: Date } {
  const periodLength = endDate.getTime() - startDate.getTime();
  const previousEnd = new Date(startDate.getTime() - 1); // Day before current start
  const previousStart = new Date(previousEnd.getTime() - periodLength);
  return { start: previousStart, end: previousEnd };
}

/**
 * Calculate percentage change between two values
 */
function calculateChangePercent(current: number, previous: number): number {
  if (previous === 0) {
    return current > 0 ? 100 : 0;
  }
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

/**
 * Build branch filter condition
 */
function buildBranchFilter(branchId?: string): Prisma.StudentWhereInput {
  if (!branchId) {
    return {};
  }
  return { branch_id: branchId };
}

/**
 * Format date for response
 */
function formatDate(date: Date): string {
  return date.toISOString().split("T")[0];
}

// ============================================================================
// Overview Analytics (Dashboard KPIs)
// ============================================================================

export async function getOverviewAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;
  const previousPeriod = getPreviousPeriod(startDate, endDate);

  // Build base filters
  const branchFilter = buildBranchFilter(branchId);

  // Current period counts
  const [
    totalStudents,
    newStudents,
    activeStudents,
    totalLessons,
    completedLessons,
    cancelledLessons,
    examsPassed,
    examsFailed,
    revenueData,
    outstandingBalance,
  ] = await Promise.all([
    // Total students (active, not deleted)
    prisma.student.count({
      where: {
        deleted_at: null,
        ...branchFilter,
      },
    }),
    // New students in period
    prisma.student.count({
      where: {
        created_at: { gte: startDate, lte: endDate },
        deleted_at: null,
        ...branchFilter,
      },
    }),
    // Active students (with activity in period)
    prisma.student.count({
      where: {
        deleted_at: null,
        status: StudentStatus.ACTIVE,
        ...branchFilter,
      },
    }),
    // Total lessons in period
    prisma.trainingAppointment.count({
      where: {
        start: { gte: startDate, lte: endDate },
        deleted_at: null,
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
    // Completed lessons
    prisma.trainingAppointment.count({
      where: {
        start: { gte: startDate, lte: endDate },
        status: "COMPLETED",
        deleted_at: null,
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
    // Cancelled lessons
    prisma.trainingAppointment.count({
      where: {
        start: { gte: startDate, lte: endDate },
        status: "CANCELLED",
        deleted_at: null,
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
    // Exams passed
    prisma.studentExam.count({
      where: {
        scheduled_date: { gte: startDate, lte: endDate },
        result: "PASSED",
        deleted_at: null,
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
    // Exams failed
    prisma.studentExam.count({
      where: {
        scheduled_date: { gte: startDate, lte: endDate },
        result: "FAILED",
        deleted_at: null,
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
    // Revenue (sum of paid invoices)
    prisma.trainingInvoice.aggregate({
      _sum: { total_amount: true },
      where: {
        issue_date: { gte: startDate, lte: endDate },
        status: "PAID",
        deleted_at: null,
        voided_at: null,
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
    // Outstanding balance (sum of unpaid invoices - DRAFT, SENT, OVERDUE are unpaid)
    prisma.trainingInvoice.aggregate({
      _sum: { balance_due: true },
      where: {
        status: { in: ["DRAFT", "SENT", "OVERDUE"] },
        deleted_at: null,
        voided_at: null,
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
  ]);

  // Previous period counts for comparison
  const [prevNewStudents, prevLessons, prevRevenue] = await Promise.all([
    prisma.student.count({
      where: {
        created_at: { gte: previousPeriod.start, lte: previousPeriod.end },
        deleted_at: null,
        ...branchFilter,
      },
    }),
    prisma.trainingAppointment.count({
      where: {
        start: { gte: previousPeriod.start, lte: previousPeriod.end },
        deleted_at: null,
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
    prisma.trainingInvoice.aggregate({
      _sum: { total_amount: true },
      where: {
        issue_date: { gte: previousPeriod.start, lte: previousPeriod.end },
        status: "PAID",
        deleted_at: null,
        voided_at: null,
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
  ]);

  const revenue = Number(revenueData._sum.total_amount || 0);
  const prevRevenueValue = Number(prevRevenue._sum.total_amount || 0);
  const totalExams = examsPassed + examsFailed;
  const passRate = totalExams > 0 ? Number(((examsPassed / totalExams) * 100).toFixed(1)) : 0;
  const completionRate =
    totalLessons > 0 ? Number(((completedLessons / totalLessons) * 100).toFixed(1)) : 0;

  return {
    period: {
      start: formatDate(startDate),
      end: formatDate(endDate),
    },
    kpis: {
      total_students: totalStudents,
      active_students: activeStudents,
      new_students_this_period: newStudents,
      total_lessons: totalLessons,
      completed_lessons: completedLessons,
      cancelled_lessons: cancelledLessons,
      completion_rate: completionRate,
      exam_pass_rate: passRate,
      revenue: revenue,
      outstanding_balance: Number(outstandingBalance._sum.balance_due || 0),
    },
    comparison: {
      students_change_percent: calculateChangePercent(newStudents, prevNewStudents),
      lessons_change_percent: calculateChangePercent(totalLessons, prevLessons),
      revenue_change_percent: calculateChangePercent(revenue, prevRevenueValue),
    },
  };
}

// ============================================================================
// Student Analytics
// ============================================================================

export async function getStudentAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;
  const branchFilter = buildBranchFilter(branchId);

  const [totalStudents, newStudents, byStatus, byClass, enrollmentTrend] = await Promise.all([
    // Total students
    prisma.student.count({
      where: { deleted_at: null, ...branchFilter },
    }),
    // New students in period
    prisma.student.count({
      where: {
        created_at: { gte: startDate, lte: endDate },
        deleted_at: null,
        ...branchFilter,
      },
    }),
    // Students by status
    prisma.student.groupBy({
      by: ["status"],
      _count: true,
      where: { deleted_at: null, ...branchFilter },
    }),
    // Students by class
    prisma.$queryRaw<Array<{ class_name: string; count: bigint }>>`
      SELECT c.name as class_name, COUNT(DISTINCT s.id) as count
      FROM "Student" s
      JOIN "_ClassToStudent" cs ON s.id = cs."B"
      JOIN "Class" c ON cs."A" = c.id
      WHERE s.deleted_at IS NULL
      ${branchId ? Prisma.sql`AND s.branch_id = ${branchId}` : Prisma.empty}
      GROUP BY c.name
      ORDER BY count DESC
    `,
    // Enrollment trend (monthly)
    prisma.$queryRaw<Array<{ month: string; count: bigint }>>`
      SELECT TO_CHAR(created_at, 'YYYY-MM') as month, COUNT(*) as count
      FROM "Student"
      WHERE created_at >= ${startDate} AND created_at <= ${endDate}
      AND deleted_at IS NULL
      ${branchId ? Prisma.sql`AND branch_id = ${branchId}` : Prisma.empty}
      GROUP BY TO_CHAR(created_at, 'YYYY-MM')
      ORDER BY month
    `,
  ]);

  // Training completion rates
  const completionStats = await prisma.trainingProgress.groupBy({
    by: ["status"],
    _count: true,
    where: {
      deleted_at: null,
      ...(branchId && { student: { branch_id: branchId } }),
    },
  });

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    totals: {
      total_students: totalStudents,
      new_students: newStudents,
    },
    by_status: byStatus.map(s => ({
      status: s.status || "Unknown",
      count: s._count,
    })),
    by_class: byClass.map(c => ({
      class_name: c.class_name,
      count: Number(c.count),
    })),
    enrollment_trend: enrollmentTrend.map(t => ({
      month: t.month,
      count: Number(t.count),
    })),
    completion_stats: completionStats.map(s => ({
      status: s.status,
      count: s._count,
    })),
  };
}

// ============================================================================
// Lesson Analytics
// ============================================================================

export async function getLessonAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;

  const baseFilter = {
    start: { gte: startDate, lte: endDate },
    deleted_at: null,
    ...(branchId && { student: { branch_id: branchId } }),
  };

  const [totalLessons, byStatus, byType, peakHours, revenueByType] = await Promise.all([
    // Total lessons
    prisma.trainingAppointment.count({ where: baseFilter }),
    // Lessons by status
    prisma.trainingAppointment.groupBy({
      by: ["status"],
      _count: true,
      where: baseFilter,
    }),
    // Lessons by type
    prisma.trainingAppointment.groupBy({
      by: ["type"],
      _count: true,
      where: baseFilter,
    }),
    // Peak hours analysis
    prisma.$queryRaw<Array<{ hour: number; count: bigint }>>`
      SELECT EXTRACT(HOUR FROM start) as hour, COUNT(*) as count
      FROM "TrainingAppointment"
      WHERE start >= ${startDate} AND start <= ${endDate}
      AND deleted_at IS NULL
      ${branchId ? Prisma.sql`AND student_id IN (SELECT id FROM "Student" WHERE branch_id = ${branchId})` : Prisma.empty}
      GROUP BY EXTRACT(HOUR FROM start)
      ORDER BY count DESC
    `,
    // Revenue by lesson type
    prisma.trainingAppointment.groupBy({
      by: ["type"],
      _sum: { price: true },
      where: {
        ...baseFilter,
        is_paid: true,
      },
    }),
  ]);

  // Calculate cancellation metrics
  const cancelledCount = byStatus.find(s => s.status === "CANCELLED")?._count || 0;
  const lateCancellations = await prisma.trainingAppointment.count({
    where: {
      ...baseFilter,
      status: "CANCELLED",
      is_late_cancellation: true,
    },
  });

  const cancellationRate =
    totalLessons > 0 ? Number(((cancelledCount / totalLessons) * 100).toFixed(1)) : 0;

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    totals: {
      total_lessons: totalLessons,
      cancelled: cancelledCount,
      late_cancellations: lateCancellations,
      cancellation_rate: cancellationRate,
    },
    by_status: byStatus.map(s => ({
      status: s.status,
      count: s._count,
    })),
    by_type: byType.map(t => ({
      type: t.type,
      count: t._count,
    })),
    peak_hours: peakHours.slice(0, 10).map(h => ({
      hour: Number(h.hour),
      count: Number(h.count),
    })),
    revenue_by_type: revenueByType.map(r => ({
      type: r.type,
      revenue: Number(r._sum.price || 0),
    })),
  };
}

// ============================================================================
// Instructor Analytics
// ============================================================================

export async function getInstructorAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;

  const [instructorMetrics, ratings] = await Promise.all([
    // Lessons per instructor
    prisma.$queryRaw<
      Array<{
        instructor_id: string;
        first_name: string;
        last_name: string;
        total_lessons: bigint;
        completed_lessons: bigint;
        revenue: number;
      }>
    >`
      SELECT
        i.id as instructor_id,
        i.first_name,
        i.last_name,
        COUNT(a.id) as total_lessons,
        COUNT(CASE WHEN a.status = 'COMPLETED' THEN 1 END) as completed_lessons,
        COALESCE(SUM(CASE WHEN a.is_paid = true THEN a.price ELSE 0 END), 0) as revenue
      FROM "DrivingInstructor" i
      LEFT JOIN "TrainingAppointment" a ON i.id = a.instructor_id
        AND a.start >= ${startDate}
        AND a.start <= ${endDate}
        AND a.deleted_at IS NULL
      WHERE i.deleted_at IS NULL
      ${branchId ? Prisma.sql`AND i."branch_Id" = ${branchId}` : Prisma.empty}
      GROUP BY i.id, i.first_name, i.last_name
      ORDER BY total_lessons DESC
    `,
    // Average ratings per instructor
    prisma.$queryRaw<
      Array<{
        instructor_id: string;
        avg_rating: number;
        total_ratings: bigint;
      }>
    >`
      SELECT
        a.instructor_id,
        AVG(lr.rating) as avg_rating,
        COUNT(lr.id) as total_ratings
      FROM "lesson_ratings" lr
      JOIN "TrainingAppointment" a ON lr.appointment_id = a.id
      WHERE lr.created_at >= ${startDate} AND lr.created_at <= ${endDate}
      GROUP BY a.instructor_id
    `,
  ]);

  // Merge ratings into instructor data
  const ratingsMap = new Map(ratings.map(r => [r.instructor_id, r]));

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    instructors: instructorMetrics.map(i => {
      const rating = ratingsMap.get(i.instructor_id);
      return {
        instructor_id: i.instructor_id,
        name: `${i.first_name} ${i.last_name}`,
        total_lessons: Number(i.total_lessons),
        completed_lessons: Number(i.completed_lessons),
        revenue: Number(i.revenue),
        avg_rating: rating ? Number(Number(rating.avg_rating).toFixed(1)) : null,
        total_ratings: rating ? Number(rating.total_ratings) : 0,
      };
    }),
  };
}

// ============================================================================
// Single Instructor Analytics (Own Data)
// ============================================================================

export async function getInstructorOwnAnalytics(instructorId: string, params: AnalyticsParams) {
  const { startDate, endDate } = params;

  const baseFilter = {
    instructor_id: instructorId,
    start: { gte: startDate, lte: endDate },
    deleted_at: null,
  };

  const [lessons, byStatus, byType, ratings, students] = await Promise.all([
    // Total lessons
    prisma.trainingAppointment.count({ where: baseFilter }),
    // Lessons by status
    prisma.trainingAppointment.groupBy({
      by: ["status"],
      _count: true,
      where: baseFilter,
    }),
    // Lessons by type
    prisma.trainingAppointment.groupBy({
      by: ["type"],
      _count: true,
      where: baseFilter,
    }),
    // Ratings
    prisma.lessonRating.aggregate({
      _avg: { rating: true },
      _count: true,
      where: {
        appointment: { instructor_id: instructorId },
        created_at: { gte: startDate, lte: endDate },
      },
    }),
    // Unique students taught
    prisma.trainingAppointment.groupBy({
      by: ["student_id"],
      where: baseFilter,
    }),
  ]);

  // Revenue calculation
  const revenue = await prisma.trainingAppointment.aggregate({
    _sum: { price: true },
    where: { ...baseFilter, is_paid: true },
  });

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    instructor_id: instructorId,
    totals: {
      total_lessons: lessons,
      unique_students: students.length,
      revenue: Number(revenue._sum.price || 0),
      avg_rating: ratings._avg.rating ? Number(Number(ratings._avg.rating).toFixed(1)) : null,
      total_ratings: ratings._count,
    },
    by_status: byStatus.map(s => ({
      status: s.status,
      count: s._count,
    })),
    by_type: byType.map(t => ({
      type: t.type,
      count: t._count,
    })),
  };
}

// ============================================================================
// Exam Analytics
// ============================================================================

export async function getExamAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;

  const baseFilter = {
    scheduled_date: { gte: startDate, lte: endDate },
    deleted_at: null,
    ...(branchId && { student: { branch_id: branchId } }),
  };

  const [totalExams, byResult, byType, byClass, firstAttemptPass] = await Promise.all([
    // Total exams
    prisma.studentExam.count({ where: baseFilter }),
    // Exams by result
    prisma.studentExam.groupBy({
      by: ["result"],
      _count: true,
      where: baseFilter,
    }),
    // Exams by type
    prisma.studentExam.groupBy({
      by: ["exam_type"],
      _count: true,
      where: baseFilter,
    }),
    // Exams by class
    prisma.$queryRaw<Array<{ class_name: string; total: bigint; passed: bigint }>>`
      SELECT
        c.name as class_name,
        COUNT(*) as total,
        COUNT(CASE WHEN se.result = 'PASSED' THEN 1 END) as passed
      FROM student_exams se
      JOIN "Class" c ON se.class_id = c.id
      WHERE se.scheduled_date >= ${startDate} AND se.scheduled_date <= ${endDate}
      AND se.deleted_at IS NULL
      ${branchId ? Prisma.sql`AND se.student_id IN (SELECT id FROM "Student" WHERE branch_id = ${branchId})` : Prisma.empty}
      GROUP BY c.name
      ORDER BY total DESC
    `,
    // First attempt pass rate
    prisma.studentExam.count({
      where: {
        ...baseFilter,
        attempt_number: 1,
        result: "PASSED",
      },
    }),
  ]);

  const passed = byResult.find(r => r.result === "PASSED")?._count || 0;
  const failed = byResult.find(r => r.result === "FAILED")?._count || 0;
  const totalWithResult = passed + failed;
  const passRate = totalWithResult > 0 ? Number(((passed / totalWithResult) * 100).toFixed(1)) : 0;

  // First attempt stats
  const firstAttemptTotal = await prisma.studentExam.count({
    where: { ...baseFilter, attempt_number: 1, result: { not: null } },
  });
  const firstTimePassRate =
    firstAttemptTotal > 0 ? Number(((firstAttemptPass / firstAttemptTotal) * 100).toFixed(1)) : 0;

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    totals: {
      total_exams: totalExams,
      passed: passed,
      failed: failed,
      pass_rate: passRate,
      first_time_pass_rate: firstTimePassRate,
    },
    by_type: byType.map(t => ({
      type: t.exam_type,
      count: t._count,
    })),
    by_class: byClass.map(c => ({
      class_name: c.class_name,
      total: Number(c.total),
      passed: Number(c.passed),
      pass_rate:
        Number(c.total) > 0 ? Number(((Number(c.passed) / Number(c.total)) * 100).toFixed(1)) : 0,
    })),
  };
}

// ============================================================================
// Financial Analytics
// ============================================================================

export async function getFinancialAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;

  const baseFilter = {
    issue_date: { gte: startDate, lte: endDate },
    deleted_at: null,
    voided_at: null,
    ...(branchId && { student: { branch_id: branchId } }),
  };

  const [invoiceTotals, byStatus, byPaymentType, revenueTrend, creditTransactions] =
    await Promise.all([
      // Invoice totals
      prisma.trainingInvoice.aggregate({
        _sum: { total_amount: true, amount_paid: true, balance_due: true },
        _count: true,
        where: baseFilter,
      }),
      // Invoices by status
      prisma.trainingInvoice.groupBy({
        by: ["status"],
        _count: true,
        _sum: { total_amount: true },
        where: baseFilter,
      }),
      // By payment type
      prisma.trainingInvoice.groupBy({
        by: ["payment_type"],
        _count: true,
        _sum: { total_amount: true },
        where: baseFilter,
      }),
      // Revenue trend (monthly)
      prisma.$queryRaw<Array<{ month: string; revenue: number; count: bigint }>>`
        SELECT
          TO_CHAR(issue_date, 'YYYY-MM') as month,
          COALESCE(SUM(total_amount), 0) as revenue,
          COUNT(*) as count
        FROM "TrainingInvoice"
        WHERE issue_date >= ${startDate} AND issue_date <= ${endDate}
        AND deleted_at IS NULL AND voided_at IS NULL
        AND status = 'PAID'
        ${branchId ? Prisma.sql`AND student_id IN (SELECT id FROM "Student" WHERE branch_id = ${branchId})` : Prisma.empty}
        GROUP BY TO_CHAR(issue_date, 'YYYY-MM')
        ORDER BY month
      `,
      // Credit transactions summary
      prisma.creditTransaction.groupBy({
        by: ["type"],
        _sum: { amount: true },
        _count: true,
        where: {
          created_at: { gte: startDate, lte: endDate },
          deleted_at: null,
          ...(branchId && { student: { branch_id: branchId } }),
        },
      }),
    ]);

  // Outstanding balance (DRAFT, SENT, OVERDUE are unpaid statuses)
  const outstanding = await prisma.trainingInvoice.aggregate({
    _sum: { balance_due: true },
    where: {
      status: { in: ["DRAFT", "SENT", "OVERDUE"] },
      deleted_at: null,
      voided_at: null,
      ...(branchId && { student: { branch_id: branchId } }),
    },
  });

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    totals: {
      total_invoices: invoiceTotals._count,
      total_invoiced: Number(invoiceTotals._sum.total_amount || 0),
      total_paid: Number(invoiceTotals._sum.amount_paid || 0),
      outstanding_balance: Number(outstanding._sum.balance_due || 0),
    },
    by_status: byStatus.map(s => ({
      status: s.status,
      count: s._count,
      amount: Number(s._sum.total_amount || 0),
    })),
    by_payment_type: byPaymentType.map(p => ({
      payment_type: p.payment_type,
      count: p._count,
      amount: Number(p._sum.total_amount || 0),
    })),
    revenue_trend: revenueTrend.map(t => ({
      month: t.month,
      revenue: Number(t.revenue),
      invoice_count: Number(t.count),
    })),
    credit_transactions: creditTransactions.map(t => ({
      type: t.type,
      total: Number(t._sum.amount || 0),
      count: t._count,
    })),
  };
}

// ============================================================================
// Vehicle Analytics
// ============================================================================

export async function getVehicleAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;

  const [vehicleUsage, totalVehicles, byStatus] = await Promise.all([
    // Vehicle usage stats
    prisma.$queryRaw<
      Array<{
        vehicle_id: string;
        vehicle_name: string;
        license_plate: string;
        total_appointments: bigint;
        total_hours: number;
      }>
    >`
      SELECT
        v.id as vehicle_id,
        v.name as vehicle_name,
        v.license_plate,
        COUNT(a.id) as total_appointments,
        COALESCE(SUM(EXTRACT(EPOCH FROM (a."end" - a.start)) / 3600), 0) as total_hours
      FROM "Vehicle" v
      LEFT JOIN "TrainingAppointment" a ON v.id = a.vehicle_id
        AND a.start >= ${startDate}
        AND a.start <= ${endDate}
        AND a.deleted_at IS NULL
        ${branchId ? Prisma.sql`AND a.student_id IN (SELECT id FROM "Student" WHERE branch_id = ${branchId})` : Prisma.empty}
      WHERE v.deleted_at IS NULL
      GROUP BY v.id, v.name, v.license_plate
      ORDER BY total_appointments DESC
    `,
    // Total vehicles
    prisma.vehicle.count({ where: { deleted_at: null } }),
    // Vehicles by status
    prisma.vehicle.groupBy({
      by: ["status"],
      _count: true,
      where: { deleted_at: null },
    }),
  ]);

  // Calculate utilization rates (assuming 8 hours/day availability)
  const periodDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const maxHoursPerVehicle = periodDays * 8; // 8 hours per day

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    totals: {
      total_vehicles: totalVehicles,
      period_days: periodDays,
    },
    by_status: byStatus.map(s => ({
      status: s.status,
      count: s._count,
    })),
    vehicles: vehicleUsage.map(v => ({
      vehicle_id: v.vehicle_id,
      name: v.vehicle_name,
      license_plate: v.license_plate,
      total_appointments: Number(v.total_appointments),
      total_hours: Number(Number(v.total_hours).toFixed(1)),
      utilization_percent:
        maxHoursPerVehicle > 0
          ? Number(((Number(v.total_hours) / maxHoursPerVehicle) * 100).toFixed(1))
          : 0,
    })),
  };
}

// ============================================================================
// Booking Conversion Analytics
// ============================================================================

export async function getBookingConversionAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;

  const baseFilter = {
    created_at: { gte: startDate, lte: endDate },
    deleted_at: null,
    ...(branchId && { student: { branch_id: branchId } }),
  };

  const [totalRequests, byStatus, byInstructor, conversionTrend] = await Promise.all([
    // Total booking requests
    prisma.bookingRequest.count({ where: baseFilter }),
    // Requests by status
    prisma.bookingRequest.groupBy({
      by: ["status"],
      _count: true,
      where: baseFilter,
    }),
    // Requests by instructor (top performers)
    prisma.$queryRaw<
      Array<{
        instructor_id: string;
        instructor_name: string;
        total_requests: bigint;
        approved_requests: bigint;
        rejected_requests: bigint;
      }>
    >`
      SELECT
        i.id as instructor_id,
        CONCAT(i.first_name, ' ', i.last_name) as instructor_name,
        COUNT(br.id) as total_requests,
        COUNT(CASE WHEN br.status = 'APPROVED' THEN 1 END) as approved_requests,
        COUNT(CASE WHEN br.status = 'REJECTED' THEN 1 END) as rejected_requests
      FROM "booking_requests" br
      JOIN "DrivingInstructor" i ON br.instructor_id = i.id
      WHERE br.created_at >= ${startDate} AND br.created_at <= ${endDate}
      AND br.deleted_at IS NULL
      ${branchId ? Prisma.sql`AND br.student_id IN (SELECT id FROM "Student" WHERE branch_id = ${branchId})` : Prisma.empty}
      GROUP BY i.id, i.first_name, i.last_name
      ORDER BY total_requests DESC
      LIMIT 10
    `,
    // Conversion trend (daily/weekly)
    prisma.$queryRaw<
      Array<{
        period: string;
        total: bigint;
        approved: bigint;
        rejected: bigint;
        expired: bigint;
      }>
    >`
      SELECT
        TO_CHAR(created_at, 'YYYY-MM-DD') as period,
        COUNT(*) as total,
        COUNT(CASE WHEN status = 'APPROVED' THEN 1 END) as approved,
        COUNT(CASE WHEN status = 'REJECTED' THEN 1 END) as rejected,
        COUNT(CASE WHEN status = 'EXPIRED' THEN 1 END) as expired
      FROM "booking_requests"
      WHERE created_at >= ${startDate} AND created_at <= ${endDate}
      AND deleted_at IS NULL
      ${branchId ? Prisma.sql`AND student_id IN (SELECT id FROM "Student" WHERE branch_id = ${branchId})` : Prisma.empty}
      GROUP BY TO_CHAR(created_at, 'YYYY-MM-DD')
      ORDER BY period
    `,
  ]);

  // Calculate conversion metrics
  const approved = byStatus.find(s => s.status === "APPROVED")?._count || 0;
  const rejected = byStatus.find(s => s.status === "REJECTED")?._count || 0;
  const expired = byStatus.find(s => s.status === "EXPIRED")?._count || 0;
  const pending = byStatus.find(s => s.status === "PENDING")?._count || 0;

  const conversionRate =
    totalRequests > 0 ? Number(((approved / totalRequests) * 100).toFixed(1)) : 0;
  const rejectionRate =
    totalRequests > 0 ? Number(((rejected / totalRequests) * 100).toFixed(1)) : 0;
  const expirationRate =
    totalRequests > 0 ? Number(((expired / totalRequests) * 100).toFixed(1)) : 0;

  // Average response time (for approved/rejected requests)
  const avgResponseTime = await prisma.$queryRaw<Array<{ avg_hours: number }>>`
    SELECT AVG(EXTRACT(EPOCH FROM (responded_at - created_at)) / 3600) as avg_hours
    FROM "booking_requests"
    WHERE created_at >= ${startDate} AND created_at <= ${endDate}
    AND deleted_at IS NULL
    AND responded_at IS NOT NULL
    ${branchId ? Prisma.sql`AND student_id IN (SELECT id FROM "Student" WHERE branch_id = ${branchId})` : Prisma.empty}
  `;

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    totals: {
      total_requests: totalRequests,
      approved: approved,
      rejected: rejected,
      expired: expired,
      pending: pending,
      conversion_rate: conversionRate,
      rejection_rate: rejectionRate,
      expiration_rate: expirationRate,
      avg_response_hours: avgResponseTime[0]?.avg_hours
        ? Number(Number(avgResponseTime[0].avg_hours).toFixed(1))
        : null,
    },
    by_status: byStatus.map(s => ({
      status: s.status,
      count: s._count,
    })),
    by_instructor: byInstructor.map(i => ({
      instructor_id: i.instructor_id,
      name: i.instructor_name,
      total_requests: Number(i.total_requests),
      approved: Number(i.approved_requests),
      rejected: Number(i.rejected_requests),
      conversion_rate:
        Number(i.total_requests) > 0
          ? Number(((Number(i.approved_requests) / Number(i.total_requests)) * 100).toFixed(1))
          : 0,
    })),
    conversion_trend: conversionTrend.map(t => ({
      period: t.period,
      total: Number(t.total),
      approved: Number(t.approved),
      rejected: Number(t.rejected),
      expired: Number(t.expired),
    })),
  };
}

// ============================================================================
// Cancellation Analytics
// ============================================================================

export async function getCancellationAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;

  const [
    cancellationRequests,
    byReason,
    lateCancellations,
    cancellationsByInstructor,
    cancellationTrend,
  ] = await Promise.all([
    // Total cancellation requests
    prisma.cancellationRequest.count({
      where: {
        created_at: { gte: startDate, lte: endDate },
        deleted_at: null,
        ...(branchId && {
          appointment: { student: { branch_id: branchId } },
        }),
      },
    }),
    // Cancellations by reason (from TrainingAppointment)
    prisma.trainingAppointment.groupBy({
      by: ["cancellation_reason"],
      _count: true,
      where: {
        cancelled_at: { gte: startDate, lte: endDate },
        status: "CANCELLED",
        deleted_at: null,
        cancellation_reason: { not: null },
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
    // Late cancellation stats
    prisma.trainingAppointment.aggregate({
      _count: true,
      where: {
        cancelled_at: { gte: startDate, lte: endDate },
        status: "CANCELLED",
        is_late_cancellation: true,
        deleted_at: null,
        ...(branchId && { student: { branch_id: branchId } }),
      },
    }),
    // Cancellations by instructor
    prisma.$queryRaw<
      Array<{
        instructor_id: string;
        instructor_name: string;
        total_cancellations: bigint;
        late_cancellations: bigint;
        student_cancellations: bigint;
        instructor_cancellations: bigint;
      }>
    >`
      SELECT
        i.id as instructor_id,
        CONCAT(i.first_name, ' ', i.last_name) as instructor_name,
        COUNT(a.id) as total_cancellations,
        COUNT(CASE WHEN a.is_late_cancellation = true THEN 1 END) as late_cancellations,
        COUNT(CASE WHEN a.cancelled_by = 'STUDENT' THEN 1 END) as student_cancellations,
        COUNT(CASE WHEN a.cancelled_by = 'INSTRUCTOR' THEN 1 END) as instructor_cancellations
      FROM "TrainingAppointment" a
      JOIN "DrivingInstructor" i ON a.instructor_id = i.id
      WHERE a.cancelled_at >= ${startDate} AND a.cancelled_at <= ${endDate}
      AND a.status = 'CANCELLED'
      AND a.deleted_at IS NULL
      ${branchId ? Prisma.sql`AND a.student_id IN (SELECT id FROM "Student" WHERE branch_id = ${branchId})` : Prisma.empty}
      GROUP BY i.id, i.first_name, i.last_name
      ORDER BY total_cancellations DESC
      LIMIT 10
    `,
    // Cancellation trend
    prisma.$queryRaw<
      Array<{
        period: string;
        total: bigint;
        late: bigint;
        by_student: bigint;
        by_instructor: bigint;
      }>
    >`
      SELECT
        TO_CHAR(cancelled_at, 'YYYY-MM-DD') as period,
        COUNT(*) as total,
        COUNT(CASE WHEN is_late_cancellation = true THEN 1 END) as late,
        COUNT(CASE WHEN cancelled_by = 'STUDENT' THEN 1 END) as by_student,
        COUNT(CASE WHEN cancelled_by = 'INSTRUCTOR' THEN 1 END) as by_instructor
      FROM "TrainingAppointment"
      WHERE cancelled_at >= ${startDate} AND cancelled_at <= ${endDate}
      AND status = 'CANCELLED'
      AND deleted_at IS NULL
      ${branchId ? Prisma.sql`AND student_id IN (SELECT id FROM "Student" WHERE branch_id = ${branchId})` : Prisma.empty}
      GROUP BY TO_CHAR(cancelled_at, 'YYYY-MM-DD')
      ORDER BY period
    `,
  ]);

  // Total cancelled appointments
  const totalCancelled = await prisma.trainingAppointment.count({
    where: {
      cancelled_at: { gte: startDate, lte: endDate },
      status: "CANCELLED",
      deleted_at: null,
      ...(branchId && { student: { branch_id: branchId } }),
    },
  });

  // Total appointments for cancellation rate
  const totalAppointments = await prisma.trainingAppointment.count({
    where: {
      start: { gte: startDate, lte: endDate },
      deleted_at: null,
      ...(branchId && { student: { branch_id: branchId } }),
    },
  });

  const cancellationRate =
    totalAppointments > 0 ? Number(((totalCancelled / totalAppointments) * 100).toFixed(1)) : 0;

  const lateCancellationRate =
    totalCancelled > 0 ? Number(((lateCancellations._count / totalCancelled) * 100).toFixed(1)) : 0;

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    totals: {
      total_cancelled: totalCancelled,
      total_appointments: totalAppointments,
      cancellation_rate: cancellationRate,
      late_cancellations: lateCancellations._count,
      late_cancellation_rate: lateCancellationRate,
      cancellation_requests: cancellationRequests,
    },
    by_reason: byReason.map(r => ({
      reason: r.cancellation_reason || "Unknown",
      count: r._count,
    })),
    by_instructor: cancellationsByInstructor.map(i => ({
      instructor_id: i.instructor_id,
      name: i.instructor_name,
      total_cancellations: Number(i.total_cancellations),
      late_cancellations: Number(i.late_cancellations),
      student_cancellations: Number(i.student_cancellations),
      instructor_cancellations: Number(i.instructor_cancellations),
    })),
    cancellation_trend: cancellationTrend.map(t => ({
      period: t.period,
      total: Number(t.total),
      late: Number(t.late),
      by_student: Number(t.by_student),
      by_instructor: Number(t.by_instructor),
    })),
  };
}

// ============================================================================
// Student Retention Analytics
// ============================================================================

export async function getStudentRetentionAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;
  const branchFilter = buildBranchFilter(branchId);

  const [statusCounts, statusTransitions, enrollmentsByMonth, completionTimeline] =
    await Promise.all([
      // Current status distribution
      prisma.student.groupBy({
        by: ["status"],
        _count: true,
        where: { deleted_at: null, ...branchFilter },
      }),
      // Status changes in period (estimate from created_at and status)
      prisma.$queryRaw<
        Array<{
          status: string;
          count: bigint;
          avg_days_to_status: number;
        }>
      >`
        SELECT
          status,
          COUNT(*) as count,
          AVG(EXTRACT(DAY FROM (NOW() - created_at))) as avg_days_to_status
        FROM "Student"
        WHERE deleted_at IS NULL
        ${branchId ? Prisma.sql`AND branch_id = ${branchId}` : Prisma.empty}
        GROUP BY status
      `,
      // New enrollments by month
      prisma.$queryRaw<Array<{ month: string; enrolled: bigint; dropped: bigint }>>`
        SELECT
          TO_CHAR(created_at, 'YYYY-MM') as month,
          COUNT(*) as enrolled,
          COUNT(CASE WHEN status IN ('Abgebrochen', 'Inaktiv') THEN 1 END) as dropped
        FROM "Student"
        WHERE created_at >= ${startDate} AND created_at <= ${endDate}
        AND deleted_at IS NULL
        ${branchId ? Prisma.sql`AND branch_id = ${branchId}` : Prisma.empty}
        GROUP BY TO_CHAR(created_at, 'YYYY-MM')
        ORDER BY month
      `,
      // Average time to completion
      prisma.$queryRaw<Array<{ avg_days: number; completed_count: bigint }>>`
        SELECT
          AVG(EXTRACT(DAY FROM (updated_at - created_at))) as avg_days,
          COUNT(*) as completed_count
        FROM "Student"
        WHERE status = 'Abgeschlossen'
        AND deleted_at IS NULL
        AND updated_at >= ${startDate} AND updated_at <= ${endDate}
        ${branchId ? Prisma.sql`AND branch_id = ${branchId}` : Prisma.empty}
      `,
    ]);

  // Calculate retention metrics
  const active = statusCounts.find(s => s.status === StudentStatus.ACTIVE)?._count || 0;
  const completed = statusCounts.find(s => s.status === StudentStatus.COMPLETED)?._count || 0;
  const dropped = statusCounts.find(s => s.status === StudentStatus.QUIT)?._count || 0;
  const inactive = statusCounts.find(s => s.status === StudentStatus.INACTIVE)?._count || 0;
  const total = statusCounts.reduce((sum, s) => sum + s._count, 0);

  const retentionRate = total > 0 ? Number((((total - dropped) / total) * 100).toFixed(1)) : 0;
  const completionRate = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0;
  const dropoutRate = total > 0 ? Number(((dropped / total) * 100).toFixed(1)) : 0;

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    totals: {
      total_students: total,
      active_students: active,
      completed_students: completed,
      dropped_students: dropped,
      inactive_students: inactive,
      retention_rate: retentionRate,
      completion_rate: completionRate,
      dropout_rate: dropoutRate,
      avg_days_to_completion: completionTimeline[0]?.avg_days
        ? Number(Number(completionTimeline[0].avg_days).toFixed(0))
        : null,
    },
    by_status: statusCounts.map(s => ({
      status: s.status || "Unknown",
      count: s._count,
      percentage: total > 0 ? Number(((s._count / total) * 100).toFixed(1)) : 0,
    })),
    status_metrics: statusTransitions.map(s => ({
      status: s.status || "Unknown",
      count: Number(s.count),
      avg_days: s.avg_days_to_status ? Number(Number(s.avg_days_to_status).toFixed(0)) : null,
    })),
    enrollment_trend: enrollmentsByMonth.map(e => ({
      month: e.month,
      enrolled: Number(e.enrolled),
      dropped: Number(e.dropped),
      net_change: Number(e.enrolled) - Number(e.dropped),
    })),
  };
}

// ============================================================================
// Instructor Utilization Analytics
// ============================================================================

export async function getInstructorUtilizationAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;

  const [instructorHours, blockedDays, utilizationByInstructor] = await Promise.all([
    // Total scheduled hours per instructor
    prisma.$queryRaw<
      Array<{
        instructor_id: string;
        instructor_name: string;
        scheduled_hours: number;
        completed_hours: number;
        cancelled_hours: number;
      }>
    >`
      SELECT
        i.id as instructor_id,
        CONCAT(i.first_name, ' ', i.last_name) as instructor_name,
        COALESCE(SUM(EXTRACT(EPOCH FROM (a."end" - a.start)) / 3600), 0) as scheduled_hours,
        COALESCE(SUM(CASE WHEN a.status = 'COMPLETED' THEN EXTRACT(EPOCH FROM (a."end" - a.start)) / 3600 ELSE 0 END), 0) as completed_hours,
        COALESCE(SUM(CASE WHEN a.status = 'CANCELLED' THEN EXTRACT(EPOCH FROM (a."end" - a.start)) / 3600 ELSE 0 END), 0) as cancelled_hours
      FROM "DrivingInstructor" i
      LEFT JOIN "TrainingAppointment" a ON i.id = a.instructor_id
        AND a.start >= ${startDate}
        AND a.start <= ${endDate}
        AND a.deleted_at IS NULL
      WHERE i.deleted_at IS NULL
      ${branchId ? Prisma.sql`AND i."branch_Id" = ${branchId}` : Prisma.empty}
      GROUP BY i.id, i.first_name, i.last_name
      ORDER BY scheduled_hours DESC
    `,
    // Blocked days per instructor
    prisma.$queryRaw<
      Array<{
        instructor_id: string;
        block_type: string;
        blocked_days: bigint;
      }>
    >`
      SELECT
        instructor_id,
        type as block_type,
        COUNT(*) as blocked_days
      FROM availability_overrides
      WHERE date >= ${startDate} AND date <= ${endDate}
      AND deleted_at IS NULL
      AND type = 'BLOCK'
      GROUP BY instructor_id, type
    `,
    // Weekly utilization pattern
    prisma.$queryRaw<
      Array<{
        day_of_week: number;
        avg_hours: number;
        appointment_count: bigint;
      }>
    >`
      SELECT
        EXTRACT(DOW FROM start) as day_of_week,
        AVG(EXTRACT(EPOCH FROM ("end" - start)) / 3600) as avg_hours,
        COUNT(*) as appointment_count
      FROM "TrainingAppointment"
      WHERE start >= ${startDate} AND start <= ${endDate}
      AND deleted_at IS NULL
      AND status NOT IN ('CANCELLED')
      ${branchId ? Prisma.sql`AND student_id IN (SELECT id FROM "Student" WHERE branch_id = ${branchId})` : Prisma.empty}
      GROUP BY EXTRACT(DOW FROM start)
      ORDER BY day_of_week
    `,
  ]);

  // Calculate period days for utilization
  const periodDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const workDays = Math.ceil(periodDays * (5 / 7)); // Approximate working days
  const maxHoursPerInstructor = workDays * 8; // 8 hours per day

  // Create blocked days map
  const blockedDaysMap = new Map<string, number>();
  blockedDays.forEach(b => {
    blockedDaysMap.set(b.instructor_id, Number(b.blocked_days));
  });

  // Day names for weekly pattern
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    summary: {
      period_days: periodDays,
      work_days: workDays,
      max_hours_per_instructor: maxHoursPerInstructor,
      total_instructors: instructorHours.length,
    },
    instructors: instructorHours.map(i => {
      const blockedDaysCount = blockedDaysMap.get(i.instructor_id) || 0;
      const availableHours = maxHoursPerInstructor - blockedDaysCount * 8;
      const utilizationRate =
        availableHours > 0
          ? Number(((Number(i.scheduled_hours) / availableHours) * 100).toFixed(1))
          : 0;

      return {
        instructor_id: i.instructor_id,
        name: i.instructor_name,
        scheduled_hours: Number(Number(i.scheduled_hours).toFixed(1)),
        completed_hours: Number(Number(i.completed_hours).toFixed(1)),
        cancelled_hours: Number(Number(i.cancelled_hours).toFixed(1)),
        blocked_days: blockedDaysCount,
        available_hours: availableHours,
        utilization_rate: utilizationRate,
      };
    }),
    weekly_pattern: utilizationByInstructor.map(w => ({
      day: dayNames[Number(w.day_of_week)],
      day_number: Number(w.day_of_week),
      avg_hours_per_appointment: Number(Number(w.avg_hours).toFixed(1)),
      total_appointments: Number(w.appointment_count),
    })),
  };
}

// ============================================================================
// Test Center Performance Analytics
// ============================================================================

export async function getTestCenterAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId: _branchId } = params;

  const [testCenterStats, examsByCenter, passRatesTrend] = await Promise.all([
    // Overall test center stats
    prisma.$queryRaw<
      Array<{
        center_id: string;
        center_name: string;
        city: string;
        total_exams: bigint;
        passed: bigint;
        failed: bigint;
        theory_exams: bigint;
        practical_exams: bigint;
      }>
    >`
      SELECT
        t.id as center_id,
        t.name as center_name,
        t.city,
        COUNT(se.id) as total_exams,
        COUNT(CASE WHEN se.result = 'PASSED' THEN 1 END) as passed,
        COUNT(CASE WHEN se.result = 'FAILED' THEN 1 END) as failed,
        COUNT(CASE WHEN se.exam_type = 'THEORY' THEN 1 END) as theory_exams,
        COUNT(CASE WHEN se.exam_type = 'PRACTICAL' THEN 1 END) as practical_exams
      FROM "Tuv" t
      LEFT JOIN "TestPlanner" tp ON t.id = tp.test_center_id
      LEFT JOIN student_exams se ON tp.id = se.test_planner_id
        AND se.scheduled_date >= ${startDate}
        AND se.scheduled_date <= ${endDate}
        AND se.deleted_at IS NULL
      WHERE t.deleted_at IS NULL AND t.is_active = true
      GROUP BY t.id, t.name, t.city
      ORDER BY total_exams DESC
    `,
    // Exams by center and type
    prisma.$queryRaw<
      Array<{
        center_name: string;
        exam_type: string;
        total: bigint;
        passed: bigint;
      }>
    >`
      SELECT
        t.name as center_name,
        se.exam_type,
        COUNT(*) as total,
        COUNT(CASE WHEN se.result = 'PASSED' THEN 1 END) as passed
      FROM student_exams se
      JOIN "TestPlanner" tp ON se.test_planner_id = tp.id
      JOIN "Tuv" t ON tp.test_center_id = t.id
      WHERE se.scheduled_date >= ${startDate} AND se.scheduled_date <= ${endDate}
      AND se.deleted_at IS NULL
      AND se.result IS NOT NULL
      GROUP BY t.name, se.exam_type
      ORDER BY t.name, se.exam_type
    `,
    // Monthly pass rate trend
    prisma.$queryRaw<
      Array<{
        month: string;
        total: bigint;
        passed: bigint;
      }>
    >`
      SELECT
        TO_CHAR(se.scheduled_date, 'YYYY-MM') as month,
        COUNT(*) as total,
        COUNT(CASE WHEN se.result = 'PASSED' THEN 1 END) as passed
      FROM student_exams se
      WHERE se.scheduled_date >= ${startDate} AND se.scheduled_date <= ${endDate}
      AND se.deleted_at IS NULL
      AND se.result IS NOT NULL
      GROUP BY TO_CHAR(se.scheduled_date, 'YYYY-MM')
      ORDER BY month
    `,
  ]);

  // Calculate overall metrics
  const totalExams = testCenterStats.reduce((sum, c) => sum + Number(c.total_exams), 0);
  const totalPassed = testCenterStats.reduce((sum, c) => sum + Number(c.passed), 0);
  const totalFailed = testCenterStats.reduce((sum, c) => sum + Number(c.failed), 0);
  const overallPassRate =
    totalPassed + totalFailed > 0
      ? Number(((totalPassed / (totalPassed + totalFailed)) * 100).toFixed(1))
      : 0;

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    totals: {
      total_centers: testCenterStats.filter(c => Number(c.total_exams) > 0).length,
      total_exams: totalExams,
      total_passed: totalPassed,
      total_failed: totalFailed,
      overall_pass_rate: overallPassRate,
    },
    test_centers: testCenterStats
      .filter(c => Number(c.total_exams) > 0)
      .map(c => {
        const passed = Number(c.passed);
        const failed = Number(c.failed);
        const passRate =
          passed + failed > 0 ? Number(((passed / (passed + failed)) * 100).toFixed(1)) : 0;

        return {
          center_id: c.center_id,
          name: c.center_name,
          city: c.city,
          total_exams: Number(c.total_exams),
          passed: passed,
          failed: failed,
          pass_rate: passRate,
          theory_exams: Number(c.theory_exams),
          practical_exams: Number(c.practical_exams),
        };
      }),
    by_type: examsByCenter.map(e => ({
      center_name: e.center_name,
      exam_type: e.exam_type,
      total: Number(e.total),
      passed: Number(e.passed),
      pass_rate:
        Number(e.total) > 0 ? Number(((Number(e.passed) / Number(e.total)) * 100).toFixed(1)) : 0,
    })),
    pass_rate_trend: passRatesTrend.map(t => ({
      month: t.month,
      total: Number(t.total),
      passed: Number(t.passed),
      pass_rate:
        Number(t.total) > 0 ? Number(((Number(t.passed) / Number(t.total)) * 100).toFixed(1)) : 0,
    })),
  };
}

// ============================================================================
// Document Compliance Analytics
// ============================================================================

export async function getDocumentComplianceAnalytics(params: AnalyticsParams) {
  const { startDate, endDate, branchId } = params;

  const [complianceByStatus, complianceByType, expiringDocuments, studentCompliance] =
    await Promise.all([
      // Compliance documents by status
      prisma.studentComplianceDocument.groupBy({
        by: ["status"],
        _count: true,
        where: {
          created_at: { gte: startDate, lte: endDate },
          deleted_at: null,
          ...(branchId && { student: { branch_id: branchId } }),
        },
      }),
      // Compliance documents by type
      prisma.studentComplianceDocument.groupBy({
        by: ["document_type"],
        _count: true,
        where: {
          deleted_at: null,
          ...(branchId && { student: { branch_id: branchId } }),
        },
      }),
      // Documents expiring soon (next 30 days)
      prisma.studentComplianceDocument.count({
        where: {
          expiry_date: {
            gte: new Date(),
            lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
          status: "VERIFIED",
          deleted_at: null,
          ...(branchId && { student: { branch_id: branchId } }),
        },
      }),
      // Student compliance overview
      prisma.$queryRaw<
        Array<{
          student_id: string;
          student_name: string;
          total_documents: bigint;
          verified_documents: bigint;
          pending_documents: bigint;
          rejected_documents: bigint;
        }>
      >`
        SELECT
          s.id as student_id,
          CONCAT(s.first_name, ' ', s.last_name) as student_name,
          COUNT(scd.id) as total_documents,
          COUNT(CASE WHEN scd.status = 'VERIFIED' THEN 1 END) as verified_documents,
          COUNT(CASE WHEN scd.status IN ('PENDING_SUBMISSION', 'PENDING_VERIFICATION') THEN 1 END) as pending_documents,
          COUNT(CASE WHEN scd.status = 'REJECTED' THEN 1 END) as rejected_documents
        FROM "Student" s
        LEFT JOIN student_compliance_documents scd ON s.id = scd.student_id AND scd.deleted_at IS NULL
        WHERE s.deleted_at IS NULL
        AND s.status = 'Aktiv'
        ${branchId ? Prisma.sql`AND s.branch_id = ${branchId}` : Prisma.empty}
        GROUP BY s.id, s.first_name, s.last_name
        HAVING COUNT(scd.id) > 0
        ORDER BY pending_documents DESC, total_documents DESC
        LIMIT 20
      `,
    ]);

  // Calculate totals
  const totalDocuments = complianceByStatus.reduce((sum, s) => sum + s._count, 0);
  const verified = complianceByStatus.find(s => s.status === "VERIFIED")?._count || 0;
  const pendingSubmission =
    complianceByStatus.find(s => s.status === "PENDING_SUBMISSION")?._count || 0;
  const pendingVerification =
    complianceByStatus.find(s => s.status === "PENDING_VERIFICATION")?._count || 0;
  const rejected = complianceByStatus.find(s => s.status === "REJECTED")?._count || 0;

  const complianceRate =
    totalDocuments > 0 ? Number(((verified / totalDocuments) * 100).toFixed(1)) : 0;

  // Total active students for compliance calculation
  const totalActiveStudents = await prisma.student.count({
    where: {
      status: StudentStatus.ACTIVE,
      deleted_at: null,
      ...buildBranchFilter(branchId),
    },
  });

  // Students with complete compliance
  const studentsWithCompleteCompliance = studentCompliance.filter(
    s => Number(s.pending_documents) === 0 && Number(s.rejected_documents) === 0
  ).length;

  return {
    period: { start: formatDate(startDate), end: formatDate(endDate) },
    totals: {
      total_documents: totalDocuments,
      verified: verified,
      pending_submission: pendingSubmission,
      pending_review: pendingVerification,
      rejected: rejected,
      expiring_soon: expiringDocuments,
      compliance_rate: complianceRate,
      total_active_students: totalActiveStudents,
      students_fully_compliant: studentsWithCompleteCompliance,
    },
    by_status: complianceByStatus.map(s => ({
      status: s.status,
      count: s._count,
      percentage: totalDocuments > 0 ? Number(((s._count / totalDocuments) * 100).toFixed(1)) : 0,
    })),
    by_type: complianceByType.map(t => ({
      document_type: t.document_type,
      count: t._count,
    })),
    student_compliance: studentCompliance.map(s => ({
      student_id: s.student_id,
      name: s.student_name,
      total_documents: Number(s.total_documents),
      verified: Number(s.verified_documents),
      pending: Number(s.pending_documents),
      rejected: Number(s.rejected_documents),
      is_compliant: Number(s.pending_documents) === 0 && Number(s.rejected_documents) === 0,
    })),
  };
}
