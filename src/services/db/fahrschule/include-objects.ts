import { Prisma } from "@prisma/client";

export const studentInclude: Prisma.StudentInclude = {
  tuvs: true,
  payment_methods: true,
  benefactors: {
    where: { deleted_at: null },
    include: {
      branches: true,
      payment_methods: true,
      credit_transactions: true,
    },
  },
  driving_instructors: {
    include: { image: true },
    orderBy: { first_name: "asc" },
  },
  classes: true,
  courses: { where: { deleted_at: null }, orderBy: { start_date: "desc" } },
  invoices: {
    where: { deleted_at: null },
    orderBy: { created_at: "desc" },
  },
  tests: { where: { deleted_at: null }, orderBy: { date: "desc" } },
  credit_transactions: {
    where: { deleted_at: null },
    include: {
      student: true,
      invoice: true,
      // Include refund transactions for this transaction (other_CreditTransaction)
      other_CreditTransaction: true,
      // Include original transaction if this is a refund (CreditTransaction)
      CreditTransaction: true,
    },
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
      product: true,
      test_info: true,
      instructor: true,
      class: true,
      vehicle: true,
    },
    orderBy: { start: "desc" },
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
  price_list: true,
  image: true,
  upgrade_from_class: true,
};

export const benefactorInclude: Prisma.BenefactorInclude = {
  branches: true,
  students: {
    where: { deleted_at: null },
    include: studentInclude,
  },
  payment_methods: true,
  credit_transactions: {
    where: { deleted_at: null },
    include: {
      invoice: true,
      student: true,
    },
    orderBy: { created_at: "desc" },
  },
};

// Lightweight include for list views (no nested studentInclude or credit_transactions)
export const benefactorListInclude: Prisma.BenefactorInclude = {
  branches: {
    select: { id: true, name: true },
  },
  students: {
    where: { deleted_at: null },
    select: { id: true, first_name: true, last_name: true },
  },
  payment_methods: {
    select: { id: true, name: true },
  },
};

export const trainingAppointmentInclude: Prisma.TrainingAppointmentInclude = {
  test_info: true,
  instructor: true,
  student: true,
  class: true,
  product: true,
  vehicle: true,
};

// Contact include objects
export const contactInclude: Prisma.ContactInclude = {
  branch: true,
  emails: {
    where: { deleted_at: null },
    orderBy: [{ is_primary: "desc" }, { created_at: "asc" }],
  },
  phones: {
    where: { deleted_at: null },
    orderBy: [{ is_primary: "desc" }, { created_at: "asc" }],
  },
  tags: {
    include: {
      tag: true,
    },
  },
  entity_links: {
    where: { deleted_at: null },
  },
  guardian_of: true,
};

export const contactListInclude: Prisma.ContactInclude = {
  emails: {
    where: { deleted_at: null, is_primary: true },
    take: 1,
  },
  phones: {
    where: { deleted_at: null, is_primary: true },
    take: 1,
  },
  tags: {
    include: {
      tag: true,
    },
  },
};

export const contactTagInclude: Prisma.ContactTagInclude = {
  branch: true,
  contacts: {
    include: {
      contact: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          avatar_url: true,
        },
      },
    },
  },
};
