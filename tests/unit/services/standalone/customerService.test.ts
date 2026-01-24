import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock Prisma client
const mockPrismaCustomer = {
  findMany: jest.fn(),
  findFirst: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
  count: jest.fn(),
};

const mockPrismaBusiness = {
  findFirst: jest.fn(),
  create: jest.fn(),
};

const mockPrismaContact = {
  findFirst: jest.fn(),
};

const mockPrismaContactEntityLink = {
  create: jest.fn(),
  updateMany: jest.fn(),
};

const mockPrismaStudent = {
  findFirst: jest.fn(),
  findMany: jest.fn(),
};

const mockPrismaBenefactor = {
  findFirst: jest.fn(),
  findMany: jest.fn(),
};

const mockTransaction = jest.fn((callback: any) => callback({
  customer: mockPrismaCustomer,
  contactEntityLink: mockPrismaContactEntityLink,
  contact: mockPrismaContact,
}));

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  default: {
    customer: mockPrismaCustomer,
    business: mockPrismaBusiness,
    contact: mockPrismaContact,
    contactEntityLink: mockPrismaContactEntityLink,
    student: mockPrismaStudent,
    benefactor: mockPrismaBenefactor,
    $transaction: mockTransaction,
  },
}));

// Mock business service
jest.unstable_mockModule("../../../../src/services/db/standalone/businessService.js", () => ({
  checkBusinessExistsService: jest.fn(),
}));

describe("Customer Service Tests", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  // ================================================================
  // getAllCustomersService Tests
  // ================================================================
  describe("getAllCustomersService", () => {
    it("should return customers with pagination", async () => {
      const { getAllCustomersService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const mockCustomers = [
        { id: "cust-1", name: "John Doe", email: "john@example.com" },
        { id: "cust-2", name: "Jane Smith", email: "jane@example.com" },
      ];

      mockPrismaCustomer.findMany.mockResolvedValueOnce(mockCustomers);
      mockPrismaCustomer.count.mockResolvedValueOnce(2);

      const result = await getAllCustomersService({
        business_id: "biz-1",
        limit: 10,
        offset: 0,
      });

      expect(result.data).toEqual(mockCustomers);
      expect(result.total).toBe(2);
      expect(mockPrismaCustomer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            business_id: "biz-1",
            deleted_at: null,
          }),
        })
      );
    });

    it("should filter customers by search term", async () => {
      const { getAllCustomersService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findMany.mockResolvedValueOnce([]);
      mockPrismaCustomer.count.mockResolvedValueOnce(0);

      await getAllCustomersService({
        business_id: "biz-1",
        search: "john",
      });

      expect(mockPrismaCustomer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ name: expect.objectContaining({ contains: "john" }) }),
            ]),
          }),
        })
      );
    });

    it("should filter customers by status", async () => {
      const { getAllCustomersService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findMany.mockResolvedValueOnce([]);
      mockPrismaCustomer.count.mockResolvedValueOnce(0);

      await getAllCustomersService({
        business_id: "biz-1",
        status: "ACTIVE",
      });

      expect(mockPrismaCustomer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "ACTIVE",
          }),
        })
      );
    });

    it("should filter customers by customer_type", async () => {
      const { getAllCustomersService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findMany.mockResolvedValueOnce([]);
      mockPrismaCustomer.count.mockResolvedValueOnce(0);

      await getAllCustomersService({
        business_id: "biz-1",
        customer_type: "COMPANY",
      });

      expect(mockPrismaCustomer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            customer_type: "COMPANY",
          }),
        })
      );
    });
  });

  // ================================================================
  // getCustomerService Tests
  // ================================================================
  describe("getCustomerService", () => {
    it("should return a customer by ID", async () => {
      const { getCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const mockCustomer = {
        id: "cust-1",
        name: "John Doe",
        email: "john@example.com",
      };

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(mockCustomer);

      const result = await getCustomerService("cust-1");

      expect(result).toEqual(mockCustomer);
      expect(mockPrismaCustomer.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "cust-1", deleted_at: null },
        })
      );
    });

    it("should throw BadRequestError if ID is missing", async () => {
      const { getCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      await expect(getCustomerService("")).rejects.toThrow(/id.*required/i);
    });

    it("should throw NotFoundError if customer does not exist", async () => {
      const { getCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);

      await expect(getCustomerService("non-existent")).rejects.toThrow(/not found/i);
    });
  });

  // ================================================================
  // checkCustomerExistsService Tests
  // ================================================================
  describe("checkCustomerExistsService", () => {
    it("should return true if customer exists by ID", async () => {
      const { checkCustomerExistsService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({ id: "cust-1" });

      const result = await checkCustomerExistsService({ id: "cust-1" });

      expect(result).toBe(true);
    });

    it("should return true if customer exists by business_id and email", async () => {
      const { checkCustomerExistsService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({ id: "cust-1" });

      const result = await checkCustomerExistsService({
        business_id: "biz-1",
        email: "john@example.com",
      });

      expect(result).toBe(true);
    });

    it("should return false if customer does not exist", async () => {
      const { checkCustomerExistsService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);

      const result = await checkCustomerExistsService({ id: "non-existent" });

      expect(result).toBe(false);
    });

    it("should return false if no params provided", async () => {
      const { checkCustomerExistsService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const result = await checkCustomerExistsService({});

      expect(result).toBe(false);
    });
  });

  // ================================================================
  // createCustomerService Tests
  // ================================================================
  describe("createCustomerService", () => {
    it("should create a customer successfully", async () => {
      const { createCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const { checkBusinessExistsService } = (await import(
        "../../../../src/services/db/standalone/businessService.js"
      )) as any;

      checkBusinessExistsService.mockResolvedValueOnce(true);
      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null); // No existing email

      const newCustomer = {
        id: "cust-new",
        name: "New Customer",
        email: "new@example.com",
        business_id: "biz-1",
      };

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          customer: {
            create: jest.fn().mockResolvedValueOnce(newCustomer),
          },
          contactEntityLink: mockPrismaContactEntityLink,
        })
      );

      const result = await createCustomerService({
        business_id: "biz-1",
        name: "New Customer",
        email: "new@example.com",
      });

      expect(result).toEqual(newCustomer);
    });

    it("should auto-create business if it does not exist", async () => {
      const { createCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const { checkBusinessExistsService } = (await import(
        "../../../../src/services/db/standalone/businessService.js"
      )) as any;

      checkBusinessExistsService.mockResolvedValueOnce(false);
      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);

      const newCustomer = {
        id: "cust-new",
        name: "New Customer",
        email: "new@example.com",
        business_id: "biz-1",
      };

      mockPrismaBusiness.create.mockResolvedValueOnce({ id: "biz-1" });
      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          customer: {
            create: jest.fn().mockResolvedValueOnce(newCustomer),
          },
          contactEntityLink: mockPrismaContactEntityLink,
        })
      );

      const result = await createCustomerService({
        business_id: "biz-1",
        name: "New Customer",
        email: "new@example.com",
      });

      expect(result).toEqual(newCustomer);
      expect(mockPrismaBusiness.create).toHaveBeenCalled();
    });

    it("should throw ConflictError if email already exists", async () => {
      const { createCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const { checkBusinessExistsService } = (await import(
        "../../../../src/services/db/standalone/businessService.js"
      )) as any;

      checkBusinessExistsService.mockResolvedValueOnce(true);
      mockPrismaCustomer.findFirst.mockResolvedValueOnce({ id: "existing" }); // Existing email

      await expect(
        createCustomerService({
          business_id: "biz-1",
          name: "New Customer",
          email: "existing@example.com",
        })
      ).rejects.toThrow();
    });

    it("should throw NotFoundError if contact_id is provided but contact does not exist", async () => {
      const { createCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const { checkBusinessExistsService } = (await import(
        "../../../../src/services/db/standalone/businessService.js"
      )) as any;

      checkBusinessExistsService.mockResolvedValueOnce(true);
      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null); // No existing email
      mockPrismaContact.findFirst.mockResolvedValueOnce(null); // Contact not found

      await expect(
        createCustomerService({
          business_id: "biz-1",
          name: "New Customer",
          email: "new@example.com",
          contact_id: "non-existent-contact",
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should create customer with contact link when contact_id is provided", async () => {
      const { createCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const { checkBusinessExistsService } = (await import(
        "../../../../src/services/db/standalone/businessService.js"
      )) as any;

      checkBusinessExistsService.mockResolvedValueOnce(true);
      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);
      mockPrismaContact.findFirst.mockResolvedValueOnce({ id: "contact-1" });

      const mockCustomerCreate = jest.fn().mockResolvedValueOnce({
        id: "cust-new",
        name: "New Customer",
        email: "new@example.com",
        contact_id: "contact-1",
      });

      const mockEntityLinkCreate = jest.fn().mockResolvedValueOnce({
        id: "link-1",
        contact_id: "contact-1",
        entity_id: "cust-new",
        entity_type: "CUSTOMER",
      });

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          customer: { create: mockCustomerCreate },
          contactEntityLink: { create: mockEntityLinkCreate },
        })
      );

      const result = await createCustomerService({
        business_id: "biz-1",
        name: "New Customer",
        email: "new@example.com",
        contact_id: "contact-1",
      });

      expect(result.contact_id).toBe("contact-1");
      expect(mockEntityLinkCreate).toHaveBeenCalled();
    });
  });

  // ================================================================
  // updateCustomerService Tests
  // ================================================================
  describe("updateCustomerService", () => {
    it("should update a customer successfully", async () => {
      const { updateCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const existingCustomer = {
        id: "cust-1",
        name: "John Doe",
        email: "john@example.com",
        business_id: "biz-1",
      };

      const updatedCustomer = {
        ...existingCustomer,
        name: "John Updated",
      };

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(existingCustomer);
      mockPrismaCustomer.update.mockResolvedValueOnce(updatedCustomer);

      const result = await updateCustomerService("cust-1", { name: "John Updated" });

      expect(result.name).toBe("John Updated");
      expect(mockPrismaCustomer.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "cust-1" },
          data: expect.objectContaining({ name: "John Updated" }),
        })
      );
    });

    it("should throw NotFoundError if customer does not exist", async () => {
      const { updateCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);

      await expect(
        updateCustomerService("non-existent", { name: "Test" })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw ConflictError if updating to existing email", async () => {
      const { updateCustomerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const existingCustomer = {
        id: "cust-1",
        name: "John Doe",
        email: "john@example.com",
        business_id: "biz-1",
      };

      mockPrismaCustomer.findFirst
        .mockResolvedValueOnce(existingCustomer) // Customer exists
        .mockResolvedValueOnce({ id: "cust-2", email: "existing@example.com" }); // Email exists

      await expect(
        updateCustomerService("cust-1", { email: "existing@example.com" })
      ).rejects.toThrow();
    });
  });

  // ================================================================
  // deleteCustomersService Tests
  // ================================================================
  describe("deleteCustomersService", () => {
    it("should soft delete customers successfully", async () => {
      const { deleteCustomersService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findMany.mockResolvedValueOnce([
        { id: "cust-1" },
        { id: "cust-2" },
      ]);

      mockPrismaCustomer.updateMany.mockResolvedValueOnce({ count: 2 });

      const result = await deleteCustomersService(["cust-1", "cust-2"]);

      expect(result.count).toBe(2);
      expect(mockPrismaCustomer.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ["cust-1", "cust-2"] } },
          data: { deleted_at: expect.any(Date) },
        })
      );
    });

    it("should throw BadRequestError if ids array is empty", async () => {
      const { deleteCustomersService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      await expect(deleteCustomersService([])).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError if ids is undefined", async () => {
      const { deleteCustomersService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      await expect(deleteCustomersService(undefined as any)).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError if some IDs do not exist", async () => {
      const { deleteCustomersService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findMany.mockResolvedValueOnce([{ id: "cust-1" }]);

      await expect(
        deleteCustomersService(["cust-1", "cust-2"])
      ).rejects.toThrow(/cust-2/i);
    });
  });

  // ================================================================
  // linkCustomerToContactService Tests
  // ================================================================
  describe("linkCustomerToContactService", () => {
    it("should link customer to contact successfully", async () => {
      const { linkCustomerToContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const mockCustomer = {
        id: "cust-1",
        name: "John Doe",
        contact_id: null,
      };

      const mockContact = {
        id: "contact-1",
        first_name: "John",
        last_name: "Doe",
      };

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(mockCustomer);
      mockPrismaContact.findFirst.mockResolvedValueOnce(mockContact);

      const updatedCustomer = { ...mockCustomer, contact_id: "contact-1" };

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          customer: { update: jest.fn().mockResolvedValueOnce(updatedCustomer) },
          contactEntityLink: { create: jest.fn().mockResolvedValueOnce({}) },
        })
      );

      const result = await linkCustomerToContactService("cust-1", "contact-1");

      expect(result.contact_id).toBe("contact-1");
    });

    it("should throw NotFoundError if customer does not exist", async () => {
      const { linkCustomerToContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);

      await expect(
        linkCustomerToContactService("non-existent", "contact-1")
      ).rejects.toThrow(/not found/i);
    });

    it("should throw ConflictError if customer is already linked", async () => {
      const { linkCustomerToContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({
        id: "cust-1",
        contact_id: "existing-contact",
      });

      await expect(
        linkCustomerToContactService("cust-1", "contact-1")
      ).rejects.toThrow();
    });

    it("should throw NotFoundError if contact does not exist", async () => {
      const { linkCustomerToContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({
        id: "cust-1",
        contact_id: null,
      });
      mockPrismaContact.findFirst.mockResolvedValueOnce(null);

      await expect(
        linkCustomerToContactService("cust-1", "non-existent")
      ).rejects.toThrow(/not found/i);
    });
  });

  // ================================================================
  // unlinkCustomerFromContactService Tests
  // ================================================================
  describe("unlinkCustomerFromContactService", () => {
    it("should unlink customer from contact successfully", async () => {
      const { unlinkCustomerFromContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const mockCustomer = {
        id: "cust-1",
        name: "John Doe",
        contact_id: "contact-1",
      };

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(mockCustomer);

      const unlinkedCustomer = { ...mockCustomer, contact_id: null };

      mockTransaction.mockImplementationOnce((callback: any) =>
        callback({
          customer: { update: jest.fn().mockResolvedValueOnce(unlinkedCustomer) },
          contactEntityLink: { updateMany: jest.fn().mockResolvedValueOnce({ count: 1 }) },
        })
      );

      const result = await unlinkCustomerFromContactService("cust-1");

      expect(result.contact_id).toBeNull();
    });

    it("should throw NotFoundError if customer does not exist", async () => {
      const { unlinkCustomerFromContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);

      await expect(
        unlinkCustomerFromContactService("non-existent")
      ).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError if customer is not linked to any contact", async () => {
      const { unlinkCustomerFromContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({
        id: "cust-1",
        contact_id: null,
      });

      await expect(
        unlinkCustomerFromContactService("cust-1")
      ).rejects.toThrow(/not linked/i);
    });
  });

  // ================================================================
  // getCustomerContactService Tests
  // ================================================================
  describe("getCustomerContactService", () => {
    it("should return the linked contact", async () => {
      const { getCustomerContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const mockContact = {
        id: "contact-1",
        first_name: "John",
        last_name: "Doe",
        emails: [{ email: "john@example.com", is_primary: true }],
        phones: [{ phone: "+123456789", is_primary: true }],
      };

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({
        id: "cust-1",
        contact: mockContact,
      });

      const result = await getCustomerContactService("cust-1");

      expect(result).toEqual(mockContact);
    });

    it("should return null if customer has no linked contact", async () => {
      const { getCustomerContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce({
        id: "cust-1",
        contact: null,
      });

      const result = await getCustomerContactService("cust-1");

      expect(result).toBeNull();
    });

    it("should throw NotFoundError if customer does not exist", async () => {
      const { getCustomerContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);

      await expect(
        getCustomerContactService("non-existent")
      ).rejects.toThrow(/not found/i);
    });
  });

  // ================================================================
  // getCustomersForContactService Tests
  // ================================================================
  describe("getCustomersForContactService", () => {
    it("should return customers linked to a contact", async () => {
      const { getCustomersForContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const mockCustomers = [
        { id: "cust-1", name: "Customer 1", contact_id: "contact-1" },
        { id: "cust-2", name: "Customer 2", contact_id: "contact-1" },
      ];

      mockPrismaContact.findFirst.mockResolvedValueOnce({ id: "contact-1" });
      mockPrismaCustomer.findMany.mockResolvedValueOnce(mockCustomers);

      const result = await getCustomersForContactService("contact-1");

      expect(result).toEqual(mockCustomers);
      expect(mockPrismaCustomer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { contact_id: "contact-1", deleted_at: null },
        })
      );
    });

    it("should return empty array if no customers are linked", async () => {
      const { getCustomersForContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaContact.findFirst.mockResolvedValueOnce({ id: "contact-1" });
      mockPrismaCustomer.findMany.mockResolvedValueOnce([]);

      const result = await getCustomersForContactService("contact-1");

      expect(result).toEqual([]);
    });

    it("should throw NotFoundError if contact does not exist", async () => {
      const { getCustomersForContactService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaContact.findFirst.mockResolvedValueOnce(null);

      await expect(
        getCustomersForContactService("non-existent")
      ).rejects.toThrow(/not found/i);
    });
  });

  // ================================================================
  // importCustomerFromFSManagerService Tests
  // ================================================================
  describe("importCustomerFromFSManagerService", () => {
    it("should import customer from student successfully", async () => {
      const { importCustomerFromFSManagerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const { checkBusinessExistsService } = (await import(
        "../../../../src/services/db/standalone/businessService.js"
      )) as any;

      checkBusinessExistsService.mockResolvedValueOnce(true);

      // No existing import
      mockPrismaCustomer.findFirst
        .mockResolvedValueOnce(null) // No existing import
        .mockResolvedValueOnce(null); // No email conflict

      const mockStudent = {
        id: "student-1",
        first_name: "John",
        last_name: "Doe",
        email: "john@example.com",
        telephone: "+123456789",
        address: "123 Main St",
        city: "Berlin",
        postcode: "10115",
      };

      mockPrismaStudent.findFirst.mockResolvedValueOnce(mockStudent);

      const importedCustomer = {
        id: "cust-imported",
        name: "John Doe",
        email: "john@example.com",
        imported_from: "FS_MANAGER_STUDENT",
        source_entity_id: "student-1",
      };

      mockPrismaCustomer.create.mockResolvedValueOnce(importedCustomer);

      const result = await importCustomerFromFSManagerService({
        business_id: "biz-1",
        source: "FS_MANAGER_STUDENT",
        source_entity_id: "student-1",
      });

      expect(result.imported_from).toBe("FS_MANAGER_STUDENT");
      expect(result.source_entity_id).toBe("student-1");
    });

    it("should import customer from benefactor successfully", async () => {
      const { importCustomerFromFSManagerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const { checkBusinessExistsService } = (await import(
        "../../../../src/services/db/standalone/businessService.js"
      )) as any;

      checkBusinessExistsService.mockResolvedValueOnce(true);

      // No existing import
      mockPrismaCustomer.findFirst
        .mockResolvedValueOnce(null) // No existing import
        .mockResolvedValueOnce(null); // No email conflict

      const mockBenefactor = {
        id: "benefactor-1",
        name: "ABC Company",
        email: "abc@example.com",
        telephone: "+123456789",
        address: "456 Business St",
        city: "Munich",
        postcode: "80331",
      };

      mockPrismaBenefactor.findFirst.mockResolvedValueOnce(mockBenefactor);

      const importedCustomer = {
        id: "cust-imported",
        name: "ABC Company",
        email: "abc@example.com",
        imported_from: "FS_MANAGER_BENEFACTOR",
        source_entity_id: "benefactor-1",
      };

      mockPrismaCustomer.create.mockResolvedValueOnce(importedCustomer);

      const result = await importCustomerFromFSManagerService({
        business_id: "biz-1",
        source: "FS_MANAGER_BENEFACTOR",
        source_entity_id: "benefactor-1",
      });

      expect(result.imported_from).toBe("FS_MANAGER_BENEFACTOR");
      expect(result.source_entity_id).toBe("benefactor-1");
    });

    it("should throw NotFoundError if business does not exist", async () => {
      const { importCustomerFromFSManagerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const { checkBusinessExistsService } = (await import(
        "../../../../src/services/db/standalone/businessService.js"
      )) as any;

      checkBusinessExistsService.mockResolvedValueOnce(false);

      await expect(
        importCustomerFromFSManagerService({
          business_id: "non-existent",
          source: "FS_MANAGER_STUDENT",
          source_entity_id: "student-1",
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw ConflictError if already imported", async () => {
      const { importCustomerFromFSManagerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const { checkBusinessExistsService } = (await import(
        "../../../../src/services/db/standalone/businessService.js"
      )) as any;

      checkBusinessExistsService.mockResolvedValueOnce(true);
      mockPrismaCustomer.findFirst.mockResolvedValueOnce({
        id: "existing-import",
        source_entity_id: "student-1",
      });

      await expect(
        importCustomerFromFSManagerService({
          business_id: "biz-1",
          source: "FS_MANAGER_STUDENT",
          source_entity_id: "student-1",
        })
      ).rejects.toThrow();
    });

    it("should throw NotFoundError if student does not exist", async () => {
      const { importCustomerFromFSManagerService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      const { checkBusinessExistsService } = (await import(
        "../../../../src/services/db/standalone/businessService.js"
      )) as any;

      checkBusinessExistsService.mockResolvedValueOnce(true);
      mockPrismaCustomer.findFirst.mockResolvedValueOnce(null);
      mockPrismaStudent.findFirst.mockResolvedValueOnce(null);

      await expect(
        importCustomerFromFSManagerService({
          business_id: "biz-1",
          source: "FS_MANAGER_STUDENT",
          source_entity_id: "non-existent",
        })
      ).rejects.toThrow(/not found/i);
    });
  });

  // ================================================================
  // getAvailableImportSourcesService Tests
  // ================================================================
  describe("getAvailableImportSourcesService", () => {
    it("should return available students for import", async () => {
      const { getAvailableImportSourcesService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      // Already imported students
      mockPrismaCustomer.findMany.mockResolvedValueOnce([
        { source_entity_id: "student-1" },
      ]);

      // Available students
      mockPrismaStudent.findMany.mockResolvedValueOnce([
        { id: "student-2", first_name: "Jane", last_name: "Smith", email: "jane@example.com" },
        { id: "student-3", first_name: "Bob", last_name: "Brown", email: "bob@example.com" },
      ]);

      const result = await getAvailableImportSourcesService(
        "biz-1",
        "FS_MANAGER_STUDENT"
      );

      expect(result).toHaveLength(2);
      expect(result[0].name).toBe("Jane Smith");
      expect(mockPrismaStudent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: { notIn: ["student-1"] },
          }),
        })
      );
    });

    it("should return available benefactors for import", async () => {
      const { getAvailableImportSourcesService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findMany.mockResolvedValueOnce([]);

      mockPrismaBenefactor.findMany.mockResolvedValueOnce([
        { id: "benefactor-1", name: "ABC Company", email: "abc@example.com" },
      ]);

      const result = await getAvailableImportSourcesService(
        "biz-1",
        "FS_MANAGER_BENEFACTOR"
      );

      expect(result).toHaveLength(1);
      expect(result[0].name).toBe("ABC Company");
    });

    it("should filter by search term", async () => {
      const { getAvailableImportSourcesService } = await import(
        "../../../../src/services/db/standalone/customerService.js"
      );

      mockPrismaCustomer.findMany.mockResolvedValueOnce([]);
      mockPrismaStudent.findMany.mockResolvedValueOnce([]);

      await getAvailableImportSourcesService("biz-1", "FS_MANAGER_STUDENT", "john");

      expect(mockPrismaStudent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ first_name: expect.objectContaining({ contains: "john" }) }),
            ]),
          }),
        })
      );
    });
  });
});
