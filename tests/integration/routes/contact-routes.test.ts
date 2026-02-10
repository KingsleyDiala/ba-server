import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit to prevent console errors
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock contact controller
jest.unstable_mockModule("../../../src/controllers/contact-controller.js", () => ({
  __esModule: true,
  getContacts: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getContacts" })
  ),
  getContactById: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "getContactById" })
  ),
  createNewContact: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, data: {}, controller: "createNewContact" })
  ),
  updateExistingContact: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "updateExistingContact" })
  ),
  deleteContactsBulk: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Deleted", controller: "deleteContactsBulk" })
  ),
  deleteSingleContact: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Deleted", controller: "deleteSingleContact" })
  ),
  toggleContactFavorite: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "toggleContactFavorite" })
  ),
  checkContactDuplicates: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "checkContactDuplicates" })
  ),
  getContactStatistics: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "getContactStatistics" })
  ),
  addContactEntityLink: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, data: {}, controller: "addContactEntityLink" })
  ),
  removeContactEntityLink: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Removed", controller: "removeContactEntityLink" })
  ),
  addContactGuardianLink: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, data: {}, controller: "addContactGuardianLink" })
  ),
  removeContactGuardianLink: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Removed", controller: "removeContactGuardianLink" })
  ),
  getContactTags: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getContactTags" })
  ),
  getContactTagById: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "getContactTagById" })
  ),
  createNewTag: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, data: {}, controller: "createNewTag" })
  ),
  updateExistingTag: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "updateExistingTag" })
  ),
  deleteSingleTag: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Deleted", controller: "deleteSingleTag" })
  ),
  deleteTagsBulk: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, message: "Deleted", controller: "deleteTagsBulk" })
  ),
  setContactTagsHandler: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "setContactTagsHandler" })
  ),
  createPredefinedTagsHandler: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, data: [], controller: "createPredefinedTagsHandler" })
  ),
  getContactCustomers: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getContactCustomers" })
  ),
}));

// Mock middleware - simplified to just pass through
jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-1", branch_id: "branch-1" };
    next();
  }),
  authorizeAccountPermissions: jest.fn((permission: string) => (req: any, res: any, next: any) => {
    req.permissions = [permission];
    next();
  }),
}));

// Mock contact validators - pass through
jest.unstable_mockModule("../../../src/middleware/validators/contact-validators.js", () => ({
  __esModule: true,
  validateCreateContact: jest.fn((req: any, res: any, next: any) => next()),
  validateUpdateContact: jest.fn((req: any, res: any, next: any) => next()),
  validateContactListQuery: jest.fn((req: any, res: any, next: any) => next()),
  validateBulkDelete: jest.fn((req: any, res: any, next: any) => next()),
  validateDuplicateCheck: jest.fn((req: any, res: any, next: any) => next()),
  validateEntityLink: jest.fn((req: any, res: any, next: any) => next()),
  validateGuardianLink: jest.fn((req: any, res: any, next: any) => next()),
  validateCreateTag: jest.fn((req: any, res: any, next: any) => next()),
  validateUpdateTag: jest.fn((req: any, res: any, next: any) => next()),
  validateTagListQuery: jest.fn((req: any, res: any, next: any) => next()),
  validateSetTags: jest.fn((req: any, res: any, next: any) => next()),
  validateIdParam: jest.fn((req: any, res: any, next: any) => next()),
  validateContactIdParam: jest.fn((req: any, res: any, next: any) => next()),
  validateLinkIdParam: jest.fn((req: any, res: any, next: any) => next()),
}));

// Import mocked controller
const contactController = (await import("../../../src/controllers/contact-controller.js")) as any;
const authMiddleware = (await import("../../../src/middleware/account-auth-middleware.js")) as any;

// Import the router
const contactRouter = await import("../../../src/routes/contact-routes.js");

describe("Contact Routes Structure Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/v1/contacts", contactRouter.default);
  });

  // ===================================    CONTACT CRUD ROUTES    ======================================
  describe("Contact CRUD Routes", () => {
    it("should route GET /api/v1/contacts to getContacts controller", async () => {
      const response = await request(app).get("/api/v1/contacts").expect(200);

      expect(response.body.controller).toBe("getContacts");
      expect(contactController.getContacts).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/contacts to createNewContact controller", async () => {
      const response = await request(app)
        .post("/api/v1/contacts")
        .send({ first_name: "John", last_name: "Doe" })
        .expect(201);

      expect(response.body.controller).toBe("createNewContact");
      expect(contactController.createNewContact).toHaveBeenCalledTimes(1);
    });

    it("should route GET /api/v1/contacts/:id to getContactById controller", async () => {
      const response = await request(app).get("/api/v1/contacts/contact-123").expect(200);

      expect(response.body.controller).toBe("getContactById");
      expect(contactController.getContactById).toHaveBeenCalledTimes(1);

      const call = contactController.getContactById.mock.calls[0];
      expect(call[0].params.id).toBe("contact-123");
    });

    it("should route PATCH /api/v1/contacts/:id to updateExistingContact controller", async () => {
      const response = await request(app)
        .patch("/api/v1/contacts/contact-123")
        .send({ first_name: "Jane" })
        .expect(200);

      expect(response.body.controller).toBe("updateExistingContact");
      expect(contactController.updateExistingContact).toHaveBeenCalledTimes(1);
    });

    it("should route DELETE /api/v1/contacts/:id to deleteSingleContact controller", async () => {
      const response = await request(app).delete("/api/v1/contacts/contact-123").expect(200);

      expect(response.body.controller).toBe("deleteSingleContact");
      expect(contactController.deleteSingleContact).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/contacts/bulk-delete to deleteContactsBulk controller", async () => {
      const response = await request(app)
        .post("/api/v1/contacts/bulk-delete")
        .send({ ids: ["c1", "c2"] })
        .expect(200);

      expect(response.body.controller).toBe("deleteContactsBulk");
      expect(contactController.deleteContactsBulk).toHaveBeenCalledTimes(1);
    });
  });

  // ===================================    CONTACT SPECIAL ROUTES    ======================================
  describe("Contact Special Routes", () => {
    it("should route GET /api/v1/contacts/stats to getContactStatistics controller", async () => {
      const response = await request(app).get("/api/v1/contacts/stats").expect(200);

      expect(response.body.controller).toBe("getContactStatistics");
      expect(contactController.getContactStatistics).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/contacts/check-duplicates to checkContactDuplicates controller", async () => {
      const response = await request(app)
        .post("/api/v1/contacts/check-duplicates")
        .send({ first_name: "John", last_name: "Doe" })
        .expect(200);

      expect(response.body.controller).toBe("checkContactDuplicates");
      expect(contactController.checkContactDuplicates).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/contacts/:id/favorite to toggleContactFavorite controller", async () => {
      const response = await request(app).post("/api/v1/contacts/contact-123/favorite").expect(200);

      expect(response.body.controller).toBe("toggleContactFavorite");
      expect(contactController.toggleContactFavorite).toHaveBeenCalledTimes(1);
    });
  });

  // ===================================    ENTITY LINK ROUTES    ======================================
  describe("Entity Link Routes", () => {
    it("should route POST /api/v1/contacts/:contactId/links to addContactEntityLink controller", async () => {
      const response = await request(app)
        .post("/api/v1/contacts/contact-123/links")
        .send({ entity_type: "STUDENT", entity_id: "s1" })
        .expect(201);

      expect(response.body.controller).toBe("addContactEntityLink");
      expect(contactController.addContactEntityLink).toHaveBeenCalledTimes(1);

      const call = contactController.addContactEntityLink.mock.calls[0];
      expect(call[0].params.contactId).toBe("contact-123");
    });

    it("should route DELETE /api/v1/contacts/:contactId/links/:linkId to removeContactEntityLink controller", async () => {
      const response = await request(app)
        .delete("/api/v1/contacts/contact-123/links/link-456")
        .expect(200);

      expect(response.body.controller).toBe("removeContactEntityLink");
      expect(contactController.removeContactEntityLink).toHaveBeenCalledTimes(1);

      const call = contactController.removeContactEntityLink.mock.calls[0];
      expect(call[0].params.contactId).toBe("contact-123");
      expect(call[0].params.linkId).toBe("link-456");
    });
  });

  // ===================================    GUARDIAN LINK ROUTES    ======================================
  describe("Guardian Link Routes", () => {
    it("should route POST /api/v1/contacts/:contactId/guardians to addContactGuardianLink controller", async () => {
      const response = await request(app)
        .post("/api/v1/contacts/contact-123/guardians")
        .send({ student_id: "s1", relationship_type: "PARENT" })
        .expect(201);

      expect(response.body.controller).toBe("addContactGuardianLink");
      expect(contactController.addContactGuardianLink).toHaveBeenCalledTimes(1);
    });

    it("should route DELETE /api/v1/contacts/:contactId/guardians/:linkId to removeContactGuardianLink controller", async () => {
      const response = await request(app)
        .delete("/api/v1/contacts/contact-123/guardians/glink-456")
        .expect(200);

      expect(response.body.controller).toBe("removeContactGuardianLink");
      expect(contactController.removeContactGuardianLink).toHaveBeenCalledTimes(1);
    });
  });

  // ===================================    TAG ASSIGNMENT ROUTES    ======================================
  describe("Tag Assignment Routes", () => {
    it("should route PUT /api/v1/contacts/:contactId/tags to setContactTagsHandler controller", async () => {
      const response = await request(app)
        .put("/api/v1/contacts/contact-123/tags")
        .send({ tagIds: ["t1", "t2"] })
        .expect(200);

      expect(response.body.controller).toBe("setContactTagsHandler");
      expect(contactController.setContactTagsHandler).toHaveBeenCalledTimes(1);
    });
  });

  // ===================================    TAG MANAGEMENT ROUTES    ======================================
  describe("Tag Management Routes", () => {
    it("should route GET /api/v1/contacts/tags/all to getContactTags controller", async () => {
      const response = await request(app).get("/api/v1/contacts/tags/all").expect(200);

      expect(response.body.controller).toBe("getContactTags");
      expect(contactController.getContactTags).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/contacts/tags to createNewTag controller", async () => {
      const response = await request(app)
        .post("/api/v1/contacts/tags")
        .send({ name: "VIP", color: "#FF0000" })
        .expect(201);

      expect(response.body.controller).toBe("createNewTag");
      expect(contactController.createNewTag).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/contacts/tags/predefined to createPredefinedTagsHandler controller", async () => {
      const response = await request(app).post("/api/v1/contacts/tags/predefined").expect(201);

      expect(response.body.controller).toBe("createPredefinedTagsHandler");
      expect(contactController.createPredefinedTagsHandler).toHaveBeenCalledTimes(1);
    });

    it("should route POST /api/v1/contacts/tags/bulk-delete to deleteTagsBulk controller", async () => {
      const response = await request(app)
        .post("/api/v1/contacts/tags/bulk-delete")
        .send({ ids: ["t1", "t2"] })
        .expect(200);

      expect(response.body.controller).toBe("deleteTagsBulk");
      expect(contactController.deleteTagsBulk).toHaveBeenCalledTimes(1);
    });

    it("should route GET /api/v1/contacts/tags/:id to getContactTagById controller", async () => {
      const response = await request(app).get("/api/v1/contacts/tags/tag-123").expect(200);

      expect(response.body.controller).toBe("getContactTagById");
      expect(contactController.getContactTagById).toHaveBeenCalledTimes(1);
    });

    it("should route PATCH /api/v1/contacts/tags/:id to updateExistingTag controller", async () => {
      const response = await request(app)
        .patch("/api/v1/contacts/tags/tag-123")
        .send({ name: "Premium" })
        .expect(200);

      expect(response.body.controller).toBe("updateExistingTag");
      expect(contactController.updateExistingTag).toHaveBeenCalledTimes(1);
    });

    it("should route DELETE /api/v1/contacts/tags/:id to deleteSingleTag controller", async () => {
      const response = await request(app).delete("/api/v1/contacts/tags/tag-123").expect(200);

      expect(response.body.controller).toBe("deleteSingleTag");
      expect(contactController.deleteSingleTag).toHaveBeenCalledTimes(1);
    });
  });

  // ===================================    MIDDLEWARE APPLICATION    ======================================
  describe("Middleware Application", () => {
    it("should apply authentication middleware to all routes", async () => {
      jest.clearAllMocks();

      await request(app).get("/api/v1/contacts");
      await request(app).post("/api/v1/contacts").send({});
      await request(app).get("/api/v1/contacts/contact-123");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(3);
    });

    it("should apply correct authorization permissions", async () => {
      jest.clearAllMocks();

      // READ permission
      await request(app).get("/api/v1/contacts");
      let call = contactController.getContacts.mock.calls[0];
      expect(call[0].permissions).toEqual(["READ_CONTACTS"]);

      // CREATE permission
      await request(app).post("/api/v1/contacts").send({});
      call = contactController.createNewContact.mock.calls[0];
      expect(call[0].permissions).toEqual(["CREATE_CONTACTS"]);

      // UPDATE permission
      await request(app).patch("/api/v1/contacts/c1").send({});
      call = contactController.updateExistingContact.mock.calls[0];
      expect(call[0].permissions).toEqual(["UPDATE_CONTACTS"]);

      // DELETE permission
      await request(app).delete("/api/v1/contacts/c1");
      call = contactController.deleteSingleContact.mock.calls[0];
      expect(call[0].permissions).toEqual(["DELETE_CONTACTS"]);
    });

    it("should apply MANAGE_CONTACTS permission for predefined tags", async () => {
      jest.clearAllMocks();

      await request(app).post("/api/v1/contacts/tags/predefined");

      const call = contactController.createPredefinedTagsHandler.mock.calls[0];
      expect(call[0].permissions).toEqual(["MANAGE_CONTACTS"]);
    });
  });

  // ===================================    REQUEST DATA FLOW    ======================================
  describe("Request Data Flow", () => {
    it("should pass request body to controller", async () => {
      const contactData = {
        first_name: "John",
        last_name: "Doe",
        emails: [{ email: "john@example.com", label: "PRIMARY", is_primary: true }],
      };

      await request(app).post("/api/v1/contacts").send(contactData);

      const call = contactController.createNewContact.mock.calls[0];
      expect(call[0].body).toEqual(contactData);
    });

    it("should pass query parameters to controller", async () => {
      await request(app).get("/api/v1/contacts?page=2&limit=20&search=john");

      const call = contactController.getContacts.mock.calls[0];
      expect(call[0].query).toEqual({
        page: "2",
        limit: "20",
        search: "john",
      });
    });

    it("should pass account info from auth middleware", async () => {
      await request(app).get("/api/v1/contacts");

      const call = contactController.getContacts.mock.calls[0];
      expect(call[0].account).toEqual({ id: "account-1", branch_id: "branch-1" });
    });
  });

  // ===================================    HTTP METHODS    ======================================
  describe("HTTP Methods", () => {
    it("should accept correct HTTP methods for contacts", async () => {
      // GET list
      await request(app).get("/api/v1/contacts").expect(200);
      // POST create
      await request(app).post("/api/v1/contacts").send({}).expect(201);
      // GET single
      await request(app).get("/api/v1/contacts/c1").expect(200);
      // PATCH update
      await request(app).patch("/api/v1/contacts/c1").send({}).expect(200);
      // DELETE single
      await request(app).delete("/api/v1/contacts/c1").expect(200);
    });

    it("should accept correct HTTP methods for tags", async () => {
      // GET list
      await request(app).get("/api/v1/contacts/tags/all").expect(200);
      // POST create
      await request(app).post("/api/v1/contacts/tags").send({}).expect(201);
      // GET single
      await request(app).get("/api/v1/contacts/tags/t1").expect(200);
      // PATCH update
      await request(app).patch("/api/v1/contacts/tags/t1").send({}).expect(200);
      // DELETE single
      await request(app).delete("/api/v1/contacts/tags/t1").expect(200);
    });

    it("should reject invalid HTTP methods", async () => {
      // PUT not allowed for contacts list
      await request(app).put("/api/v1/contacts").expect(404);
    });
  });
});
