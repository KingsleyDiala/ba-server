import prisma from "../../../prismaClient.js";

// ============================================================================
// Entity Mutation Checkers
// These functions check if an entity has related records (mutations)
// that would prevent hard deletion
// ============================================================================

/**
 * Check if a User has any mutations (related records)
 * Returns true if the user has created any data in the system
 */
export async function userHasMutations(userId: string): Promise<boolean> {
  // Check for Account (Account uses entity_type + entity_id, not user_id directly)
  // But User can have accounts array linked via userId field
  const account = await prisma.account.findFirst({
    where: { userId: userId },
    select: { id: true },
  });

  if (account) {
    // Check for audit logs created by this user's account
    const hasAuditLogs =
      (await prisma.auditLog.count({
        where: { account_id: account.id },
        take: 1,
      })) > 0;

    if (hasAuditLogs) {
      return true;
    }

    // Check for sessions
    const hasSessions =
      (await prisma.session.count({
        where: { account_id: account.id },
        take: 1,
      })) > 0;

    if (hasSessions) {
      return true;
    }

    // Check for role assignments
    const hasRoles =
      (await prisma.accountRole.count({
        where: { account_id: account.id, deleted_at: null },
        take: 1,
      })) > 0;

    if (hasRoles) {
      return true;
    }
  }

  // Check for instructor profile
  const hasInstructor =
    (await prisma.drivingInstructor.count({
      where: { user_id: userId },
      take: 1,
    })) > 0;

  if (hasInstructor) {
    return true;
  }

  // Check for student profile
  const hasStudent =
    (await prisma.student.count({
      where: { userId },
      take: 1,
    })) > 0;

  if (hasStudent) {
    return true;
  }

  // Check for theme preferences
  const hasTheme =
    (await prisma.theme.count({
      where: { user_id: userId },
      take: 1,
    })) > 0;

  if (hasTheme) {
    return true;
  }

  // Check for availability entries
  const hasAvailability =
    (await prisma.availability.count({
      where: { user_id: userId },
      take: 1,
    })) > 0;

  if (hasAvailability) {
    return true;
  }

  return false;
}

/**
 * Check if an Account has any mutations
 */
export async function accountHasMutations(accountId: string): Promise<boolean> {
  // Check for audit logs
  const hasAuditLogs =
    (await prisma.auditLog.count({
      where: { account_id: accountId },
      take: 1,
    })) > 0;

  if (hasAuditLogs) {
    return true;
  }

  // Check for sessions
  const hasSessions =
    (await prisma.session.count({
      where: { account_id: accountId },
      take: 1,
    })) > 0;

  if (hasSessions) {
    return true;
  }

  // Check for role assignments
  const hasRoles =
    (await prisma.accountRole.count({
      where: { account_id: accountId, deleted_at: null },
      take: 1,
    })) > 0;

  if (hasRoles) {
    return true;
  }

  return false;
}

/**
 * Check if a Student has any mutations
 */
export async function studentHasMutations(studentId: string): Promise<boolean> {
  // Check for training invoices
  const hasInvoices =
    (await prisma.trainingInvoice.count({
      where: { student_id: studentId },
      take: 1,
    })) > 0;

  if (hasInvoices) {
    return true;
  }

  // Check for credit transactions
  const hasCredits =
    (await prisma.creditTransaction.count({
      where: { student_id: studentId },
      take: 1,
    })) > 0;

  if (hasCredits) {
    return true;
  }

  // Check for booking requests
  const hasBookings =
    (await prisma.bookingRequest.count({
      where: { student_id: studentId },
      take: 1,
    })) > 0;

  if (hasBookings) {
    return true;
  }

  // Check for training appointments
  const hasAppointments =
    (await prisma.trainingAppointment.count({
      where: { student_id: studentId },
      take: 1,
    })) > 0;

  if (hasAppointments) {
    return true;
  }

  // Check for lesson attendance records
  const hasAttendance =
    (await prisma.lessonAttendance.count({
      where: { student_id: studentId },
      take: 1,
    })) > 0;

  if (hasAttendance) {
    return true;
  }

  // Check for chapter completions
  const hasChapterCompletions =
    (await prisma.chapterCompletion.count({
      where: { student_id: studentId },
      take: 1,
    })) > 0;

  if (hasChapterCompletions) {
    return true;
  }

  return false;
}

/**
 * Check if a DrivingInstructor has any mutations
 */
export async function instructorHasMutations(instructorId: string): Promise<boolean> {
  // Check for lessons
  const hasLessons =
    (await prisma.lesson.count({
      where: { instructor_id: instructorId },
      take: 1,
    })) > 0;

  if (hasLessons) {
    return true;
  }

  // Check for training appointments
  const hasAppointments =
    (await prisma.trainingAppointment.count({
      where: { instructor_id: instructorId },
      take: 1,
    })) > 0;

  if (hasAppointments) {
    return true;
  }

  // Check for booking requests
  const hasBookings =
    (await prisma.bookingRequest.count({
      where: { instructor_id: instructorId },
      take: 1,
    })) > 0;

  if (hasBookings) {
    return true;
  }

  // Check for availability schedules
  const hasAvailability =
    (await prisma.availability.count({
      where: { instructor_id: instructorId },
      take: 1,
    })) > 0;

  if (hasAvailability) {
    return true;
  }

  // Check for availability overrides
  const hasOverrides =
    (await prisma.availabilityOverride.count({
      where: { instructor_id: instructorId },
      take: 1,
    })) > 0;

  if (hasOverrides) {
    return true;
  }

  return false;
}

/**
 * Check if a Vehicle has any mutations
 */
export async function vehicleHasMutations(vehicleId: string): Promise<boolean> {
  // Check for training appointments
  const hasAppointments =
    (await prisma.trainingAppointment.count({
      where: { vehicle_id: vehicleId },
      take: 1,
    })) > 0;

  if (hasAppointments) {
    return true;
  }

  // Check for booking requests
  const hasBookingRequests =
    (await prisma.bookingRequest.count({
      where: { vehicle_id: vehicleId },
      take: 1,
    })) > 0;

  if (hasBookingRequests) {
    return true;
  }

  // Note: Vehicle doesn't have a direct branch relation
  // Instructors are linked via many-to-many in DrivingInstructorToVehicle

  return false;
}

/**
 * Check if a Role has any mutations
 */
export async function roleHasMutations(roleId: string): Promise<boolean> {
  // Check for account assignments
  const hasAccounts =
    (await prisma.accountRole.count({
      where: { role_id: roleId, deleted_at: null },
      take: 1,
    })) > 0;

  if (hasAccounts) {
    return true;
  }

  // Check for permission assignments
  const hasPermissions =
    (await prisma.rolePermission.count({
      where: { role_id: roleId, deleted_at: null },
      take: 1,
    })) > 0;

  if (hasPermissions) {
    return true;
  }

  return false;
}

/**
 * Check if a Branch has any mutations
 */
export async function branchHasMutations(branchId: string): Promise<boolean> {
  // Check for instructors (many-to-many branches relation)
  const hasInstructors =
    (await prisma.drivingInstructor.count({
      where: { branches: { some: { id: branchId } } },
      take: 1,
    })) > 0;

  if (hasInstructors) {
    return true;
  }

  // Check for students
  const hasStudents =
    (await prisma.student.count({
      where: { branch_id: branchId },
      take: 1,
    })) > 0;

  if (hasStudents) {
    return true;
  }

  // Note: Vehicles don't have a direct branch relation

  return false;
}

/**
 * Check if a Session has any mutations
 * Sessions are ephemeral and typically can be hard deleted
 */
export async function sessionHasMutations(_sessionId: string): Promise<boolean> {
  // Sessions are self-contained and don't have child records
  return false;
}

/**
 * Check if a BookingRequest has any mutations
 */
export async function bookingRequestHasMutations(bookingRequestId: string): Promise<boolean> {
  // Check if the booking resulted in an appointment
  const request = await prisma.bookingRequest.findUnique({
    where: { id: bookingRequestId },
    select: { appointment_id: true },
  });

  return request?.appointment_id !== null;
}

// ============================================================================
// Generic Mutation Checker
// ============================================================================

type MutationChecker = (entityId: string) => Promise<boolean>;

const mutationCheckers: Record<string, MutationChecker> = {
  User: userHasMutations,
  Account: accountHasMutations,
  Student: studentHasMutations,
  DrivingInstructor: instructorHasMutations,
  Vehicle: vehicleHasMutations,
  Role: roleHasMutations,
  Branch: branchHasMutations,
  Session: sessionHasMutations,
  BookingRequest: bookingRequestHasMutations,
};

/**
 * Check if an entity has mutations using the appropriate checker
 * Returns false if no checker is defined (default to allowing hard delete if configured)
 */
export async function entityHasMutations(entityName: string, entityId: string): Promise<boolean> {
  const checker = mutationCheckers[entityName];
  if (!checker) {
    // No checker defined - assume entity may have mutations (safer)
    // For entities without checkers, rely on allow_hard_delete config
    return true;
  }

  return checker(entityId);
}

/**
 * Get count of related records for an entity (for UI display)
 */
export async function getEntityRelatedRecordCount(
  entityName: string,
  entityId: string
): Promise<number> {
  // This is a simplified version - could be expanded to return detailed counts
  const hasMutations = await entityHasMutations(entityName, entityId);
  return hasMutations ? 1 : 0; // Return 1 if has mutations, 0 otherwise
}
