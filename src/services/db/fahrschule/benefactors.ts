import { Benefactor, Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { generateUniqueNumericalID } from "../auxFunctions.js";
import { checkBranchExist } from "./branches.js";
import { benefactorInclude } from "./include-objects.js";
import { serviceMessages, createServiceMessages } from "@/utils/service-translation-helper.js";

function getMessages(language?: string) {
  return language ? createServiceMessages(language) : serviceMessages;
}
import { getCompanySettings } from "./companySettings.js";

// Return all benefactors
async function getAllBenefactors() {
  const record = await prisma.benefactor.findMany({
    where: { deleted_at: null },
    include: benefactorInclude,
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
  const record = await prisma.benefactor.findUnique({
    where: { id: id },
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
  branch_id: string;
  payment_method_id: string;
};

// Create new benefactor
async function createBenefactor(data: CreateUpdateRequestBody & { students?: string[] }) {
  // Check if benefactor already exists
  const recordExist = await checkBenefactorExist({ email: data.email });

  if (recordExist) {
    throw new ConflictError(serviceMessages.validation.alreadyExists("Benefactor with this email"));
  }

  if (data.branch_id) {
    const branchExists = await checkBranchExist(data.branch_id);
    if (!branchExists) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));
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

  // Create new benefactor object to be saved in database
  const benefactor = {
    ...data,
    id: benefactorID,
    credit_limit: defaultCreditLimit,
  };
  // Save to database
  const record = await prisma.benefactor.create({
    data: {
      ...benefactor,
      students: {
        connect: data?.students?.map((studentId: string) => ({
          id: studentId,
        })),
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
        branch_id: record.branch_id,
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
  const recordExist = await checkBenefactorExist({ id: id });

  // Throw error if benefactor doesn't exist
  if (!recordExist) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Benefactor"));
  }

  if (data.students && data.students.length) {
    const students = (
      await prisma.student.findMany({
        where: { id: { in: data.students } },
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

  if (data.branch_id) {
    const branchExists = await checkBranchExist(data.branch_id);
    if (!branchExists) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));
    }
  }

  const record = await prisma.benefactor.update({
    where: { id: id },
    data: {
      ...data,
      students: {
        set: data?.students?.map((classId: string) => ({ id: classId })),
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
  const record = await prisma.benefactor.findFirst({
    where: {
      OR: [{ id: id }, { email: email }],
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
