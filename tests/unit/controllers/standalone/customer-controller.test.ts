import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock customer service
jest.unstable_mockModule("../../../../src/services/db/standalone/customerService.js", () => ({
  __esModule: true,
  getAllCustomersService: jest.fn(),
  getCustomerService: jest.fn(),
  createCustomerService: jest.fn(),
  updateCustomerService: jest.fn(),
  deleteCustomersService: jest.fn(),
  importCustomerFromFSManagerService: jest.fn(),
  getAvailableImportSourcesService: jest.fn(),
  linkCustomerToContactService: jest.fn(),
  unlinkCustomerFromContactService: jest.fn(),
  getCustomerContactService: jest.fn(),
}));

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    general: {
      dataSaved: () => "Data saved successfully",
      recordsDeleted: () => "Records deleted successfully",
    },
  })),
}));

// Import mocked services
const customerService = (await import(
  "../../../../src/services/db/standalone/customerService.js"
)) as any;

// Import controller functions after mocks
const {
  getCustomersController,
  getCustomerController,
  createCustomerController,
  updateCustomerController,
  deleteCustomersController,
  importCustomerController,
  getAvailableImportSourcesController,
  getCustomerContactController,
  linkCustomerContactController,
  unlinkCustomerContactController,
} = await import("../../../../src/controllers/standalone/customer-controller.js");

describe("Customer Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockCustomer = {
    id: "cust-1",
    name: "John Doe",
    email: "john@example.com",
    phone: "+49123456789",
    business_id: "biz-1",
    customer_type: "INDIVIDUAL",
    status: "ACTIVE",
    created_at: new Date(),
    updated_at: new Date(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      headers: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  // ================================================================
  // getCustomersController Tests
  // ================================================================
  describe("getCustomersController", () => {
    it("should return customers successfully", async () => {
      mockReq.query = { business_id: "biz-1", page: "1", limit: "10" };

      const mockResult = {
        data: [mockCustomer],
        total: 1,
      };

      customerService.getAllCustomersService.mockResolvedValue(mockResult);

      await getCustomersController(mockReq, mockRes, mockNext);

      expect(customerService.getAllCustomersService).toHaveBeenCalledWith(
        expect.objectContaining({
          business_id: "biz-1",
          limit: 10,
          offset: 0,
        }),
        "en"
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: {
          customers: [mockCustomer],
          total: 1,
          page: 1,
          limit: 10,
        },
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.query = { page: "1", limit: "10" };

      await getCustomersController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });

    it("should handle search and filters", async () => {
      mockReq.query = {
        business_id: "biz-1",
        search: "john",
        status: "ACTIVE",
        customer_type: "INDIVIDUAL",
      };

      customerService.getAllCustomersService.mockResolvedValue({ data: [], total: 0 });

      await getCustomersController(mockReq, mockRes, mockNext);

      expect(customerService.getAllCustomersService).toHaveBeenCalledWith(
        expect.objectContaining({
          business_id: "biz-1",
          search: "john",
          status: "ACTIVE",
          customer_type: "INDIVIDUAL",
        }),
        "en"
      );
    });

    it("should call next on error", async () => {
      mockReq.query = { business_id: "biz-1" };
      const error = new Error("Database error");
      customerService.getAllCustomersService.mockRejectedValue(error);

      await getCustomersController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // getCustomerController Tests
  // ================================================================
  describe("getCustomerController", () => {
    it("should return a single customer by ID", async () => {
      mockReq.params = { id: "cust-1" };

      customerService.getCustomerService.mockResolvedValue(mockCustomer);

      await getCustomerController(mockReq, mockRes, mockNext);

      expect(customerService.getCustomerService).toHaveBeenCalledWith("cust-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockCustomer,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "cust-1" };
      const error = new Error("Not found");
      customerService.getCustomerService.mockRejectedValue(error);

      await getCustomerController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // createCustomerController Tests
  // ================================================================
  describe("createCustomerController", () => {
    it("should create a customer successfully", async () => {
      mockReq.body = {
        business_id: "biz-1",
        name: "New Customer",
        email: "new@example.com",
      };

      const newCustomer = { ...mockCustomer, id: "cust-new", name: "New Customer" };
      customerService.createCustomerService.mockResolvedValue(newCustomer);

      await createCustomerController(mockReq, mockRes, mockNext);

      expect(customerService.createCustomerService).toHaveBeenCalledWith(
        mockReq.body,
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: newCustomer,
      });
    });

    it("should call next on error", async () => {
      mockReq.body = {
        business_id: "biz-1",
        name: "New Customer",
        email: "existing@example.com",
      };
      const error = new Error("Email already exists");
      customerService.createCustomerService.mockRejectedValue(error);

      await createCustomerController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // updateCustomerController Tests
  // ================================================================
  describe("updateCustomerController", () => {
    it("should update a customer successfully", async () => {
      mockReq.params = { id: "cust-1" };
      mockReq.body = { name: "Updated Name" };

      const updatedCustomer = { ...mockCustomer, name: "Updated Name" };
      customerService.updateCustomerService.mockResolvedValue(updatedCustomer);

      await updateCustomerController(mockReq, mockRes, mockNext);

      expect(customerService.updateCustomerService).toHaveBeenCalledWith(
        "cust-1",
        mockReq.body,
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: updatedCustomer,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "non-existent" };
      mockReq.body = { name: "Updated Name" };
      const error = new Error("Not found");
      customerService.updateCustomerService.mockRejectedValue(error);

      await updateCustomerController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // deleteCustomersController Tests
  // ================================================================
  describe("deleteCustomersController", () => {
    it("should delete customers successfully", async () => {
      mockReq.body = { ids: ["cust-1", "cust-2"] };

      customerService.deleteCustomersService.mockResolvedValue({ count: 2 });

      await deleteCustomersController(mockReq, mockRes, mockNext);

      expect(customerService.deleteCustomersService).toHaveBeenCalledWith(
        ["cust-1", "cust-2"],
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Records deleted successfully",
        deleted: 2,
        records: ["cust-1", "cust-2"],
      });
    });

    it("should call next on error", async () => {
      mockReq.body = { ids: [] };
      const error = new Error("IDs required");
      customerService.deleteCustomersService.mockRejectedValue(error);

      await deleteCustomersController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // importCustomerController Tests
  // ================================================================
  describe("importCustomerController", () => {
    it("should import customer from student successfully", async () => {
      mockReq.body = {
        business_id: "biz-1",
        source: "FS_MANAGER_STUDENT",
        source_entity_id: "student-1",
      };

      const importedCustomer = {
        ...mockCustomer,
        id: "cust-imported",
        imported_from: "FS_MANAGER_STUDENT",
        source_entity_id: "student-1",
      };
      customerService.importCustomerFromFSManagerService.mockResolvedValue(importedCustomer);

      await importCustomerController(mockReq, mockRes, mockNext);

      expect(customerService.importCustomerFromFSManagerService).toHaveBeenCalledWith(
        mockReq.body,
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: importedCustomer,
      });
    });

    it("should import customer from benefactor successfully", async () => {
      mockReq.body = {
        business_id: "biz-1",
        source: "FS_MANAGER_BENEFACTOR",
        source_entity_id: "benefactor-1",
      };

      const importedCustomer = {
        ...mockCustomer,
        id: "cust-imported",
        imported_from: "FS_MANAGER_BENEFACTOR",
        source_entity_id: "benefactor-1",
      };
      customerService.importCustomerFromFSManagerService.mockResolvedValue(importedCustomer);

      await importCustomerController(mockReq, mockRes, mockNext);

      expect(customerService.importCustomerFromFSManagerService).toHaveBeenCalled();
    });

    it("should call next on error", async () => {
      mockReq.body = {
        business_id: "biz-1",
        source: "FS_MANAGER_STUDENT",
        source_entity_id: "non-existent",
      };
      const error = new Error("Student not found");
      customerService.importCustomerFromFSManagerService.mockRejectedValue(error);

      await importCustomerController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // getAvailableImportSourcesController Tests
  // ================================================================
  describe("getAvailableImportSourcesController", () => {
    it("should return available students for import", async () => {
      mockReq.query = {
        business_id: "biz-1",
        source: "FS_MANAGER_STUDENT",
      };

      const availableSources = [
        { id: "student-1", name: "John Doe", email: "john@example.com" },
        { id: "student-2", name: "Jane Smith", email: "jane@example.com" },
      ];
      customerService.getAvailableImportSourcesService.mockResolvedValue(availableSources);

      await getAvailableImportSourcesController(mockReq, mockRes, mockNext);

      expect(customerService.getAvailableImportSourcesService).toHaveBeenCalledWith(
        "biz-1",
        "FS_MANAGER_STUDENT",
        undefined
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: availableSources,
      });
    });

    it("should return 400 if business_id is missing", async () => {
      mockReq.query = { source: "FS_MANAGER_STUDENT" };

      await getAvailableImportSourcesController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id and source are required",
      });
    });

    it("should return 400 if source is missing", async () => {
      mockReq.query = { business_id: "biz-1" };

      await getAvailableImportSourcesController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id and source are required",
      });
    });

    it("should support search parameter", async () => {
      mockReq.query = {
        business_id: "biz-1",
        source: "FS_MANAGER_STUDENT",
        search: "john",
      };

      customerService.getAvailableImportSourcesService.mockResolvedValue([]);

      await getAvailableImportSourcesController(mockReq, mockRes, mockNext);

      expect(customerService.getAvailableImportSourcesService).toHaveBeenCalledWith(
        "biz-1",
        "FS_MANAGER_STUDENT",
        "john"
      );
    });
  });

  // ================================================================
  // getCustomerContactController Tests
  // ================================================================
  describe("getCustomerContactController", () => {
    it("should return the linked contact", async () => {
      mockReq.params = { id: "cust-1" };

      const mockContact = {
        id: "contact-1",
        first_name: "John",
        last_name: "Doe",
        emails: [{ email: "john@example.com", is_primary: true }],
        phones: [{ phone: "+49123456789", is_primary: true }],
      };

      customerService.getCustomerContactService.mockResolvedValue(mockContact);

      await getCustomerContactController(mockReq, mockRes, mockNext);

      expect(customerService.getCustomerContactService).toHaveBeenCalledWith("cust-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockContact,
      });
    });

    it("should return null if customer has no linked contact", async () => {
      mockReq.params = { id: "cust-1" };

      customerService.getCustomerContactService.mockResolvedValue(null);

      await getCustomerContactController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: null,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "non-existent" };
      const error = new Error("Not found");
      customerService.getCustomerContactService.mockRejectedValue(error);

      await getCustomerContactController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // linkCustomerContactController Tests
  // ================================================================
  describe("linkCustomerContactController", () => {
    it("should link customer to contact successfully", async () => {
      mockReq.params = { id: "cust-1" };
      mockReq.body = { contact_id: "contact-1" };

      const linkedCustomer = { ...mockCustomer, contact_id: "contact-1" };
      customerService.linkCustomerToContactService.mockResolvedValue(linkedCustomer);

      await linkCustomerContactController(mockReq, mockRes, mockNext);

      expect(customerService.linkCustomerToContactService).toHaveBeenCalledWith(
        "cust-1",
        "contact-1",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: linkedCustomer,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "cust-1" };
      mockReq.body = { contact_id: "non-existent" };
      const error = new Error("Contact not found");
      customerService.linkCustomerToContactService.mockRejectedValue(error);

      await linkCustomerContactController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  // ================================================================
  // unlinkCustomerContactController Tests
  // ================================================================
  describe("unlinkCustomerContactController", () => {
    it("should unlink customer from contact successfully", async () => {
      mockReq.params = { id: "cust-1" };

      const unlinkedCustomer = { ...mockCustomer, contact_id: null };
      customerService.unlinkCustomerFromContactService.mockResolvedValue(unlinkedCustomer);

      await unlinkCustomerContactController(mockReq, mockRes, mockNext);

      expect(customerService.unlinkCustomerFromContactService).toHaveBeenCalledWith(
        "cust-1",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: unlinkedCustomer,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { id: "cust-1" };
      const error = new Error("Customer not linked to any contact");
      customerService.unlinkCustomerFromContactService.mockRejectedValue(error);

      await unlinkCustomerContactController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });
});
