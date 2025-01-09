import { PrismaClient } from "@prisma/client";
import { Vehicle } from "@prisma/client";

const prisma = new PrismaClient();

// Return all vehicles
async function getAllVehicles() {
  try {
    const record = await prisma.vehicle.findMany({
      where: { deleted_at: null },
      include: { classes: true, appointments: true, driving_instructors: true },
      orderBy: { name: "asc" },
    });
    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while getting records from database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Return single vehicle
async function getVehicle({ id }: { id?: string }): Promise<Vehicle> {
  if (!id) {
    throw new Error("ID is required to get record!");
  }
  try {
    const record = await prisma.vehicle.findUnique({
      where: { id: id },
      include: { classes: true, appointments: true, driving_instructors: true },
    });
    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while getting record from database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Update vehicle
async function updateVehicle({ id, data }: { id: string; data: Vehicle }) {
  delete data.id;
  try {
    const record = await prisma.vehicle.update({
      where: { id: id },
      data: {
        ...data,
        classes: {
          // @ts-ignore
          connect: data?.classes?.map((classId: string) => ({ id: classId })),
        },
        driving_instructors: {
          // @ts-ignore
          connect: data?.driving_instructors?.map((instructorID: string) => ({
            id: instructorID,
          })),
        },
        appointments: {
          // @ts-ignore
          connect: data?.appointments?.map((appointmentID: string) => ({
            id: appointmentID,
          })),
        },
      },
      include: { classes: true, appointments: true, driving_instructors: true },
    });

    return record;
  } catch (error) {
    console.log(error);
    throw new Error(
      "Prisma encountered a problem while updating record in database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Create new vehicle
async function createVehicle(data: any) {
  try {
    const record = prisma.vehicle.create({
      data: {
        ...data,
        classes: {
          // @ts-ignore
          connect: data?.classes?.map((classId: string) => ({ id: classId })),
        },
        driving_instructors: {
          // @ts-ignore
          connect: data?.driving_instructors?.map((instructorID: string) => ({
            id: instructorID,
          })),
        },
        appointments: {
          // @ts-ignore
          connect: data?.appointments?.map((appointmentID: string) => ({
            id: appointmentID,
          })),
        },
      },
      include: { classes: true, appointments: true, driving_instructors: true },
    });

    return record;
  } catch (error) {
    throw new Error(error);
  } finally {
    await prisma.$disconnect();
  }
}

// Delete vehicle
async function deleteVehicles(ids: string[]): Promise<boolean> {
  try {
    for (const id of ids) {
      await prisma.vehicle.delete({
        where: { id: id },
      });
    }
    return true;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem deleting record/s from database"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Check vehicle exist
async function checkVehicleExist({
  name,
  id,
}: {
  name?: string;
  id?: string;
}): Promise<boolean> {
  try {
    const record = await prisma.vehicle.findFirst({
      where: {
        OR: [
          {
            name: name,
            id: id,
          },
        ],
      },
    });

    return record ? true : false;
  } catch (error) {
    throw new Error("Prisma encountered a problem checking if user exists!");
  } finally {
    await prisma.$disconnect();
  }
}

export {
  getAllVehicles,
  getVehicle,
  createVehicle,
  updateVehicle,
  deleteVehicles,
  checkVehicleExist,
};
