import { Prisma } from "@prisma/client";

export const studentInclude: Prisma.StudentInclude = {
  tuvs: true,
  payment_methods: true,
  benefactors: {
    where: { deleted_at: null },
    include: {
      branch: true,
      payment_method: true,
      credit_transactions: true,
    },
  },
  driving_instructors: {
    include: { image: true },
    orderBy: { first_name: "asc" },
  },
  classes: true,
  courses: { where: { deleted_at: null }, orderBy: { start_date: "desc" } },
  tickets: { where: { deleted_at: null }, orderBy: { created_at: "desc" } },
  orders: { where: { deleted_at: null }, orderBy: { created_at: "desc" } },
  invoices: {
    where: { deleted_at: null },
    orderBy: { created_at: "desc" },
  },
  tests: { where: { deleted_at: null }, orderBy: { date: "desc" } },
  credit_transactions: {
    where: { deleted_at: null },
    include: { student: true, invoice: true },
    orderBy: { created_at: "desc" },
  },
  trainings_progress: {
    where: { deleted_at: null },
    orderBy: { created_at: "desc" },
  },
  appointments: {
    where: { deleted_at: null },
    include: {
      student: true,
      payments: true,
      product: true,
      test_info: true,
      instructor: true,
      class: true,
      vehicle: true,
    },
    orderBy: { start: "desc" },
  },
  payments: {
    where: { deleted_at: null },
    orderBy: { created_at: "desc" },
  },
  compliance_documents: {
    where: { deleted_at: null },
    include: {
      file: true,
      verifier: {
        select: {
          id: true,
          email: true,
        },
      },
    },
    orderBy: { created_at: "desc" },
  },
  branch: true,
  image: true,
};

export const benefactorInclude: Prisma.BenefactorInclude = {
  branch: true,
  students: {
    where: { deleted_at: null },
    include: studentInclude,
  },
  payment_method: true,
  credit_transactions: {
    where: { deleted_at: null },
    orderBy: { created_at: "desc" },
  },
};

export const trainingAppointmentInclude: Prisma.TrainingAppointmentInclude = {
  test_info: true,
  payments: true,
  instructor: true,
  student: true,
  class: true,
  product: true,
  vehicle: true,
};
