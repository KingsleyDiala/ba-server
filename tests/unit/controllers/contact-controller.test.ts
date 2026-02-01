import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock contact service
jest.unstable_mockModule("../../../src/services/db/fahrschule/contact-service.js", () => ({
  __esModule: true,
  getAllContacts: jest.fn(),
  getContact: jest.fn(),
  createContact: jest.fn(),
  updateContact: jest.fn(),
  deleteContacts: jest.fn(),
  toggleFavorite: jest.fn(),
  addEntityLink: jest.fn(),
  removeEntityLink: jest.fn(),
  addGuardianLink: jest.fn(),
  removeGuardianLink: jest.fn(),
  checkDuplicates: jest.fn(),
  getContactStats: jest.fn(),
}));

// Mock contact tag service
jest.unstable_mockModule("../../../src/services/db/fahrschule/contact-tag-service.js", () => ({
  __esModule: true,
  getAllTags: jest.fn(),
  getTag: jest.fn(),
  createTag: jest.fn(),
  updateTag: jest.fn(),
  deleteTag: jest.fn(),
  deleteTags: jest.fn(),
  setContactTags: jest.fn(),
  createPredefinedTags: jest.fn(),
}));

// Mock customer service
jest.unstable_mockModule("../../../src/services/db/standalone/customerService.js", () => ({
  __esModule: true,
  getCustomersForContactService: jest.fn(),
}));

// Mock translation helpers
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    contact: {
      contactsRetrieved: () => "Contacts retrieved successfully",
      contactRetrieved: () => "Contact retrieved successfully",
      contactCreated: () => "Contact created successfully",
      contactUpdated: () => "Contact updated successfully",
      contactDeleted: () => "Contact deleted successfully",
      contactsDeleted: (count: number) => `${count} contact(s) deleted successfully`,
      addedToFavorites: () => "Contact added to favorites",
      removedFromFavorites: () => "Contact removed from favorites",
      duplicatesFound: (count: number) => `${count} potential duplicate(s) found`,
      noDuplicatesFound: () => "No duplicates found",
      statsRetrieved: () => "Statistics retrieved successfully",
      entityLinkAdded: () => "Entity link added successfully",
      entityLinkRemoved: () => "Entity link removed successfully",
      guardianLinkAdded: () => "Guardian link added successfully",
      guardianLinkRemoved: () => "Guardian link removed successfully",
      tagsRetrieved: () => "Tags retrieved successfully",
      tagRetrieved: () => "Tag retrieved successfully",
      tagCreated: () => "Tag created successfully",
      tagUpdated: () => "Tag updated successfully",
      tagDeleted: () => "Tag deleted successfully",
      tagsDeleted: (count: number) => `${count} tag(s) deleted successfully`,
      tagsUpdated: () => "Contact tags updated successfully",
      predefinedTagsCreated: (count: number) => `${count} predefined tag(s) created`,
    },
  })),
}));

// Import mocked services
const contactService = (await import(
  "../../../src/services/db/fahrschule/contact-service.js"
)) as any;
const contactTagService = (await import(
  "../../../src/services/db/fahrschule/contact-tag-service.js"
)) as any;
const customerService = (await import(
  "../../../src/services/db/standalone/customerService.js"
)) as any;

// Import controller functions
const {
  getContacts,
  getContactById,
  createNewContact,
  updateExistingContact,
  deleteContactsBulk,
  deleteSingleContact,
  toggleContactFavorite,
  checkContactDuplicates,
  getContactStatistics,
  addContactEntityLink,
  removeContactEntityLink,
  addContactGuardianLink,
  removeContactGuardianLink,
  getContactTags,
  getContactTagById,
  createNewTag,
  updateExistingTag,
  deleteSingleTag,
  deleteTagsBulk,
  setContactTagsHandler,
  createPredefinedTagsHandler,
  getContactCustomers,
} = await import("../../../src/controllers/contact-controller.js");

describe("Contact Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockContact = {
    id: "contact-1",
    first_name: "John",
    last_name: "Doe",
    email: "john.doe@example.com",
    phone: "+49123456789",
    is_favorite: false,
    created_at: new Date(),
    updated_at: new Date(),
  };

  const mockTag = {
    id: "tag-1",
    name: "VIP",
    color: "#FF0000",
    branch_id: "branch-1",
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getContacts", () => {
    it("should return paginated contacts with filters", async () => {
      const mockResult = {
        data: [mockContact],
        pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
      };
      mockReq.query = {
        search: "john",
        is_favorite: "true",
        page: "1",
        limit: "50",
      };
      contactService.getAllContacts.mockResolvedValue(mockResult);

      await getContacts(mockReq, mockRes, mockNext);

      expect(contactService.getAllContacts).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Contacts retrieved successfully",
        data: mockResult.data,
        pagination: mockResult.pagination,
      });
    });

    it("should parse tag_ids from comma-separated string", async () => {
      mockReq.query = { tag_ids: "tag-1,tag-2,tag-3" };
      const mockResult = { data: [], pagination: {} };
      contactService.getAllContacts.mockResolvedValue(mockResult);

      await getContacts(mockReq, mockRes, mockNext);

      const callArg = contactService.getAllContacts.mock.calls[0][0];
      expect(callArg.filters.tag_ids).toEqual(["tag-1", "tag-2", "tag-3"]);
    });

    it("should limit page size to maximum of 100", async () => {
      mockReq.query = { limit: "500" };
      const mockResult = { data: [], pagination: {} };
      contactService.getAllContacts.mockResolvedValue(mockResult);

      await getContacts(mockReq, mockRes, mockNext);

      const callArg = contactService.getAllContacts.mock.calls[0][0];
      expect(callArg.limit).toBe(100);
    });
  });

  describe("getContactById", () => {
    it("should return a single contact by ID", async () => {
      mockReq.params = { id: "contact-1" };
      contactService.getContact.mockResolvedValue(mockContact);

      await getContactById(mockReq, mockRes, mockNext);

      expect(contactService.getContact).toHaveBeenCalledWith("contact-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Contact retrieved successfully",
        data: mockContact,
      });
    });
  });

  describe("createNewContact", () => {
    it("should create a new contact", async () => {
      mockReq.body = {
        first_name: "Jane",
        last_name: "Doe",
        email: "jane@example.com",
      };
      const createdContact = { ...mockContact, ...mockReq.body };
      contactService.createContact.mockResolvedValue(createdContact);

      await createNewContact(mockReq, mockRes, mockNext);

      expect(contactService.createContact).toHaveBeenCalledWith(mockReq.body);
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Contact created successfully",
        data: createdContact,
      });
    });
  });

  describe("updateExistingContact", () => {
    it("should update an existing contact", async () => {
      mockReq.params = { id: "contact-1" };
      mockReq.body = { first_name: "Updated" };
      const updatedContact = { ...mockContact, first_name: "Updated" };
      contactService.updateContact.mockResolvedValue(updatedContact);

      await updateExistingContact(mockReq, mockRes, mockNext);

      expect(contactService.updateContact).toHaveBeenCalledWith(
        "contact-1",
        mockReq.body
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("deleteContactsBulk", () => {
    it("should delete multiple contacts", async () => {
      mockReq.body = { ids: ["contact-1", "contact-2"] };
      contactService.deleteContacts.mockResolvedValue({ count: 2 });

      await deleteContactsBulk(mockReq, mockRes, mockNext);

      expect(contactService.deleteContacts).toHaveBeenCalledWith([
        "contact-1",
        "contact-2",
      ]);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "2 contact(s) deleted successfully",
        data: { deletedCount: 2 },
      });
    });
  });

  describe("deleteSingleContact", () => {
    it("should delete a single contact", async () => {
      mockReq.params = { id: "contact-1" };
      contactService.deleteContacts.mockResolvedValue({ count: 1 });

      await deleteSingleContact(mockReq, mockRes, mockNext);

      expect(contactService.deleteContacts).toHaveBeenCalledWith(["contact-1"]);
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("toggleContactFavorite", () => {
    it("should toggle favorite status to true", async () => {
      mockReq.params = { id: "contact-1" };
      const toggledContact = { ...mockContact, is_favorite: true };
      contactService.toggleFavorite.mockResolvedValue(toggledContact);

      await toggleContactFavorite(mockReq, mockRes, mockNext);

      expect(contactService.toggleFavorite).toHaveBeenCalledWith("contact-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Contact added to favorites",
        data: toggledContact,
      });
    });

    it("should toggle favorite status to false", async () => {
      mockReq.params = { id: "contact-1" };
      const toggledContact = { ...mockContact, is_favorite: false };
      contactService.toggleFavorite.mockResolvedValue(toggledContact);

      await toggleContactFavorite(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Contact removed from favorites",
        data: toggledContact,
      });
    });
  });

  describe("checkContactDuplicates", () => {
    it("should return duplicates when found", async () => {
      mockReq.body = { email: "john@example.com" };
      const duplicateResult = {
        hasDuplicates: true,
        duplicates: [mockContact],
      };
      contactService.checkDuplicates.mockResolvedValue(duplicateResult);

      await checkContactDuplicates(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "1 potential duplicate(s) found",
        data: duplicateResult,
      });
    });

    it("should indicate no duplicates found", async () => {
      mockReq.body = { email: "unique@example.com" };
      const noDuplicateResult = { hasDuplicates: false, duplicates: [] };
      contactService.checkDuplicates.mockResolvedValue(noDuplicateResult);

      await checkContactDuplicates(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "No duplicates found",
        data: noDuplicateResult,
      });
    });
  });

  describe("getContactStatistics", () => {
    it("should return contact statistics", async () => {
      mockReq.query = { branch_id: "branch-1" };
      const mockStats = {
        total: 100,
        favorites: 10,
        withEntityLinks: 50,
      };
      contactService.getContactStats.mockResolvedValue(mockStats);

      await getContactStatistics(mockReq, mockRes, mockNext);

      expect(contactService.getContactStats).toHaveBeenCalledWith("branch-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Statistics retrieved successfully",
        data: mockStats,
      });
    });
  });

  describe("Entity Link Controllers", () => {
    describe("addContactEntityLink", () => {
      it("should add an entity link to a contact", async () => {
        mockReq.params = { contactId: "contact-1" };
        mockReq.body = { entity_type: "STUDENT", entity_id: "student-1" };
        const linkedContact = {
          ...mockContact,
          entity_links: [{ entity_type: "STUDENT", entity_id: "student-1" }],
        };
        contactService.addEntityLink.mockResolvedValue(linkedContact);

        await addContactEntityLink(mockReq, mockRes, mockNext);

        expect(contactService.addEntityLink).toHaveBeenCalledWith(
          "contact-1",
          mockReq.body
        );
        expect(mockRes.status).toHaveBeenCalledWith(201);
      });
    });

    describe("removeContactEntityLink", () => {
      it("should remove an entity link from a contact", async () => {
        mockReq.params = { contactId: "contact-1", linkId: "link-1" };
        contactService.removeEntityLink.mockResolvedValue(mockContact);

        await removeContactEntityLink(mockReq, mockRes, mockNext);

        expect(contactService.removeEntityLink).toHaveBeenCalledWith(
          "contact-1",
          "link-1"
        );
        expect(mockRes.status).toHaveBeenCalledWith(200);
      });
    });
  });

  describe("Guardian Link Controllers", () => {
    describe("addContactGuardianLink", () => {
      it("should add a guardian link to a contact", async () => {
        mockReq.params = { contactId: "contact-1" };
        mockReq.body = { guardian_contact_id: "contact-2", relationship: "PARENT" };
        contactService.addGuardianLink.mockResolvedValue(mockContact);

        await addContactGuardianLink(mockReq, mockRes, mockNext);

        expect(contactService.addGuardianLink).toHaveBeenCalledWith(
          "contact-1",
          mockReq.body
        );
        expect(mockRes.status).toHaveBeenCalledWith(201);
      });
    });

    describe("removeContactGuardianLink", () => {
      it("should remove a guardian link from a contact", async () => {
        mockReq.params = { contactId: "contact-1", linkId: "link-1" };
        contactService.removeGuardianLink.mockResolvedValue(mockContact);

        await removeContactGuardianLink(mockReq, mockRes, mockNext);

        expect(contactService.removeGuardianLink).toHaveBeenCalledWith(
          "contact-1",
          "link-1"
        );
        expect(mockRes.status).toHaveBeenCalledWith(200);
      });
    });
  });

  describe("Tag Controllers", () => {
    describe("getContactTags", () => {
      it("should return all tags with filters", async () => {
        mockReq.query = { search: "VIP", branch_id: "branch-1" };
        contactTagService.getAllTags.mockResolvedValue([mockTag]);

        await getContactTags(mockReq, mockRes, mockNext);

        expect(contactTagService.getAllTags).toHaveBeenCalledWith({
          search: "VIP",
          branch_id: "branch-1",
          include_deleted: false,
        });
        expect(mockRes.status).toHaveBeenCalledWith(200);
      });
    });

    describe("getContactTagById", () => {
      it("should return a single tag by ID", async () => {
        mockReq.params = { id: "tag-1" };
        contactTagService.getTag.mockResolvedValue(mockTag);

        await getContactTagById(mockReq, mockRes, mockNext);

        expect(contactTagService.getTag).toHaveBeenCalledWith("tag-1");
        expect(mockRes.status).toHaveBeenCalledWith(200);
      });
    });

    describe("createNewTag", () => {
      it("should create a new tag", async () => {
        mockReq.body = { name: "New Tag", color: "#00FF00" };
        const createdTag = { id: "tag-2", ...mockReq.body };
        contactTagService.createTag.mockResolvedValue(createdTag);

        await createNewTag(mockReq, mockRes, mockNext);

        expect(contactTagService.createTag).toHaveBeenCalledWith(mockReq.body);
        expect(mockRes.status).toHaveBeenCalledWith(201);
      });
    });

    describe("updateExistingTag", () => {
      it("should update an existing tag", async () => {
        mockReq.params = { id: "tag-1" };
        mockReq.body = { name: "Updated Tag" };
        const updatedTag = { ...mockTag, name: "Updated Tag" };
        contactTagService.updateTag.mockResolvedValue(updatedTag);

        await updateExistingTag(mockReq, mockRes, mockNext);

        expect(contactTagService.updateTag).toHaveBeenCalledWith(
          "tag-1",
          mockReq.body
        );
        expect(mockRes.status).toHaveBeenCalledWith(200);
      });
    });

    describe("deleteSingleTag", () => {
      it("should delete a single tag", async () => {
        mockReq.params = { id: "tag-1" };
        contactTagService.deleteTag.mockResolvedValue(true);

        await deleteSingleTag(mockReq, mockRes, mockNext);

        expect(contactTagService.deleteTag).toHaveBeenCalledWith("tag-1");
        expect(mockRes.status).toHaveBeenCalledWith(200);
      });
    });

    describe("deleteTagsBulk", () => {
      it("should delete multiple tags", async () => {
        mockReq.body = { ids: ["tag-1", "tag-2"] };
        contactTagService.deleteTags.mockResolvedValue({ count: 2 });

        await deleteTagsBulk(mockReq, mockRes, mockNext);

        expect(contactTagService.deleteTags).toHaveBeenCalledWith([
          "tag-1",
          "tag-2",
        ]);
        expect(mockRes.json).toHaveBeenCalledWith({
          success: true,
          message: "2 tag(s) deleted successfully",
          data: { deletedCount: 2 },
        });
      });
    });

    describe("setContactTagsHandler", () => {
      it("should set tags for a contact", async () => {
        mockReq.params = { contactId: "contact-1" };
        mockReq.body = { tag_ids: ["tag-1", "tag-2"] };
        contactTagService.setContactTags.mockResolvedValue(true);
        contactService.getContact.mockResolvedValue({
          ...mockContact,
          tags: [mockTag],
        });

        await setContactTagsHandler(mockReq, mockRes, mockNext);

        expect(contactTagService.setContactTags).toHaveBeenCalledWith(
          "contact-1",
          ["tag-1", "tag-2"]
        );
        expect(mockRes.status).toHaveBeenCalledWith(200);
      });
    });

    describe("createPredefinedTagsHandler", () => {
      it("should create predefined tags for a branch", async () => {
        mockReq.body = { branch_id: "branch-1" };
        const predefinedTags = [
          { id: "tag-1", name: "VIP" },
          { id: "tag-2", name: "Priority" },
        ];
        contactTagService.createPredefinedTags.mockResolvedValue(predefinedTags);

        await createPredefinedTagsHandler(mockReq, mockRes, mockNext);

        expect(contactTagService.createPredefinedTags).toHaveBeenCalledWith(
          "branch-1"
        );
        expect(mockRes.status).toHaveBeenCalledWith(201);
        expect(mockRes.json).toHaveBeenCalledWith({
          success: true,
          message: "2 predefined tag(s) created",
          data: predefinedTags,
        });
      });
    });
  });

  describe("getContactCustomers", () => {
    it("should return customers linked to a contact", async () => {
      mockReq.params = { contactId: "contact-1" };
      const mockCustomers = [
        { id: "customer-1", name: "Customer One" },
        { id: "customer-2", name: "Customer Two" },
      ];
      customerService.getCustomersForContactService.mockResolvedValue(
        mockCustomers
      );

      await getContactCustomers(mockReq, mockRes, mockNext);

      expect(
        customerService.getCustomersForContactService
      ).toHaveBeenCalledWith("contact-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockCustomers,
      });
    });
  });
});
