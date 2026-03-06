import { Benefactor, Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { generateUniqueNumericalID } from "../auxFunctions.js";
import { benefactorInclude, benefactorListInclude } from "./include-objects.js";
import { serviceMessages, createServiceMessages } from "@/utils/service-translation-helper.js";

function getMessages(language?: string) {
  return language ? createServiceMessages(language) : serviceMessages;
}
import { getCompanySettings } from "./companySettings.js";

// Return all benefactors
async function getAllBenefactors() {
  const record = await prisma.benefactor.findMany({
    where: { deleted_at: null },
    include: benefactorListInclude,
    orderBy: { name: "asc" },
  });
  return record;
}

// Return single benefactor
async function getBenefactor({ id }: { id?: string }): Promise<Benefactor> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("benefactor"));
  }
  const benefactorExists = await checkBenefactorExist({ id: id });

  if (!benefactorExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Benefactor"));
  }
  const record = await prisma.benefactor.findFirst({
    where: { id: id, deleted_at: null },
    include: benefactorInclude,
  });
  return record;
}

export type CreateUpdateRequestBody = {
  name: string;
  address: string;
  additional_address: string | null;
  city: string;
  postcode: string;
  telephone: string;
  telephone_office: string;
  email: string;
  info: string;
  branch_ids: string[];
  payment_method_ids: string[];
  company_registration?: string | null;
  contact_person?: string | null;
  vat_number?: string | null;
  send_monthly_statements?: boolean;
  statement_email?: string | null;
};

// Create new benefactor
async function createBenefactor(data: CreateUpdateRequestBody & { students?: string[] }) {
  // Check if benefactor already exists
  const recordExist = await checkBenefactorExist({ email: data.email });

  if (recordExist) {
    throw new ConflictError(serviceMessages.validation.alreadyExists("Benefactor with this email"));
  }

  // Validate all branch IDs exist (batched query)
  if (data.branch_ids?.length) {
    const existingBranches = await prisma.branch.findMany({
      where: { id: { in: data.branch_ids }, deleted_at: null },
      select: { id: true },
    });
    if (existingBranches.length !== data.branch_ids.length) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));
    }
  }

  // Validate all payment method IDs exist
  if (data.payment_method_ids?.length) {
    const existingMethods = await prisma.studentPaymentMethod.findMany({
      where: { id: { in: data.payment_method_ids } },
      select: { id: true },
    });
    if (existingMethods.length !== data.payment_method_ids.length) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Payment Method"));
    }
  }

  // generate new id
  let benefactorID: string;
  let benefactorIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (benefactorIdExists) {
    benefactorID = generateUniqueNumericalID(10);
    benefactorIdExists = await checkBenefactorExist({ id: benefactorID });
  }

  // Get company settings for default credit limit
  const companySettings = await getCompanySettings();
  const defaultCreditLimit = companySettings.default_benefactor_credit_limit;

  // Extract relation arrays before spreading scalar data
  const { branch_ids, payment_method_ids, students, ...scalarData } = data;

  // Save to database
  const record = await prisma.benefactor.create({
    data: {
      ...scalarData,
      id: benefactorID,
      credit_limit: defaultCreditLimit,
      branches: {
        connect: branch_ids.map((id: string) => ({ id })),
      },
      payment_methods: {
        connect: payment_method_ids.map((id: string) => ({ id })),
      },
      students: {
        connect: students?.map((studentId: string) => ({ id: studentId })),
      },
    },
    include: benefactorInclude,
  });

  // =================================================================
  // AUTO-CREATE CONTACT
  // Creates a contact record linked to this benefactor
  // This runs asynchronously and won't block benefactor creation
  // =================================================================
  import("./contact-service.js")
    .then(async ({ autoCreateContactForEntity }) => {
      const { ContactEntityType } = await import("@prisma/client");
      // Benefactors have a single 'name' field, so we split it for contact
      const nameParts = record.name.split(" ");
      const firstName = nameParts[0] || "";
      const lastName = nameParts.slice(1).join(" ") || nameParts[0] || "";
      await autoCreateContactForEntity({
        entity_type: ContactEntityType.BENEFACTOR,
        entity_id: record.id,
        first_name: firstName,
        last_name: lastName,
        email: record.email,
        phone: record.telephone,
        street: record.address,
        city: record.city,
        postal_code: record.postcode,
        country: null,
        birthday: null,
        branch_id: record.branches?.[0]?.id || null,
        company: record.name, // Use the full name as company for benefactors
      });
    })
    .catch(contactError => {
      console.error(
        `⚠️  Failed to auto-create contact for benefactor ${record.id}:`,
        contactError instanceof Error ? contactError.message : contactError
      );
    });

  return record;
}

// Update benefactor
async function updateBenefactor(
  id: string,
  data: CreateUpdateRequestBody & { students?: string[] }
) {
  const existingRecord = await prisma.benefactor.findFirst({
    where: { id, deleted_at: null },
  });

  // Throw error if benefactor doesn't exist
  if (!existingRecord) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Benefactor"));
  }

  // Check email uniqueness if email is being changed
  if (data.email && data.email !== existingRecord.email) {
    const emailTaken = await prisma.benefactor.findFirst({
      where: { email: data.email, deleted_at: null, id: { not: id } },
    });
    if (emailTaken) {
      throw new ConflictError(
        serviceMessages.validation.alreadyExists("Benefactor with this email")
      );
    }
  }

  if (data.students && data.students.length) {
    const students = (
      await prisma.student.findMany({
        where: { id: { in: data.students }, deleted_at: null },
        select: { id: true },
      })
    ).map(x => x.id);

    if (students.length < data.students.length) {
      // Extract invalid ids
      const invalidIds = data.students.filter(x => !students.includes(x));
      if (invalidIds.length) {
        throw new NotFoundError(
          serviceMessages.validation.invalidIds("student", invalidIds.join(", "))
        );
      }
    }
  }

  // Validate all branch IDs exist (batched query)
  if (data.branch_ids?.length) {
    const existingBranches = await prisma.branch.findMany({
      where: { id: { in: data.branch_ids }, deleted_at: null },
      select: { id: true },
    });
    if (existingBranches.length !== data.branch_ids.length) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));
    }
  }

  // Validate all payment method IDs exist
  if (data.payment_method_ids?.length) {
    const existingMethods = await prisma.studentPaymentMethod.findMany({
      where: { id: { in: data.payment_method_ids } },
      select: { id: true },
    });
    if (existingMethods.length !== data.payment_method_ids.length) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Payment Method"));
    }
  }

  // Extract relation arrays before spreading scalar data
  const { branch_ids, payment_method_ids, students: _students, ...safeData } = data;

  const record = await prisma.benefactor.update({
    where: { id: id },
    data: {
      ...safeData,
      ...(branch_ids !== undefined && {
        branches: { set: branch_ids.map((id: string) => ({ id })) },
      }),
      ...(payment_method_ids !== undefined && {
        payment_methods: { set: payment_method_ids.map((id: string) => ({ id })) },
      }),
      students: {
        set: data?.students?.map((studentId: string) => ({ id: studentId })),
      },
    },
    include: benefactorInclude,
  });

  return record;
}

// Delete benefactor
async function deleteBenefactors(ids: string[], language?: string): Promise<Prisma.BatchPayload> {
  const messages = getMessages(language);

  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(messages.validation.idsRequired("benefactor"));
  }

  if (ids.length) {
    const benefactor = (
      await prisma.benefactor.findMany({
        where: { id: { in: ids } },
        select: { id: true },
      })
    ).map(x => x.id);

    if (benefactor.length < ids.length) {
      // Extract invalid ids
      const invalidIds = ids.filter(x => !benefactor.includes(x));
      if (invalidIds.length) {
        throw new NotFoundError(
          messages.validation.invalidIds("benefactor", invalidIds.join(", "))
        );
      }
    }
  }

  // Protection Rule 1: Check for unpaid invoices
  const unpaidInvoicesCount = await prisma.trainingInvoice.count({
    where: {
      benefactor_id: { in: ids },
      deleted_at: null,
      status: { in: ["SENT", "OVERDUE"] },
    },
  });

  if (unpaidInvoicesCount > 0) {
    throw new BadRequestError(
      messages.validation.cannotDeleteBenefactorWithUnpaidInvoices(unpaidInvoicesCount)
    );
  }

  // Protection Rule 2: Check for active linked students
  const activeStudentsCount = await prisma.student.count({
    where: {
      benefactors: { some: { id: { in: ids } } },
      deleted_at: null,
      archived_at: null,
    },
  });

  if (activeStudentsCount > 0) {
    throw new BadRequestError(
      messages.validation.cannotDeleteBenefactorWithActiveStudents(activeStudentsCount)
    );
  }

  // Protection Rule 3: Check for outstanding balance
  const benefactorsWithBalance = await prisma.benefactor.findMany({
    where: {
      id: { in: ids },
      OR: [{ to_pay: { not: 0 } }, { balance: { not: 0 } }],
    },
    select: { to_pay: true, balance: true },
  });

  if (benefactorsWithBalance.length > 0) {
    const totalBalance = benefactorsWithBalance.reduce(
      (sum, b) => sum + (Number(b.to_pay) || 0) + (Number(b.balance) || 0),
      0
    );
    if (totalBalance !== 0) {
      throw new BadRequestError(
        messages.validation.cannotDeleteBenefactorWithOutstandingBalance(
          `€${Math.abs(totalBalance).toFixed(2)}`
        )
      );
    }
  }

  const benefactor = await prisma.benefactor.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });
  return benefactor;
}

// Check benefactor exist
async function checkBenefactorExist({
  id,
  email,
}: {
  id?: string;
  email?: string;
}): Promise<boolean> {
  const conditions: Prisma.BenefactorWhereInput[] = [];
  if (id !== undefined) {
    conditions.push({ id });
  }
  if (email !== undefined) {
    conditions.push({ email });
  }
  if (conditions.length === 0) {
    return false;
  }

  const record = await prisma.benefactor.findFirst({
    where: {
      deleted_at: null,
      OR: conditions,
    },
  });

  return record ? true : false;
}

export {
  getAllBenefactors,
  getBenefactor,
  createBenefactor,
  updateBenefactor,
  deleteBenefactors,
  checkBenefactorExist,
};
