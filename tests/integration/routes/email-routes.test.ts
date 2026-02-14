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
  default: jest.fn((fn) => fn),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock email account controller
jest.unstable_mockModule("../../../src/controllers/email/email-account-controller.js", () => ({
  __esModule: true,
  getEmailAccounts: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getEmailAccounts" })
  ),
  getEmailAccountById: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "getEmailAccountById" })
  ),
  createNewEmailAccount: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, data: {}, controller: "createNewEmailAccount" })
  ),
  updateExistingEmailAccount: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "updateExistingEmailAccount" })
  ),
  deleteExistingEmailAccount: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "deleteExistingEmailAccount" })
  ),
  testEmailAccountConnection: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "testEmailAccountConnection" })
  ),
  testConnectionWithCredentials: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "testConnectionWithCredentials" })
  ),
  grantEmailAccountAccess: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, controller: "grantEmailAccountAccess" })
  ),
  revokeEmailAccountAccess: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "revokeEmailAccountAccess" })
  ),
  getEmailAccountAccessList: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getEmailAccountAccessList" })
  ),
  syncEmailAccount: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: { synced: 0 }, controller: "syncEmailAccount" })
  ),
  testImapConnection: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "testImapConnection" })
  ),
}));

// Mock email controller
jest.unstable_mockModule("../../../src/controllers/email/email-controller.js", () => ({
  __esModule: true,
  getEmails: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getEmails" })
  ),
  getEmailById: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "getEmailById" })
  ),
  updateExistingEmail: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "updateExistingEmail" })
  ),
  deleteExistingEmail: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "deleteExistingEmail" })
  ),
  bulkUpdateEmailsHandler: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "bulkUpdateEmailsHandler" })
  ),
  bulkDeleteEmailsHandler: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "bulkDeleteEmailsHandler" })
  ),
  searchEmailsHandler: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "searchEmailsHandler" })
  ),
  getEmailStatsHandler: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "getEmailStatsHandler" })
  ),
}));

// Mock email label controller
jest.unstable_mockModule("../../../src/controllers/email/email-label-controller.js", () => ({
  __esModule: true,
  getLabels: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getLabels" })
  ),
  getLabelById: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "getLabelById" })
  ),
  createNewLabel: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, data: {}, controller: "createNewLabel" })
  ),
  updateExistingLabel: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "updateExistingLabel" })
  ),
  deleteExistingLabel: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "deleteExistingLabel" })
  ),
  bulkDeleteLabels: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "bulkDeleteLabels" })
  ),
  assignLabels: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "assignLabels" })
  ),
  removeLabels: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "removeLabels" })
  ),
  setLabels: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "setLabels" })
  ),
  getEmailsWithLabel: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getEmailsWithLabel" })
  ),
}));

// Mock email template controller
jest.unstable_mockModule("../../../src/controllers/email/email-template-controller.js", () => ({
  __esModule: true,
  getTemplates: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getTemplates" })
  ),
  getTemplateById: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "getTemplateById" })
  ),
  createNewTemplate: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, data: {}, controller: "createNewTemplate" })
  ),
  updateExistingTemplate: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: {}, controller: "updateExistingTemplate" })
  ),
  deleteExistingTemplate: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "deleteExistingTemplate" })
  ),
  bulkDeleteTemplates: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, controller: "bulkDeleteTemplates" })
  ),
  getCategories: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getCategories" })
  ),
  getTemplatesInCategory: jest.fn((req: any, res: any) =>
    res.status(200).json({ success: true, data: [], controller: "getTemplatesInCategory" })
  ),
  duplicateExistingTemplate: jest.fn((req: any, res: any) =>
    res.status(201).json({ success: true, data: {}, controller: "duplicateExistingTemplate" })
  ),
}));

// Mock authentication middleware
jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-1" };
    next();
  }),
  authorizeAccountPermissions: jest.fn(
    (permission: string) => (req: any, res: any, next: any) => {
      req.permissions = [permission];
      next();
    }
  ),
}));

// Import mocked controllers
const emailAccountController = (await import(
  "../../../src/controllers/email/email-account-controller.js"
)) as any;
const emailController = (await import(
  "../../../src/controllers/email/email-controller.js"
)) as any;
const labelController = (await import(
  "../../../src/controllers/email/email-label-controller.js"
)) as any;
const templateController = (await import(
  "../../../src/controllers/email/email-template-controller.js"
)) as any;
const authMiddleware = (await import(
  "../../../src/middleware/account-auth-middleware.js"
)) as any;

// Import the router
const emailRouter = await import("../../../src/routes/email-routes.js");

describe("Email Routes Integration Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/v1/email", emailRouter.default);
  });

  // =============================================================================
  // Email Account Routes
  // =============================================================================

  describe("Email Account Routes", () => {
    describe("GET /api/v1/email/accounts", () => {
      it("should route to getEmailAccounts controller", async () => {
        const response = await request(app).get("/api/v1/email/accounts").expect(200);

        expect(response.body.controller).toBe("getEmailAccounts");
        expect(emailAccountController.getEmailAccounts).toHaveBeenCalledTimes(1);
      });

      it("should apply authentication middleware", async () => {
        await request(app).get("/api/v1/email/accounts");

        expect(authMiddleware.authenticateAccount).toHaveBeenCalled();
      });

      it("should pass account with permissions to controller", async () => {
        await request(app).get("/api/v1/email/accounts");

        const call = emailAccountController.getEmailAccounts.mock.calls[0];
        expect(call[0].permissions).toBeDefined();
      });
    });

    describe("POST /api/v1/email/accounts", () => {
      it("should route to createNewEmailAccount controller", async () => {
        const response = await request(app)
          .post("/api/v1/email/accounts")
          .send({})
          .expect(201);

        expect(response.body.controller).toBe("createNewEmailAccount");
      });
    });

    describe("GET /api/v1/email/accounts/:id", () => {
      it("should route to getEmailAccountById controller", async () => {
        const response = await request(app)
          .get("/api/v1/email/accounts/account-1")
          .expect(200);

        expect(response.body.controller).toBe("getEmailAccountById");
        expect(emailAccountController.getEmailAccountById.mock.calls[0][0].params.id).toBe(
          "account-1"
        );
      });
    });

    describe("PATCH /api/v1/email/accounts/:id", () => {
      it("should route to updateExistingEmailAccount controller", async () => {
        const response = await request(app)
          .patch("/api/v1/email/accounts/account-1")
          .send({ name: "Updated" })
          .expect(200);

        expect(response.body.controller).toBe("updateExistingEmailAccount");
      });
    });

    describe("DELETE /api/v1/email/accounts/:id", () => {
      it("should route to deleteExistingEmailAccount controller", async () => {
        const response = await request(app)
          .delete("/api/v1/email/accounts/account-1")
          .expect(200);

        expect(response.body.controller).toBe("deleteExistingEmailAccount");
      });
    });

    describe("POST /api/v1/email/accounts/:id/test", () => {
      it("should route to testEmailAccountConnection controller", async () => {
        const response = await request(app)
          .post("/api/v1/email/accounts/account-1/test")
          .expect(200);

        expect(response.body.controller).toBe("testEmailAccountConnection");
      });
    });

    describe("Access Control Routes", () => {
      it("GET /accounts/:id/access should route to getEmailAccountAccessList", async () => {
        const response = await request(app)
          .get("/api/v1/email/accounts/account-1/access")
          .expect(200);

        expect(response.body.controller).toBe("getEmailAccountAccessList");
      });

      it("POST /accounts/:id/access should route to grantEmailAccountAccess", async () => {
        const response = await request(app)
          .post("/api/v1/email/accounts/account-1/access")
          .send({ account_id: "user-1" })
          .expect(201);

        expect(response.body.controller).toBe("grantEmailAccountAccess");
      });

      it("DELETE /accounts/:id/access/:accountId should route to revokeEmailAccountAccess", async () => {
        const response = await request(app)
          .delete("/api/v1/email/accounts/account-1/access/user-1")
          .expect(200);

        expect(response.body.controller).toBe("revokeEmailAccountAccess");
      });
    });
  });

  // =============================================================================
  // Email Message Routes
  // =============================================================================

  describe("Email Message Routes", () => {
    describe("GET /api/v1/email/messages", () => {
      it("should route to getEmails controller", async () => {
        const response = await request(app).get("/api/v1/email/messages").expect(200);

        expect(response.body.controller).toBe("getEmails");
      });

      it("should pass permissions to controller", async () => {
        await request(app).get("/api/v1/email/messages");

        const call = emailController.getEmails.mock.calls[0];
        expect(call[0].permissions).toBeDefined();
      });
    });

    describe("GET /api/v1/email/messages/:id", () => {
      it("should route to getEmailById controller", async () => {
        const response = await request(app)
          .get("/api/v1/email/messages/email-1")
          .expect(200);

        expect(response.body.controller).toBe("getEmailById");
      });
    });

    describe("PATCH /api/v1/email/messages/:id", () => {
      it("should route to updateExistingEmail controller", async () => {
        const response = await request(app)
          .patch("/api/v1/email/messages/email-1")
          .send({ is_read: true })
          .expect(200);

        expect(response.body.controller).toBe("updateExistingEmail");
      });

      it("should pass permissions to controller", async () => {
        await request(app).patch("/api/v1/email/messages/email-1").send({});

        const call = emailController.updateExistingEmail.mock.calls[0];
        expect(call[0].permissions).toBeDefined();
      });
    });

    describe("DELETE /api/v1/email/messages/:id", () => {
      it("should route to deleteExistingEmail controller", async () => {
        const response = await request(app)
          .delete("/api/v1/email/messages/email-1")
          .expect(200);

        expect(response.body.controller).toBe("deleteExistingEmail");
      });
    });

    describe("POST /api/v1/email/messages/bulk-update", () => {
      it("should route to bulkUpdateEmailsHandler controller", async () => {
        const response = await request(app)
          .post("/api/v1/email/messages/bulk-update")
          .send({ ids: ["email-1"], is_read: true })
          .expect(200);

        expect(response.body.controller).toBe("bulkUpdateEmailsHandler");
      });
    });

    describe("POST /api/v1/email/messages/bulk-delete", () => {
      it("should route to bulkDeleteEmailsHandler controller", async () => {
        const response = await request(app)
          .post("/api/v1/email/messages/bulk-delete")
          .send({ ids: ["email-1"] })
          .expect(200);

        expect(response.body.controller).toBe("bulkDeleteEmailsHandler");
      });
    });

    describe("Label Assignment on Messages", () => {
      it("POST /messages/:id/labels should route to setLabels", async () => {
        const response = await request(app)
          .post("/api/v1/email/messages/email-1/labels")
          .send({ label_ids: ["label-1"] })
          .expect(200);

        expect(response.body.controller).toBe("setLabels");
      });

      it("PUT /messages/:id/labels should route to assignLabels", async () => {
        const response = await request(app)
          .put("/api/v1/email/messages/email-1/labels")
          .send({ label_ids: ["label-1"] })
          .expect(200);

        expect(response.body.controller).toBe("assignLabels");
      });

      it("DELETE /messages/:id/labels should route to removeLabels", async () => {
        const response = await request(app)
          .delete("/api/v1/email/messages/email-1/labels")
          .send({ label_ids: ["label-1"] })
          .expect(200);

        expect(response.body.controller).toBe("removeLabels");
      });
    });
  });

  // =============================================================================
  // Email Search and Stats Routes
  // =============================================================================

  describe("Email Search and Stats Routes", () => {
    describe("GET /api/v1/email/search", () => {
      it("should route to searchEmailsHandler controller", async () => {
        const response = await request(app)
          .get("/api/v1/email/search?q=test")
          .expect(200);

        expect(response.body.controller).toBe("searchEmailsHandler");
      });
    });

    describe("GET /api/v1/email/stats", () => {
      it("should route to getEmailStatsHandler controller", async () => {
        const response = await request(app)
          .get("/api/v1/email/stats?email_account_id=account-1")
          .expect(200);

        expect(response.body.controller).toBe("getEmailStatsHandler");
      });
    });
  });

  // =============================================================================
  // Email Label Routes
  // =============================================================================

  describe("Email Label Routes", () => {
    describe("GET /api/v1/email/labels", () => {
      it("should route to getLabels controller", async () => {
        const response = await request(app).get("/api/v1/email/labels").expect(200);

        expect(response.body.controller).toBe("getLabels");
      });
    });

    describe("POST /api/v1/email/labels", () => {
      it("should route to createNewLabel controller", async () => {
        const response = await request(app)
          .post("/api/v1/email/labels")
          .send({ name: "Test", color: "#FF0000" })
          .expect(201);

        expect(response.body.controller).toBe("createNewLabel");
      });

      it("should pass permissions to controller", async () => {
        await request(app).post("/api/v1/email/labels").send({});

        const call = labelController.createNewLabel.mock.calls[0];
        expect(call[0].permissions).toBeDefined();
      });
    });

    describe("GET /api/v1/email/labels/:id", () => {
      it("should route to getLabelById controller", async () => {
        const response = await request(app)
          .get("/api/v1/email/labels/label-1")
          .expect(200);

        expect(response.body.controller).toBe("getLabelById");
      });
    });

    describe("PATCH /api/v1/email/labels/:id", () => {
      it("should route to updateExistingLabel controller", async () => {
        const response = await request(app)
          .patch("/api/v1/email/labels/label-1")
          .send({ name: "Updated" })
          .expect(200);

        expect(response.body.controller).toBe("updateExistingLabel");
      });
    });

    describe("DELETE /api/v1/email/labels/:id", () => {
      it("should route to deleteExistingLabel controller", async () => {
        const response = await request(app)
          .delete("/api/v1/email/labels/label-1")
          .expect(200);

        expect(response.body.controller).toBe("deleteExistingLabel");
      });
    });

    describe("POST /api/v1/email/labels/bulk-delete", () => {
      it("should route to bulkDeleteLabels controller", async () => {
        const response = await request(app)
          .post("/api/v1/email/labels/bulk-delete")
          .send({ ids: ["label-1"] })
          .expect(200);

        expect(response.body.controller).toBe("bulkDeleteLabels");
      });
    });

    describe("GET /api/v1/email/labels/:id/emails", () => {
      it("should route to getEmailsWithLabel controller", async () => {
        const response = await request(app)
          .get("/api/v1/email/labels/label-1/emails")
          .expect(200);

        expect(response.body.controller).toBe("getEmailsWithLabel");
      });
    });
  });

  // =============================================================================
  // Email Template Routes
  // =============================================================================

  describe("Email Template Routes", () => {
    describe("GET /api/v1/email/templates", () => {
      it("should route to getTemplates controller", async () => {
        const response = await request(app).get("/api/v1/email/templates").expect(200);

        expect(response.body.controller).toBe("getTemplates");
      });

      it("should pass permissions to controller", async () => {
        await request(app).get("/api/v1/email/templates");

        const call = templateController.getTemplates.mock.calls[0];
        expect(call[0].permissions).toBeDefined();
      });
    });

    describe("POST /api/v1/email/templates", () => {
      it("should route to createNewTemplate controller", async () => {
        const response = await request(app)
          .post("/api/v1/email/templates")
          .send({ name: "Test", category: "test", body_html: "<p>Test</p>" })
          .expect(201);

        expect(response.body.controller).toBe("createNewTemplate");
      });

      it("should pass permissions to controller", async () => {
        await request(app).post("/api/v1/email/templates").send({});

        const call = templateController.createNewTemplate.mock.calls[0];
        expect(call[0].permissions).toBeDefined();
      });
    });

    describe("GET /api/v1/email/templates/categories", () => {
      it("should route to getCategories controller", async () => {
        const response = await request(app)
          .get("/api/v1/email/templates/categories")
          .expect(200);

        expect(response.body.controller).toBe("getCategories");
      });
    });

    describe("GET /api/v1/email/templates/category/:category", () => {
      it("should route to getTemplatesInCategory controller", async () => {
        const response = await request(app)
          .get("/api/v1/email/templates/category/billing")
          .expect(200);

        expect(response.body.controller).toBe("getTemplatesInCategory");
        expect(
          templateController.getTemplatesInCategory.mock.calls[0][0].params.category
        ).toBe("billing");
      });
    });

    describe("GET /api/v1/email/templates/:id", () => {
      it("should route to getTemplateById controller", async () => {
        const response = await request(app)
          .get("/api/v1/email/templates/template-1")
          .expect(200);

        expect(response.body.controller).toBe("getTemplateById");
      });
    });

    describe("PATCH /api/v1/email/templates/:id", () => {
      it("should route to updateExistingTemplate controller", async () => {
        const response = await request(app)
          .patch("/api/v1/email/templates/template-1")
          .send({ name: "Updated" })
          .expect(200);

        expect(response.body.controller).toBe("updateExistingTemplate");
      });
    });

    describe("DELETE /api/v1/email/templates/:id", () => {
      it("should route to deleteExistingTemplate controller", async () => {
        const response = await request(app)
          .delete("/api/v1/email/templates/template-1")
          .expect(200);

        expect(response.body.controller).toBe("deleteExistingTemplate");
      });
    });

    describe("POST /api/v1/email/templates/:id/duplicate", () => {
      it("should route to duplicateExistingTemplate controller", async () => {
        const response = await request(app)
          .post("/api/v1/email/templates/template-1/duplicate")
          .send({})
          .expect(201);

        expect(response.body.controller).toBe("duplicateExistingTemplate");
      });
    });

    describe("POST /api/v1/email/templates/bulk-delete", () => {
      it("should route to bulkDeleteTemplates controller", async () => {
        const response = await request(app)
          .post("/api/v1/email/templates/bulk-delete")
          .send({ ids: ["template-1"] })
          .expect(200);

        expect(response.body.controller).toBe("bulkDeleteTemplates");
      });
    });
  });

  // =============================================================================
  // Middleware Application Tests
  // =============================================================================

  describe("Middleware Application", () => {
    it("should apply authentication to all routes", async () => {
      jest.clearAllMocks();

      await request(app).get("/api/v1/email/accounts");
      await request(app).get("/api/v1/email/messages");
      await request(app).get("/api/v1/email/labels");
      await request(app).get("/api/v1/email/templates");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(4);
    });

    it("should pass account info to controllers", async () => {
      await request(app).get("/api/v1/email/accounts");

      const call = emailAccountController.getEmailAccounts.mock.calls[0];
      expect(call[0].account).toEqual({ id: "account-1" });
    });
  });
});
