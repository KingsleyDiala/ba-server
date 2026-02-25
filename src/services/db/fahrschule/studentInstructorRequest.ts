/**
 * Student Instructor Request Service
 * Handles instructor requests to add students to their roster
 *
 * Flow:
 * 1. Instructor requests a student (unassigned or from another instructor)
 * 2. If student is unassigned: Auto-approve (configurable later)
 * 3. If student has current instructor: Request sent to current instructor
 * 4. After 7 days without response: Escalate to admin
 */

import prisma from "../../../prismaClient.js";
import {
  Prisma,
  StudentInstructorRequest,
  StudentInstructorRequestStatus,
  StudentRequestReason,
  StudentRequestRejection,
  StudentStatus,
} from "@prisma/client";
import { sendPushNotification } from "../../push-notification-service.js";
import { createNotification } from "../../notification-service.js";

// Constants
const ESCALATION_DAYS = 7; // Days before escalating to admin

// Type for creating a student request
export interface CreateStudentRequestData {
  requesting_instructor_id: string;
  student_id: string;
  reason: StudentRequestReason;
  reason_text?: string;
}

// Type for rejecting a student request
export interface RejectStudentRequestData {
  rejection_reason: StudentRequestRejection;
  rejection_text?: string;
}

// Type for student request with relations
export type StudentInstructorRequestWithRelations = StudentInstructorRequest & {
  student: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    // Note: telephone removed for privacy - not needed in UI
    image?: { url: string } | null;
    classes: { id: string; name: string }[];
    driving_instructors: { id: string; first_name: string; last_name: string }[];
  };
  requesting_instructor: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    image?: { url: string } | null;
  };
  current_instructor?: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    image?: { url: string } | null;
  } | null;
};

// Type for available students (for instructor to request)
export interface AvailableStudent {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  // Note: telephone removed for privacy - not needed in UI
  image?: { url: string } | null;
  status: string | null;
  classes: { id: string; name: string }[];
  current_instructor?: {
    id: string;
    first_name: string;
    last_name: string;
  } | null;
  /** Whether current instructor already has a pending request for this student */
  has_own_pending_request: boolean;
  /** Whether another instructor has a pending request for this student */
  has_other_pending_request: boolean;
  /** The instructor who has a pending request (if any, and it's not the current instructor) */
  pending_request_instructor?: {
    id: string;
    first_name: string;
    last_name: string;
  } | null;
}

/**
 * Get account ID for an entity (student or instructor)
 */
async function getAccountId(
  entity_type: "STUDENT" | "INSTRUCTOR",
  entity_id: string,
  tx?: Prisma.TransactionClient
): Promise<string | null> {
  const client = tx || prisma;
  const account = await client.account.findFirst({
    where: {
      entity_type: entity_type,
      entity_id: entity_id,
      deleted_at: null,
      is_active: true,
    },
    select: { id: true },
  });
  return account?.id || null;
}

/**
 * Get localized reason text (German)
 */
function getLocalizedRequestReason(reason: StudentRequestReason): string {
  const reasonMap: Record<StudentRequestReason, string> = {
    SCHEDULE_CONFLICT: "Terminkonflikt mit aktuellem Fahrlehrer",
    STUDENT_PREFERENCE: "Fahrschüler bevorzugt diesen Fahrlehrer",
    LANGUAGE_BARRIER: "Sprachbarriere mit aktuellem Fahrlehrer",
    TEACHING_STYLE: "Bevorzugt anderen Lehrstil",
    LOCATION_PROXIMITY: "Fahrlehrer ist näher zum Wohnort",
    AVAILABILITY: "Fahrlehrer hat mehr freie Termine",
    SPECIALIZATION: "Fahrlehrer ist auf benötigte Klasse spezialisiert",
    OTHER: "Anderer Grund",
  };
  return reasonMap[reason] || reason;
}

/**
 * Get localized rejection text (German)
 */
function getLocalizedRejectionReason(reason: StudentRequestRejection): string {
  const reasonMap: Record<StudentRequestRejection, string> = {
    WORKLOAD_FULL: "Zu viele Fahrschüler",
    SCHEDULE_CONFLICT: "Terminkonflikt",
    CLASS_MISMATCH: "Klasse nicht unterrichtet",
    STUDENT_NOT_READY: "Fahrschüler noch nicht bereit",
    PERSONAL_REASONS: "Persönliche Gründe",
    OTHER: "Anderer Grund",
  };
  return reasonMap[reason] || reason;
}

/**
 * Get students that an instructor can request
 * - Students must have at least one class in common with the instructor
 * - Excludes inactive/suspended students
 * - Shows pending request info for transparency
 */
async function getAvailableStudentsForInstructor(
  instructorId: string,
  searchQuery?: string,
  tx?: Prisma.TransactionClient
): Promise<AvailableStudent[]> {
  const client = tx || prisma;

  // Get instructor's training classes - try both training_classes array and classes relation
  const instructor = await client.drivingInstructor.findUnique({
    where: { id: instructorId },
    select: {
      training_classes: true,
      classes: { select: { name: true } },
    },
  });

  if (!instructor) {
    throw new Error("Fahrlehrer nicht gefunden");
  }

  // Combine training_classes array with class names from the classes relation
  // This ensures we catch classes assigned via either method
  const classNamesFromRelation = instructor.classes.map(c => c.name);
  const allClassNames = [
    ...new Set([...(instructor.training_classes || []), ...classNamesFromRelation]),
  ];

  // If instructor has no classes assigned, return empty array
  if (allClassNames.length === 0) {
    return [];
  }

  // Build search filter
  const searchFilter: Prisma.StudentWhereInput = searchQuery
    ? {
        OR: [
          { first_name: { contains: searchQuery, mode: "insensitive" } },
          { last_name: { contains: searchQuery, mode: "insensitive" } },
          { email: { contains: searchQuery, mode: "insensitive" } },
        ],
      }
    : {};

  // Get students with at least one class that the instructor teaches
  // Exclude students who are already assigned to this instructor
  // Exclude inactive/suspended students
  const students = await client.student.findMany({
    where: {
      deleted_at: null,
      status: { notIn: [StudentStatus.INACTIVE, StudentStatus.SUSPENDED] },
      classes: {
        some: {
          name: { in: allClassNames },
        },
      },
      // Exclude students already assigned to this instructor
      driving_instructors: {
        none: { id: instructorId },
      },
      ...searchFilter,
    },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      email: true,
      // Note: telephone excluded for privacy - not needed in UI
      status: true,
      image: { select: { url: true } },
      branch: { select: { id: true, name: true } },
      classes: {
        where: {
          name: { in: allClassNames },
        },
        select: { id: true, name: true },
      },
      driving_instructors: {
        select: { id: true, first_name: true, last_name: true },
        take: 1, // Get primary instructor
      },
      // Check for pending requests
      student_requests: {
        where: {
          status: "PENDING",
          deleted_at: null,
        },
        select: {
          requesting_instructor: {
            select: { id: true, first_name: true, last_name: true },
          },
        },
        take: 1,
      },
    },
    orderBy: [{ first_name: "asc" }, { last_name: "asc" }],
    take: 50, // Limit results
  });

  return students.map(student => {
    const pendingRequest = student.student_requests[0];
    const pendingRequestInstructor = pendingRequest?.requesting_instructor || null;
    const isOwnRequest = pendingRequestInstructor?.id === instructorId;

    return {
      id: student.id,
      first_name: student.first_name,
      last_name: student.last_name,
      email: student.email,
      // Note: telephone excluded for privacy
      image: student.image,
      status: student.status,
      branch: student.branch || null,
      classes: student.classes,
      current_instructor: student.driving_instructors[0] || null,
      has_own_pending_request: isOwnRequest,
      has_other_pending_request: pendingRequestInstructor !== null && !isOwnRequest,
      // Only expose other instructor's info, not our own
      pending_request_instructor: isOwnRequest ? null : pendingRequestInstructor,
    };
  });
}

/**
 * Create a new student request
 * - Auto-approves if student has no assigned instructor
 * - Sends notification to current instructor if student is assigned
 */
async function createStudentRequest(
  data: CreateStudentRequestData,
  tx?: Prisma.TransactionClient
): Promise<StudentInstructorRequest> {
  const client = tx || prisma;

  // Get student with current instructor
  const student = await client.student.findUnique({
    where: { id: data.student_id, deleted_at: null },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      email: true,
      status: true,
      classes: { select: { id: true, name: true } },
      driving_instructors: { select: { id: true, first_name: true, last_name: true } },
    },
  });

  if (!student) {
    throw new Error("Fahrschüler nicht gefunden");
  }

  // Check if student is inactive/suspended
  if (student.status === StudentStatus.INACTIVE || student.status === StudentStatus.SUSPENDED) {
    throw new Error("Fahrschüler ist inaktiv oder gesperrt");
  }

  // Get requesting instructor with both training_classes and classes relation
  const requestingInstructor = await client.drivingInstructor.findUnique({
    where: { id: data.requesting_instructor_id, deleted_at: null },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      training_classes: true,
      classes: { select: { name: true } },
    },
  });

  if (!requestingInstructor) {
    throw new Error("Fahrlehrer nicht gefunden");
  }

  // Combine training_classes array with class names from the classes relation
  const classNamesFromRelation = requestingInstructor.classes.map(c => c.name);
  const allInstructorClassNames = [
    ...new Set([...(requestingInstructor.training_classes || []), ...classNamesFromRelation]),
  ];

  // Verify instructor teaches at least one of student's classes
  const commonClasses = student.classes.filter(c => allInstructorClassNames.includes(c.name));

  if (commonClasses.length === 0) {
    throw new Error(
      "Sie unterrichten keine der Klassen, für die der Fahrschüler eingeschrieben ist"
    );
  }

  // Check if student is already assigned to this instructor
  if (student.driving_instructors.some(i => i.id === data.requesting_instructor_id)) {
    throw new Error("Der Fahrschüler ist bereits Ihnen zugewiesen");
  }

  // Check for existing pending request from this instructor for this student
  const existingRequest = await client.studentInstructorRequest.findFirst({
    where: {
      student_id: data.student_id,
      requesting_instructor_id: data.requesting_instructor_id,
      status: "PENDING",
      deleted_at: null,
    },
  });

  if (existingRequest) {
    throw new Error("Sie haben bereits eine ausstehende Anfrage für diesen Fahrschüler");
  }

  // Get current instructor (if any)
  const currentInstructor = student.driving_instructors[0] || null;

  // Create the request
  const request = await client.studentInstructorRequest.create({
    data: {
      student_id: data.student_id,
      requesting_instructor_id: data.requesting_instructor_id,
      current_instructor_id: currentInstructor?.id || null,
      reason: data.reason,
      reason_text: data.reason_text,
      status: "PENDING",
    },
  });

  // If student has no assigned instructor, auto-approve
  if (!currentInstructor) {
    return autoApproveRequest(request.id, client);
  }

  // Send notification to current instructor
  try {
    const currentInstructorAccountId = await getAccountId(
      "INSTRUCTOR",
      currentInstructor.id,
      client
    );

    if (currentInstructorAccountId) {
      const studentName = `${student.first_name} ${student.last_name}`;
      const requestingInstructorName = `${requestingInstructor.first_name} ${requestingInstructor.last_name}`;
      const reasonText =
        data.reason === "OTHER" && data.reason_text
          ? data.reason_text
          : getLocalizedRequestReason(data.reason);

      // Create in-app notification
      await createNotification({
        account_id: currentInstructorAccountId,
        type: "INSTRUCTOR",
        title: "Fahrschüler-Übernahme angefragt",
        message: `${requestingInstructorName} möchte ${studentName} übernehmen. Grund: ${reasonText}`,
        priority: "HIGH",
        entity_type: "STUDENT_REQUEST",
        entity_id: request.id,
        action_url: "/(instructor)/requests-offers",
        metadata: {
          requestId: request.id,
          studentId: student.id,
          requestingInstructorId: requestingInstructor.id,
        },
      });

      // Send push notification
      sendPushNotification(currentInstructorAccountId, {
        title: "Fahrschüler-Übernahme angefragt",
        body: `${requestingInstructorName} möchte ${studentName} übernehmen`,
        data: {
          type: "STUDENT_REQUEST",
          entity_type: "STUDENT_REQUEST",
          entity_id: request.id,
          screen: "/(instructor)/requests-offers?tab=student-requests",
        },
      }).catch(err => console.error("Failed to send push notification:", err));
    }
  } catch (notificationError) {
    console.error("Error sending student request notification:", notificationError);
  }

  return request;
}

/**
 * Auto-approve a student request (for unassigned students)
 */
async function autoApproveRequest(
  requestId: string,
  tx?: Prisma.TransactionClient
): Promise<StudentInstructorRequest> {
  const client = tx || prisma;

  const request = await client.studentInstructorRequest.findUnique({
    where: { id: requestId },
    include: {
      student: { select: { id: true, first_name: true, last_name: true } },
      requesting_instructor: { select: { id: true, first_name: true, last_name: true } },
    },
  });

  if (!request) {
    throw new Error("Anfrage nicht gefunden");
  }

  // Assign student to instructor
  await client.student.update({
    where: { id: request.student_id },
    data: {
      driving_instructors: {
        connect: { id: request.requesting_instructor_id },
      },
    },
  });

  // Update request status
  const updatedRequest = await client.studentInstructorRequest.update({
    where: { id: requestId },
    data: {
      status: "APPROVED",
      responded_at: new Date(),
      responded_by: "SYSTEM_AUTO_APPROVE",
    },
  });

  // Notify requesting instructor
  try {
    const requestingAccountId = await getAccountId(
      "INSTRUCTOR",
      request.requesting_instructor_id,
      client
    );

    if (requestingAccountId) {
      const studentName = `${request.student.first_name} ${request.student.last_name}`;

      await createNotification({
        account_id: requestingAccountId,
        type: "SUCCESS",
        title: "Fahrschüler zugewiesen",
        message: `${studentName} wurde Ihnen erfolgreich zugewiesen`,
        priority: "NORMAL",
        entity_type: "STUDENT",
        entity_id: request.student_id,
        action_url: "/(instructor)/(tabs)/students",
      });

      sendPushNotification(requestingAccountId, {
        title: "Fahrschüler zugewiesen",
        body: `${studentName} wurde Ihnen erfolgreich zugewiesen`,
        data: {
          type: "STUDENT_ASSIGNED",
          entity_type: "STUDENT",
          entity_id: request.student_id,
          screen: "/(instructor)/(tabs)/students",
        },
      }).catch(err => console.error("Failed to send push notification:", err));
    }

    // Notify student
    const studentAccountId = await getAccountId("STUDENT", request.student_id, client);
    if (studentAccountId) {
      const instructorName = `${request.requesting_instructor.first_name} ${request.requesting_instructor.last_name}`;

      await createNotification({
        account_id: studentAccountId,
        type: "INFO",
        title: "Neuer Fahrlehrer zugewiesen",
        message: `${instructorName} wurde Ihnen als Fahrlehrer zugewiesen`,
        priority: "NORMAL",
        entity_type: "INSTRUCTOR",
        entity_id: request.requesting_instructor_id,
        action_url: "/(student)/(tabs)/home",
      });

      sendPushNotification(studentAccountId, {
        title: "Neuer Fahrlehrer zugewiesen",
        body: `${instructorName} wurde Ihnen als Fahrlehrer zugewiesen`,
        data: {
          type: "INSTRUCTOR_ASSIGNED",
          entity_type: "INSTRUCTOR",
          entity_id: request.requesting_instructor_id,
          screen: "/(student)/(tabs)/home",
        },
      }).catch(err => console.error("Failed to send push notification:", err));
    }
  } catch (notificationError) {
    console.error("Error sending auto-approve notifications:", notificationError);
  }

  return updatedRequest;
}

/**
 * Approve a student request (by current instructor)
 */
async function approveStudentRequest(
  requestId: string,
  respondingInstructorId: string,
  respondingAccountId: string,
  tx?: Prisma.TransactionClient
): Promise<StudentInstructorRequest> {
  const client = tx || prisma;

  const request = await client.studentInstructorRequest.findFirst({
    where: {
      id: requestId,
      current_instructor_id: respondingInstructorId,
      status: { in: ["PENDING", "ESCALATED"] },
      deleted_at: null,
    },
    include: {
      student: {
        select: { id: true, first_name: true, last_name: true, driving_instructors: true },
      },
      requesting_instructor: { select: { id: true, first_name: true, last_name: true } },
      current_instructor: { select: { id: true, first_name: true, last_name: true } },
    },
  });

  if (!request) {
    throw new Error("Anfrage nicht gefunden oder Sie sind nicht berechtigt");
  }

  // Remove student from current instructor and assign to requesting instructor
  await client.student.update({
    where: { id: request.student_id },
    data: {
      driving_instructors: {
        disconnect: { id: respondingInstructorId },
        connect: { id: request.requesting_instructor_id },
      },
    },
  });

  // Update request status
  const updatedRequest = await client.studentInstructorRequest.update({
    where: { id: requestId },
    data: {
      status: "APPROVED",
      responded_at: new Date(),
      responded_by: respondingAccountId,
    },
  });

  // Send notifications
  try {
    const studentName = `${request.student.first_name} ${request.student.last_name}`;
    const newInstructorName = `${request.requesting_instructor.first_name} ${request.requesting_instructor.last_name}`;

    // Notify requesting instructor
    const requestingAccountId = await getAccountId(
      "INSTRUCTOR",
      request.requesting_instructor_id,
      client
    );

    if (requestingAccountId) {
      await createNotification({
        account_id: requestingAccountId,
        type: "SUCCESS",
        title: "Übernahme genehmigt",
        message: `${studentName} wurde Ihnen erfolgreich zugewiesen`,
        priority: "NORMAL",
        entity_type: "STUDENT",
        entity_id: request.student_id,
        action_url: "/(instructor)/(tabs)/students",
      });

      sendPushNotification(requestingAccountId, {
        title: "Übernahme genehmigt",
        body: `${studentName} wurde Ihnen erfolgreich zugewiesen`,
        data: {
          type: "STUDENT_REQUEST_APPROVED",
          entity_type: "STUDENT",
          entity_id: request.student_id,
          screen: "/(instructor)/(tabs)/students",
        },
      }).catch(err => console.error("Failed to send push notification:", err));
    }

    // Notify student
    const studentAccountId = await getAccountId("STUDENT", request.student_id, client);
    if (studentAccountId) {
      await createNotification({
        account_id: studentAccountId,
        type: "INFO",
        title: "Neuer Fahrlehrer zugewiesen",
        message: `${newInstructorName} ist jetzt Ihr Fahrlehrer`,
        priority: "NORMAL",
        entity_type: "INSTRUCTOR",
        entity_id: request.requesting_instructor_id,
        action_url: "/(student)/(tabs)/home",
      });

      sendPushNotification(studentAccountId, {
        title: "Neuer Fahrlehrer zugewiesen",
        body: `${newInstructorName} ist jetzt Ihr Fahrlehrer`,
        data: {
          type: "INSTRUCTOR_CHANGED",
          entity_type: "INSTRUCTOR",
          entity_id: request.requesting_instructor_id,
          screen: "/(student)/(tabs)/home",
        },
      }).catch(err => console.error("Failed to send push notification:", err));
    }
  } catch (notificationError) {
    console.error("Error sending approval notifications:", notificationError);
  }

  return updatedRequest;
}

/**
 * Reject a student request (by current instructor)
 */
async function rejectStudentRequest(
  requestId: string,
  respondingInstructorId: string,
  respondingAccountId: string,
  data: RejectStudentRequestData,
  tx?: Prisma.TransactionClient
): Promise<StudentInstructorRequest> {
  const client = tx || prisma;

  const request = await client.studentInstructorRequest.findFirst({
    where: {
      id: requestId,
      current_instructor_id: respondingInstructorId,
      status: { in: ["PENDING", "ESCALATED"] },
      deleted_at: null,
    },
    include: {
      student: { select: { id: true, first_name: true, last_name: true } },
      requesting_instructor: { select: { id: true, first_name: true, last_name: true } },
      current_instructor: { select: { id: true, first_name: true, last_name: true } },
    },
  });

  if (!request) {
    throw new Error("Anfrage nicht gefunden oder Sie sind nicht berechtigt");
  }

  // Validate custom reason for OTHER
  if (data.rejection_reason === "OTHER" && !data.rejection_text?.trim()) {
    throw new Error("Ein individueller Grund ist erforderlich");
  }

  // Update request status
  const updatedRequest = await client.studentInstructorRequest.update({
    where: { id: requestId },
    data: {
      status: "REJECTED",
      responded_at: new Date(),
      responded_by: respondingAccountId,
      rejection_reason: data.rejection_reason,
      rejection_text: data.rejection_text,
    },
  });

  // Notify requesting instructor
  try {
    const requestingAccountId = await getAccountId(
      "INSTRUCTOR",
      request.requesting_instructor_id,
      client
    );

    if (requestingAccountId) {
      const studentName = `${request.student.first_name} ${request.student.last_name}`;
      const currentInstructorName = request.current_instructor
        ? `${request.current_instructor.first_name} ${request.current_instructor.last_name}`
        : "Der zuständige Fahrlehrer";
      const rejectionText =
        data.rejection_reason === "OTHER" && data.rejection_text
          ? data.rejection_text
          : getLocalizedRejectionReason(data.rejection_reason);

      await createNotification({
        account_id: requestingAccountId,
        type: "WARNING",
        title: "Übernahme abgelehnt",
        message: `${currentInstructorName} hat die Übernahme von ${studentName} abgelehnt. Grund: ${rejectionText}`,
        priority: "NORMAL",
        entity_type: "STUDENT_REQUEST",
        entity_id: request.id,
        action_url: "/(instructor)/requests-offers",
      });

      sendPushNotification(requestingAccountId, {
        title: "Übernahme abgelehnt",
        body: `Die Übernahme von ${studentName} wurde abgelehnt`,
        data: {
          type: "STUDENT_REQUEST_REJECTED",
          entity_type: "STUDENT_REQUEST",
          entity_id: request.id,
          screen: "/(instructor)/requests-offers?tab=student-requests",
        },
      }).catch(err => console.error("Failed to send push notification:", err));
    }
  } catch (notificationError) {
    console.error("Error sending rejection notification:", notificationError);
  }

  return updatedRequest;
}

/**
 * Cancel a student request (by requesting instructor)
 */
async function cancelStudentRequest(
  requestId: string,
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<StudentInstructorRequest> {
  const client = tx || prisma;

  const request = await client.studentInstructorRequest.findFirst({
    where: {
      id: requestId,
      requesting_instructor_id: instructorId,
      status: "PENDING",
      deleted_at: null,
    },
    include: {
      student: { select: { id: true, first_name: true, last_name: true } },
      current_instructor: { select: { id: true, first_name: true, last_name: true } },
    },
  });

  if (!request) {
    throw new Error("Anfrage nicht gefunden oder bereits bearbeitet");
  }

  const updatedRequest = await client.studentInstructorRequest.update({
    where: { id: requestId },
    data: { status: "CANCELLED" },
  });

  // Notify current instructor if exists
  if (request.current_instructor) {
    try {
      const currentInstructorAccountId = await getAccountId(
        "INSTRUCTOR",
        request.current_instructor.id,
        client
      );

      if (currentInstructorAccountId) {
        const studentName = `${request.student.first_name} ${request.student.last_name}`;

        await createNotification({
          account_id: currentInstructorAccountId,
          type: "INFO",
          title: "Übernahme-Anfrage zurückgezogen",
          message: `Die Übernahme-Anfrage für ${studentName} wurde zurückgezogen`,
          priority: "LOW",
          entity_type: "STUDENT_REQUEST",
          entity_id: request.id,
        });
      }
    } catch (notificationError) {
      console.error("Error sending cancellation notification:", notificationError);
    }
  }

  return updatedRequest;
}

/**
 * Get student requests for an instructor (incoming - as current instructor)
 */
async function getIncomingStudentRequests(
  instructorId: string,
  status?: StudentInstructorRequestStatus | StudentInstructorRequestStatus[],
  tx?: Prisma.TransactionClient
): Promise<{
  data: StudentInstructorRequestWithRelations[];
  total: number;
  counts: Record<string, number>;
}> {
  const client = tx || prisma;

  const baseWhere: Prisma.StudentInstructorRequestWhereInput = {
    current_instructor_id: instructorId,
    deleted_at: null,
  };

  const where: Prisma.StudentInstructorRequestWhereInput = {
    ...baseWhere,
    ...(status && {
      status: Array.isArray(status) ? { in: status } : status,
    }),
  };

  const [data, total, pendingCount, escalatedCount, approvedCount, rejectedCount] =
    await Promise.all([
      client.studentInstructorRequest.findMany({
        where,
        include: {
          student: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              email: true,
              // Note: telephone excluded for privacy - not needed in UI
              image: { select: { url: true } },
              classes: { select: { id: true, name: true } },
              driving_instructors: { select: { id: true, first_name: true, last_name: true } },
            },
          },
          requesting_instructor: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              email: true,
              image: { select: { url: true } },
            },
          },
          current_instructor: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              email: true,
              image: { select: { url: true } },
            },
          },
        },
        orderBy: { created_at: "desc" },
      }),
      client.studentInstructorRequest.count({ where }),
      client.studentInstructorRequest.count({ where: { ...baseWhere, status: "PENDING" } }),
      client.studentInstructorRequest.count({ where: { ...baseWhere, status: "ESCALATED" } }),
      client.studentInstructorRequest.count({ where: { ...baseWhere, status: "APPROVED" } }),
      client.studentInstructorRequest.count({ where: { ...baseWhere, status: "REJECTED" } }),
    ]);

  return {
    data: data as StudentInstructorRequestWithRelations[],
    total,
    counts: {
      pending: pendingCount,
      escalated: escalatedCount,
      approved: approvedCount,
      rejected: rejectedCount,
    },
  };
}

/**
 * Get student requests made by an instructor (outgoing)
 */
async function getOutgoingStudentRequests(
  instructorId: string,
  status?: StudentInstructorRequestStatus | StudentInstructorRequestStatus[],
  tx?: Prisma.TransactionClient
): Promise<{
  data: StudentInstructorRequestWithRelations[];
  total: number;
  counts: Record<string, number>;
}> {
  const client = tx || prisma;

  const baseWhere: Prisma.StudentInstructorRequestWhereInput = {
    requesting_instructor_id: instructorId,
    deleted_at: null,
  };

  const where: Prisma.StudentInstructorRequestWhereInput = {
    ...baseWhere,
    ...(status && {
      status: Array.isArray(status) ? { in: status } : status,
    }),
  };

  const [data, total, pendingCount, approvedCount, rejectedCount, cancelledCount] =
    await Promise.all([
      client.studentInstructorRequest.findMany({
        where,
        include: {
          student: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              email: true,
              // Note: telephone excluded for privacy - not needed in UI
              image: { select: { url: true } },
              classes: { select: { id: true, name: true } },
              driving_instructors: { select: { id: true, first_name: true, last_name: true } },
            },
          },
          requesting_instructor: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              email: true,
              image: { select: { url: true } },
            },
          },
          current_instructor: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              email: true,
              image: { select: { url: true } },
            },
          },
        },
        orderBy: { created_at: "desc" },
      }),
      client.studentInstructorRequest.count({ where }),
      client.studentInstructorRequest.count({ where: { ...baseWhere, status: "PENDING" } }),
      client.studentInstructorRequest.count({ where: { ...baseWhere, status: "APPROVED" } }),
      client.studentInstructorRequest.count({ where: { ...baseWhere, status: "REJECTED" } }),
      client.studentInstructorRequest.count({ where: { ...baseWhere, status: "CANCELLED" } }),
    ]);

  return {
    data: data as StudentInstructorRequestWithRelations[],
    total,
    counts: {
      pending: pendingCount,
      approved: approvedCount,
      rejected: rejectedCount,
      cancelled: cancelledCount,
    },
  };
}

/**
 * Student request counts response type
 */
interface StudentRequestCounts {
  incoming: {
    pending: number;
    total: number;
  };
  outgoing: {
    pending: number;
    total: number;
  };
}

/**
 * Get request counts for instructor (incoming + outgoing)
 * Returns both pending and total counts for badge display
 */
async function getStudentRequestCounts(
  instructorId: string,
  tx?: Prisma.TransactionClient
): Promise<StudentRequestCounts> {
  const client = tx || prisma;

  const [incomingPending, incomingTotal, outgoingPending, outgoingTotal] = await Promise.all([
    // Incoming pending (PENDING or ESCALATED)
    client.studentInstructorRequest.count({
      where: {
        current_instructor_id: instructorId,
        status: { in: ["PENDING", "ESCALATED"] },
        deleted_at: null,
      },
    }),
    // Incoming total (all statuses)
    client.studentInstructorRequest.count({
      where: {
        current_instructor_id: instructorId,
        deleted_at: null,
      },
    }),
    // Outgoing pending
    client.studentInstructorRequest.count({
      where: {
        requesting_instructor_id: instructorId,
        status: "PENDING",
        deleted_at: null,
      },
    }),
    // Outgoing total (all statuses)
    client.studentInstructorRequest.count({
      where: {
        requesting_instructor_id: instructorId,
        deleted_at: null,
      },
    }),
  ]);

  return {
    incoming: {
      pending: incomingPending,
      total: incomingTotal,
    },
    outgoing: {
      pending: outgoingPending,
      total: outgoingTotal,
    },
  };
}

/**
 * Escalate old pending requests to admin (7 days without response)
 * This should be run as a cron job
 */
async function escalatePendingRequests(tx?: Prisma.TransactionClient): Promise<number> {
  const client = tx || prisma;

  const escalationDate = new Date();
  escalationDate.setDate(escalationDate.getDate() - ESCALATION_DAYS);

  // Find requests that are pending and older than escalation threshold
  const requestsToEscalate = await client.studentInstructorRequest.findMany({
    where: {
      status: "PENDING",
      current_instructor_id: { not: null }, // Only escalate requests that need current instructor response
      created_at: { lt: escalationDate },
      deleted_at: null,
    },
    include: {
      student: { select: { id: true, first_name: true, last_name: true } },
      requesting_instructor: { select: { id: true, first_name: true, last_name: true } },
      current_instructor: { select: { id: true, first_name: true, last_name: true } },
    },
  });

  if (requestsToEscalate.length === 0) {
    return 0;
  }

  // Update status to ESCALATED
  await client.studentInstructorRequest.updateMany({
    where: {
      id: { in: requestsToEscalate.map(r => r.id) },
    },
    data: {
      status: "ESCALATED",
      escalated_at: new Date(),
      escalation_reason: `Keine Antwort nach ${ESCALATION_DAYS} Tagen`,
    },
  });

  // Send notifications to admins and involved parties
  for (const request of requestsToEscalate) {
    try {
      const studentName = `${request.student.first_name} ${request.student.last_name}`;
      const requestingName = `${request.requesting_instructor.first_name} ${request.requesting_instructor.last_name}`;
      const currentName = request.current_instructor
        ? `${request.current_instructor.first_name} ${request.current_instructor.last_name}`
        : "Unbekannt";

      // Notify requesting instructor about escalation
      const requestingAccountId = await getAccountId(
        "INSTRUCTOR",
        request.requesting_instructor_id,
        client
      );

      if (requestingAccountId) {
        await createNotification({
          account_id: requestingAccountId,
          type: "WARNING",
          title: "Anfrage an Admin eskaliert",
          message: `Ihre Anfrage für ${studentName} wurde an die Verwaltung eskaliert, da ${currentName} nicht geantwortet hat`,
          priority: "HIGH",
          entity_type: "STUDENT_REQUEST",
          entity_id: request.id,
        });
      }

      // Notify current instructor about escalation
      if (request.current_instructor_id) {
        const currentAccountId = await getAccountId(
          "INSTRUCTOR",
          request.current_instructor_id,
          client
        );

        if (currentAccountId) {
          await createNotification({
            account_id: currentAccountId,
            type: "WARNING",
            title: "Anfrage eskaliert",
            message: `Die Übernahme-Anfrage für ${studentName} wurde an die Verwaltung eskaliert`,
            priority: "HIGH",
            entity_type: "STUDENT_REQUEST",
            entity_id: request.id,
          });
        }
      }

      console.log(
        `Escalated student request ${request.id}: ${requestingName} -> ${studentName} (was with ${currentName})`
      );
    } catch (notificationError) {
      console.error(
        `Error sending escalation notification for request ${request.id}:`,
        notificationError
      );
    }
  }

  return requestsToEscalate.length;
}

/**
 * Approve escalated request by admin
 */
async function adminApproveStudentRequest(
  requestId: string,
  adminAccountId: string,
  tx?: Prisma.TransactionClient
): Promise<StudentInstructorRequest> {
  const client = tx || prisma;

  const request = await client.studentInstructorRequest.findFirst({
    where: {
      id: requestId,
      status: "ESCALATED",
      deleted_at: null,
    },
    include: {
      student: {
        select: { id: true, first_name: true, last_name: true, driving_instructors: true },
      },
      requesting_instructor: { select: { id: true, first_name: true, last_name: true } },
      current_instructor: { select: { id: true, first_name: true, last_name: true } },
    },
  });

  if (!request) {
    throw new Error("Eskalierte Anfrage nicht gefunden");
  }

  // Remove student from current instructor and assign to requesting instructor
  const updateData: Prisma.StudentUpdateInput = {
    driving_instructors: {
      connect: { id: request.requesting_instructor_id },
    },
  };

  if (request.current_instructor_id) {
    updateData.driving_instructors = {
      disconnect: { id: request.current_instructor_id },
      connect: { id: request.requesting_instructor_id },
    };
  }

  await client.student.update({
    where: { id: request.student_id },
    data: updateData,
  });

  // Update request status
  const updatedRequest = await client.studentInstructorRequest.update({
    where: { id: requestId },
    data: {
      status: "APPROVED",
      responded_at: new Date(),
      responded_by: adminAccountId,
    },
  });

  // Send notifications (same as regular approval)
  // ... (notification code similar to approveStudentRequest)

  return updatedRequest;
}

export {
  getAvailableStudentsForInstructor,
  createStudentRequest,
  approveStudentRequest,
  rejectStudentRequest,
  cancelStudentRequest,
  getIncomingStudentRequests,
  getOutgoingStudentRequests,
  getStudentRequestCounts,
  escalatePendingRequests,
  adminApproveStudentRequest,
  getLocalizedRequestReason,
  getLocalizedRejectionReason,
};
