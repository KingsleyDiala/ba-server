import { PrismaClient } from "@prisma/client";
import { Student } from "@prisma/client";

const prisma = new PrismaClient();

// Return all students
async function getAllStudents() {
  try {
    const record = await prisma.student.findMany({
      where: { deleted_at: null },
      include: {
        tuvs: true,
        payment_methods: true,
        benefactors: true,
        driving_instructors: true,
        classes: true,
        courses: true,
        tickets: true,
        orders: true,
        invoices: true,
        trainings: true,
        appointments: true,
        payments: true,
        branch: true,
      },
      orderBy: { first_name: "asc" },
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

// Return single student
async function getStudent({ id, email }: {id?: string, email?: string}) {
  try {
    const record = await prisma.student.findMany({
      where: { OR: [{ id: id }, { email: email }], deleted_at: null },
      include: {
        tuvs: true,
        payment_methods: true,
        benefactors: true,
        driving_instructors: true,
        classes: true,
        courses: true,
        tickets: true,
        orders: true,
        invoices: true,
        trainings: true,
        appointments: true,
        payments: true,
        branch: true,
      },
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

// Update student
async function updateStudent({ id, data }: { id: string; data: Student }) {
  try {
    const record = await prisma.student.update({
      where: { id: id },
      data: {
        ...data,
        tuvs: {
          // @ts-ignore
          connect: data?.tuvs?.map((tuvId: string) => ({ id: tuvId })),
          // @ts-ignore
          disconnect: data?.delete_tuvs?.map((tuvId: string) => ({ id: tuvId })),
        },
        payment_methods: {
          // @ts-ignore
          connect: data?.payment_methods?.map((paymentMethodId: string) => ({ id: paymentMethodId })),
          // @ts-ignore
          disconnect: data?.delete_payment_methods?.map((paymentMethodId: string) => ({ id: paymentMethodId })),
        },
        benefactors: {
          // @ts-ignore
          connect: data?.benefactors?.map((benefactorId: string) => ({ id: benefactorId })),
          // @ts-ignore
          disconnect: data?.delete_benefactors?.map((benefactorId: string) => ({ id: benefactorId })),
        },
        driving_instructors: {
          // @ts-ignore
          connect: data?.driving_instructors?.map((instructorId: string) => ({ id: instructorId })),
          // @ts-ignore
          disconnect: data?.delete_instructors?.map((instructorId: string) => ({ id: instructorId })),
        },
        classes: {
          // @ts-ignore
          connect: data?.classes?.map((classId: string) => ({ id: classId })),
          // @ts-ignore
          disconnect: data?.delete_classes?.map((classId: string) => ({ id: classId })),
        },
        courses: {
          // @ts-ignore
          connect: data?.courses?.map((courseId: string) => ({ id: courseId })),
          // @ts-ignore
          disconnect: data?.delete_courses?.map((courseId: string) => ({ id: courseId })),
        },
        tickets: {
          // @ts-ignore
          connect: data?.tickets?.map((ticketId: string) => ({ id: ticketId })),
          // @ts-ignore
          disconnect: data?.delete_tickets?.map((ticketId: string) => ({ id: ticketId })),
        },
        orders: {
          // @ts-ignore
          connect: data?.orders?.map((orderId: string) => ({ id: orderId })),
          // @ts-ignore
          disconnect: data?.delete_orders?.map((orderId: string) => ({ id: orderId })),
        }, 
        invoices: {
          // @ts-ignore
          connect: data?.invoices?.map((invoiceId: string) => ({ id: invoiceId })),
          // @ts-ignore
          disconnect: data?.delete_invoices?.map((invoiceId: string) => ({ id: invoiceId })),
        },
        trainings: {
          // @ts-ignore
          connect: data?.trainings?.map((trainingId: string) => ({ id: trainingId })),
          // @ts-ignore
          disconnect: data?.delete_trainings?.map((trainingId: string) => ({ id: trainingId })),
        },
        appointments: {
          // @ts-ignore
          connect: data?.appointments?.map((appointmentId: string) => ({ id: appointmentId })),
          // @ts-ignore
          disconnect: data?.delete_appointments?.map((appointmentId: string) => ({ id: appointmentId })),
        },
        payments: {
          // @ts-ignore
          connect: data?.payments?.map((paymentId: string) => ({ id: paymentId })),
          // @ts-ignore
          disconnect: data?.delete_payments?.map((paymentId: string) => ({ id: paymentId })),
        }
      },
      include: { branch: true, tuvs: true, payment_methods: true, benefactors: true, driving_instructors: true, classes: true, courses: true, tickets: true, orders: true, invoices: true, trainings: true, appointments: true, payments: true },
    });

    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while updating record in database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Create new student
async function createStudent(data: Student) {
  try {
    const record = prisma.student.create({
      data: {
        ...data,
        tuvs: {
          // @ts-ignore
          connect: data?.tuvs?.map((tuvId: string) => ({ id: tuvId })),
        },
        payment_methods: {
          // @ts-ignore
          connect: data?.payment_methods?.map((paymentMethodId: string) => ({
            id: paymentMethodId,
          })),
        },
        benefactors: {
          // @ts-ignore
          connect: data?.benefactors?.map((benefactorId: string) => ({
            id: benefactorId,
          })),
        },
        driving_instructors: {
          // @ts-ignore
          connect: data?.driving_instructors?.map((instructorId: string) => ({
            id: instructorId,
          })),
        },
        classes: {
          // @ts-ignore
          connect: data?.classes?.map((classId: string) => ({ id: classId })),
        },
        courses: {
          // @ts-ignore
          connect: data?.courses?.map((courseId: string) => ({ id: courseId })),
        },
      },
      include: {
        tuvs: true,
        payment_methods: true,
        benefactors: true,
        driving_instructors: true,
        classes: true,
        courses: true,
        tickets: true,
        orders: true,
        invoices: true,
        trainings: true,
        appointments: true,
        payments: true,
        branch: true,
      },
    });

    return record;
  } catch (error) {
    throw new Error(error);
  } finally {
    await prisma.$disconnect();
  }
}

// Delete student
async function deleteStudents(ids: string[]): Promise<boolean> {
  try {
    for (const id of ids) {
      await prisma.student.delete({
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
  };
};

// Check student exist
async function checkStudentExist({ id, email }: {id?: string, email?: string}): Promise<boolean> {
  try {
    const record = await prisma.student.findMany({
      where: {
        OR: [{ id: id }, { email: email }]
      }
    });
    
    return record.length > 0 ? true : false;
  } catch (error) {
    throw new Error('Prisma encountered a problem checking if user exists!');
  } finally {
    await prisma.$disconnect();
  };
};


export {
  getAllStudents,
  getStudent,
  createStudent,
  updateStudent,
  deleteStudents,
  checkStudentExist,
};