import prisma from "../../../prismaClient.js";
import { hasAccountPermissions } from "@/services/db/auth/role-service.js";

/**
 * Instructor data for calendar dropdowns
 */
interface CalendarInstructor {
  id: string;
  name: string;
  email: string;
  image: { url: string } | null;
  availability: any[];
}

/**
 * Vehicle data for calendar dropdowns
 */
interface CalendarVehicle {
  id: string;
  name: string;
  licensePlate: string;
}

/**
 * Calendar form dependencies response
 */
export interface CalendarFormDependencies {
  instructors: CalendarInstructor[];
  vehicles: CalendarVehicle[];
  permissions: {
    canViewInstructors: boolean;
    canViewVehicles: boolean;
    canManageBookings: boolean;
  };
}

/**
 * Get calendar form dependencies with permission-filtered data.
 *
 * This endpoint returns:
 * - Instructors (if user has READ_INSTRUCTORS permission)
 * - Vehicles (if user has READ_VEHICLES permission)
 * - Permission flags so frontend knows what to display
 *
 * SUPER_ADMIN and ADMIN roles always have full access.
 */
export async function getCalendarFormDependencies(
  accountId: string
): Promise<CalendarFormDependencies> {
  // Check permissions in parallel
  const [canViewInstructors, canViewVehicles, canManageBookings] = await Promise.all([
    hasAccountPermissions(accountId, ["READ_INSTRUCTORS"]),
    hasAccountPermissions(accountId, ["READ_VEHICLES"]),
    hasAccountPermissions(accountId, ["MANAGE_BOOKINGS"]),
  ]);

  // Fetch data based on permissions
  const [instructors, vehicles] = await Promise.all([
    canViewInstructors
      ? prisma.drivingInstructor.findMany({
          where: { deleted_at: null },
          select: {
            id: true,
            first_name: true,
            last_name: true,
            email: true,
            image: {
              select: {
                url: true,
              },
            },
            availability: true,
          },
          orderBy: [{ last_name: "asc" }, { first_name: "asc" }],
        })
      : [],
    canViewVehicles
      ? prisma.vehicle.findMany({
          where: { deleted_at: null },
          select: {
            id: true,
            name: true,
            license_plate: true,
          },
          orderBy: { name: "asc" },
        })
      : [],
  ]);

  return {
    instructors: instructors.map(i => ({
      id: i.id,
      name: `${i.first_name} ${i.last_name}`,
      email: i.email,
      image: i.image,
      availability: i.availability || [],
    })),
    vehicles: vehicles.map(v => ({
      id: v.id,
      name: v.name,
      licensePlate: v.license_plate,
    })),
    permissions: {
      canViewInstructors,
      canViewVehicles,
      canManageBookings,
    },
  };
}
