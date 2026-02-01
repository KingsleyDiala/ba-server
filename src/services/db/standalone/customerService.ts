import {
  Prisma,
  Customer,
  CustomerType,
  CustomerStatus,
  CustomerImportSource,
  ContactEntityType,
  Contact,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { createServiceMessages, serviceMessages } from "@/utils/service-translation-helper.js";
import { checkBusinessExistsService } from "./businessService.js";

// ============================================================
// Types
// ============================================================

export type CreateCustomerInput = {
  business_id: string;
  customer_type?: CustomerType;
  name: string;
  email: string;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  postcode?: string | null;
  country?: string | null;
  contact_person?: string | null;
  vat_number?: string | null;
  notes?: string | null;
  credit_limit?: number | null;
  contact_id?: string | null; // Optional link to Contact
};

export type UpdateCustomerInput = Partial<Omit<CreateCustomerInput, "business_id">> & {
  status?: CustomerStatus;
};

export type CustomerListParams = {
  business_id: string;
  search?: string;
  status?: CustomerStatus | CustomerStatus[];
  customer_type?: CustomerType | CustomerType[];
  limit?: number;
  offset?: number;
};

export type ImportCustomerInput = {
  business_id: string;
  source: CustomerImportSource;
  source_entity_id: string;
};

// ============================================================
// Include Objects
// ============================================================

export const customerInclude: Prisma.CustomerInclude = {
  business: {
    select: {
      id: true,
      name: true,
    },
  },
  contact: {
    select: {
      id: true,
      first_name: true,
      last_name: true,
      company: true,
      emails: {
        where: { deleted_at: null },
        select: { email: true, is_primary: true },
        take: 3,
      },
      phones: {
        where: { deleted_at: null },
        select: { phone: true, is_primary: true },
        take: 3,
      },
    },
  },
  _count: {
    select: {
      invoices: { where: { deleted_at: null } },
    },
  },
};

export const customerListInclude: Prisma.CustomerInclude = {
  _count: {
    select: {
      invoices: { where: { deleted_at: null } },
    },
  },
};

// ============================================================
// Service Functions
// ============================================================

/** Maximum limit for list queries to prevent excessive data retrieval */
const MAX_LIST_LIMIT = 100;

/**
 * Get all customers for a business with optional filtering
 */
export async function getAllCustomersService(
  params: CustomerListParams,
  _language?: string
): Promise<{ data: Customer[]; total: number }> {
  const { business_id, search, status, customer_type, limit, offset } = params;

  // Apply maximum limit to prevent excessive data retrieval
  const effectiveLimit = limit ? Math.min(limit, MAX_LIST_LIMIT) : MAX_LIST_LIMIT;

  const where: Prisma.CustomerWhereInput = {
    business_id,
    deleted_at: null,
  };

  // Filter by status (supports single value or array)
  if (status) {
    if (Array.isArray(status)) {
      where.status = { in: status };
    } else {
      where.status = status;
    }
  }

  // Filter by customer type (supports single value or array)
  if (customer_type) {
    if (Array.isArray(customer_type)) {
      where.customer_type = { in: customer_type };
    } else {
      where.customer_type = customer_type;
    }
  }

  // Search by name, email, or contact person
  if (search && search.trim().length > 0) {
    const searchTerm = search.trim();
    where.OR = [
      { name: { contains: searchTerm, mode: "insensitive" } },
      { email: { contains: searchTerm, mode: "insensitive" } },
      { contact_person: { contains: searchTerm, mode: "insensitive" } },
    ];
  }

  const [data, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      include: customerListInclude,
      orderBy: { name: "asc" },
      take: effectiveLimit,
      ...(offset && { skip: offset }),
    }),
    prisma.customer.count({ where }),
  ]);

  return { data, total };
}

/**
 * Get a single customer by ID
 */
export async function getCustomerService(id: string, language?: string): Promise<Customer> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!id) {
    throw new BadRequestError(messages.validation.idRequired("customer"));
  }

  const customer = await prisma.customer.findFirst({
    where: {
      id,
      deleted_at: null,
    },
    include: customerInclude,
  });

  if (!customer) {
    throw new NotFoundError(messages.validation.recordNotFound("Customer"));
  }

  return customer;
}

/**
 * Check if a customer exists
 */
export async function checkCustomerExistsService(params: {
  id?: string;
  business_id?: string;
  email?: string;
}): Promise<boolean> {
  const { id, business_id, email } = params;

  const conditions: Prisma.CustomerWhereInput[] = [];

  if (id) {
    conditions.push({ id });
  }

  if (business_id && email) {
    conditions.push({ business_id, email });
  }

  if (conditions.length === 0) {
    return false;
  }

  const customer = await prisma.customer.findFirst({
    where: {
      OR: conditions,
      deleted_at: null,
    },
  });

  return !!customer;
}

/**
 * Create a new customer
 */
export async function createCustomerService(
  data: CreateCustomerInput,
  language?: string
): Promise<Customer> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if business exists, if not auto-create a minimal one
  // This allows the invoice module to work without requiring a separate setup step
  const businessExists = await checkBusinessExistsService({ id: data.business_id });
  if (!businessExists) {
    // Auto-create a minimal business for this entity
    await prisma.business.create({
      data: {
        id: data.business_id,
        name: "My Business",
        email: `business-${data.business_id.slice(0, 8)}@placeholder.local`,
      },
    });
  }

  // Check if email already exists for this business
  const emailExists = await checkCustomerExistsService({
    business_id: data.business_id,
    email: data.email,
  });
  if (emailExists) {
    throw new ConflictError(messages.validation.alreadyExists("Customer with this email"));
  }

  // If contact_id is provided, validate it exists
  if (data.contact_id) {
    const contactExists = await prisma.contact.findFirst({
      where: { id: data.contact_id, deleted_at: null },
    });
    if (!contactExists) {
      throw new NotFoundError(messages.validation.recordNotFound("Contact"));
    }
  }

  // Use transaction to create customer and entity link atomically
  const customer = await prisma.$transaction(async tx => {
    const newCustomer = await tx.customer.create({
      data: {
        business_id: data.business_id,
        customer_type: data.customer_type || "INDIVIDUAL",
        name: data.name,
        email: data.email,
        phone: data.phone,
        address: data.address,
        city: data.city,
        postcode: data.postcode,
        country: data.country || "DE",
        contact_person: data.contact_person,
        vat_number: data.vat_number,
        notes: data.notes,
        credit_limit: data.credit_limit,
        contact_id: data.contact_id,
      },
      include: customerInclude,
    });

    // Create ContactEntityLink if contact is linked
    if (data.contact_id) {
      await tx.contactEntityLink.create({
        data: {
          contact_id: data.contact_id,
          entity_type: ContactEntityType.CUSTOMER,
          entity_id: newCustomer.id,
        },
      });
    }

    return newCustomer;
  });

  return customer;
}

/**
 * Update a customer
 */
export async function updateCustomerService(
  id: string,
  data: UpdateCustomerInput,
  language?: string
): Promise<Customer> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if customer exists
  const customer = await prisma.customer.findFirst({
    where: { id, deleted_at: null },
  });

  if (!customer) {
    throw new NotFoundError(messages.validation.recordNotFound("Customer"));
  }

  // If email is being changed, check for conflicts
  if (data.email && data.email !== customer.email) {
    const emailExists = await checkCustomerExistsService({
      business_id: customer.business_id,
      email: data.email,
    });

    if (emailExists) {
      throw new ConflictError(messages.validation.alreadyExists("Customer with this email"));
    }
  }

  const updated = await prisma.customer.update({
    where: { id },
    data: {
      ...(data.customer_type !== undefined && { customer_type: data.customer_type }),
      ...(data.name !== undefined && { name: data.name }),
      ...(data.email !== undefined && { email: data.email }),
      ...(data.phone !== undefined && { phone: data.phone }),
      ...(data.address !== undefined && { address: data.address }),
      ...(data.city !== undefined && { city: data.city }),
      ...(data.postcode !== undefined && { postcode: data.postcode }),
      ...(data.country !== undefined && { country: data.country }),
      ...(data.contact_person !== undefined && { contact_person: data.contact_person }),
      ...(data.vat_number !== undefined && { vat_number: data.vat_number }),
      ...(data.notes !== undefined && { notes: data.notes }),
      ...(data.credit_limit !== undefined && { credit_limit: data.credit_limit }),
      ...(data.status !== undefined && { status: data.status }),
    },
    include: customerInclude,
  });

  return updated;
}

/**
 * Soft delete customers
 */
export async function deleteCustomersService(
  ids: string[],
  language?: string
): Promise<Prisma.BatchPayload> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(messages.validation.idsRequired("customer"));
  }

  // Validate all IDs exist
  const existingCustomers = await prisma.customer.findMany({
    where: {
      id: { in: ids },
      deleted_at: null,
    },
    select: { id: true },
  });

  const existingIds = existingCustomers.map(c => c.id);
  const invalidIds = ids.filter(id => !existingIds.includes(id));

  if (invalidIds.length > 0) {
    throw new NotFoundError(messages.validation.invalidIds("customer", invalidIds.join(", ")));
  }

  // Soft delete
  const result = await prisma.customer.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return result;
}

/**
 * Import a customer from FS Manager (Student or Benefactor)
 */
export async function importCustomerFromFSManagerService(
  data: ImportCustomerInput,
  language?: string
): Promise<Customer> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if business exists
  const businessExists = await checkBusinessExistsService({ id: data.business_id });
  if (!businessExists) {
    throw new NotFoundError(messages.validation.recordNotFound("Business"));
  }

  // Check if already imported
  const existingImport = await prisma.customer.findFirst({
    where: {
      business_id: data.business_id,
      source_entity_id: data.source_entity_id,
      imported_from: data.source,
      deleted_at: null,
    },
  });

  if (existingImport) {
    throw new ConflictError(messages.validation.alreadyExists("Customer (already imported)"));
  }

  let sourceEntity: {
    name: string;
    email: string;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    postcode?: string | null;
  } | null = null;

  // Fetch source entity data
  if (data.source === "FS_MANAGER_STUDENT") {
    const student = await prisma.student.findFirst({
      where: { id: data.source_entity_id, deleted_at: null },
      select: {
        first_name: true,
        last_name: true,
        email: true,
        telephone: true,
        address: true,
        city: true,
        postcode: true,
      },
    });

    if (!student) {
      throw new NotFoundError(messages.validation.recordNotFound("Student"));
    }

    sourceEntity = {
      name: `${student.first_name} ${student.last_name}`.trim(),
      email: student.email,
      phone: student.telephone,
      address: student.address,
      city: student.city,
      postcode: student.postcode,
    };
  } else if (data.source === "FS_MANAGER_BENEFACTOR") {
    const benefactor = await prisma.benefactor.findFirst({
      where: { id: data.source_entity_id, deleted_at: null },
      select: {
        name: true,
        email: true,
        telephone: true,
        address: true,
        city: true,
        postcode: true,
      },
    });

    if (!benefactor) {
      throw new NotFoundError(messages.validation.recordNotFound("Benefactor"));
    }

    sourceEntity = {
      name: benefactor.name,
      email: benefactor.email,
      phone: benefactor.telephone,
      address: benefactor.address,
      city: benefactor.city,
      postcode: benefactor.postcode,
    };
  }

  if (!sourceEntity) {
    throw new BadRequestError("Invalid import source");
  }

  // Check if email already exists for this business
  const emailExists = await checkCustomerExistsService({
    business_id: data.business_id,
    email: sourceEntity.email,
  });

  if (emailExists) {
    throw new ConflictError(messages.validation.alreadyExists("Customer with this email"));
  }

  // Create the customer
  const customer = await prisma.customer.create({
    data: {
      business_id: data.business_id,
      customer_type: "INDIVIDUAL",
      name: sourceEntity.name,
      email: sourceEntity.email,
      phone: sourceEntity.phone,
      address: sourceEntity.address,
      city: sourceEntity.city,
      postcode: sourceEntity.postcode,
      country: "DE",
      imported_from: data.source,
      source_entity_id: data.source_entity_id,
    },
    include: customerInclude,
  });

  return customer;
}

/**
 * Get available students/benefactors for import
 */
export async function getAvailableImportSourcesService(
  businessId: string,
  source: CustomerImportSource,
  search?: string
): Promise<Array<{ id: string; name: string; email: string }>> {
  // Get already imported IDs
  const importedCustomers = await prisma.customer.findMany({
    where: {
      business_id: businessId,
      imported_from: source,
      deleted_at: null,
    },
    select: { source_entity_id: true },
  });

  const importedIds = importedCustomers
    .map(c => c.source_entity_id)
    .filter((id): id is string => id !== null);

  if (source === "FS_MANAGER_STUDENT") {
    const students = await prisma.student.findMany({
      where: {
        id: { notIn: importedIds },
        deleted_at: null,
        ...(search && {
          OR: [
            { first_name: { contains: search, mode: "insensitive" } },
            { last_name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }),
      },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        email: true,
      },
      take: 50,
      orderBy: { first_name: "asc" },
    });

    return students.map(s => ({
      id: s.id,
      name: `${s.first_name} ${s.last_name}`.trim(),
      email: s.email,
    }));
  } else if (source === "FS_MANAGER_BENEFACTOR") {
    const benefactors = await prisma.benefactor.findMany({
      where: {
        id: { notIn: importedIds },
        deleted_at: null,
        ...(search && {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }),
      },
      select: {
        id: true,
        name: true,
        email: true,
      },
      take: 50,
      orderBy: { name: "asc" },
    });

    return benefactors.map(b => ({
      id: b.id,
      name: b.name,
      email: b.email,
    }));
  }

  return [];
}

// ============================================================
// Contact Linking Functions
// ============================================================

/**
 * Link a customer to a contact
 */
export async function linkCustomerToContactService(
  customerId: string,
  contactId: string,
  language?: string
): Promise<Customer> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if customer exists
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, deleted_at: null },
  });

  if (!customer) {
    throw new NotFoundError(messages.validation.recordNotFound("Customer"));
  }

  // Check if already linked
  if (customer.contact_id) {
    throw new ConflictError(messages.validation.alreadyExists("Contact link for this customer"));
  }

  // Check if contact exists
  const contact = await prisma.contact.findFirst({
    where: { id: contactId, deleted_at: null },
  });

  if (!contact) {
    throw new NotFoundError(messages.validation.recordNotFound("Contact"));
  }

  // Use transaction to update customer and create entity link
  const updatedCustomer = await prisma.$transaction(async tx => {
    // Update customer with contact_id
    const updated = await tx.customer.update({
      where: { id: customerId },
      data: { contact_id: contactId },
      include: customerInclude,
    });

    // Create ContactEntityLink
    await tx.contactEntityLink.create({
      data: {
        contact_id: contactId,
        entity_type: ContactEntityType.CUSTOMER,
        entity_id: customerId,
      },
    });

    return updated;
  });

  return updatedCustomer;
}

/**
 * Unlink a customer from its contact
 */
export async function unlinkCustomerFromContactService(
  customerId: string,
  language?: string
): Promise<Customer> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if customer exists
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, deleted_at: null },
  });

  if (!customer) {
    throw new NotFoundError(messages.validation.recordNotFound("Customer"));
  }

  // Check if customer has a contact link
  if (!customer.contact_id) {
    throw new BadRequestError("Customer is not linked to any contact");
  }

  const contactId = customer.contact_id;

  // Use transaction to update customer and remove entity link
  const updatedCustomer = await prisma.$transaction(async tx => {
    // Update customer to remove contact_id
    const updated = await tx.customer.update({
      where: { id: customerId },
      data: { contact_id: null },
      include: customerInclude,
    });

    // Soft delete the ContactEntityLink
    await tx.contactEntityLink.updateMany({
      where: {
        contact_id: contactId,
        entity_type: ContactEntityType.CUSTOMER,
        entity_id: customerId,
        deleted_at: null,
      },
      data: { deleted_at: new Date() },
    });

    return updated;
  });

  return updatedCustomer;
}

/**
 * Get the contact linked to a customer
 */
export async function getCustomerContactService(
  customerId: string,
  language?: string
): Promise<Contact | null> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  const customer = await prisma.customer.findFirst({
    where: { id: customerId, deleted_at: null },
    include: {
      contact: {
        include: {
          emails: { where: { deleted_at: null } },
          phones: { where: { deleted_at: null } },
        },
      },
    },
  });

  if (!customer) {
    throw new NotFoundError(messages.validation.recordNotFound("Customer"));
  }

  return customer.contact;
}

/**
 * Get all customers linked to a contact
 */
export async function getCustomersForContactService(
  contactId: string,
  language?: string
): Promise<Customer[]> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if contact exists
  const contact = await prisma.contact.findFirst({
    where: { id: contactId, deleted_at: null },
  });

  if (!contact) {
    throw new NotFoundError(messages.validation.recordNotFound("Contact"));
  }

  const customers = await prisma.customer.findMany({
    where: {
      contact_id: contactId,
      deleted_at: null,
    },
    include: {
      business: {
        select: { id: true, name: true },
      },
    },
    orderBy: { name: "asc" },
  });

  return customers;
}
