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

// Mock cost estimate controller
jest.unstable_mockModule("../../../src/controllers/cost-estimate-controller.js", () => ({
  __esModule: true,
  getCostEstimates: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Cost estimates retrieved",
      data: [],
      pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
      controller: "getCostEstimates",
    })
  ),
  getCostEstimateById: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Cost estimate retrieved",
      data: { id: req.params.id },
      controller: "getCostEstimateById",
    })
  ),
  createNewCostEstimate: jest.fn((req: any, res: any) =>
    res.status(201).json({
      success: true,
      message: "Cost estimate created",
      data: { id: "new-ce-1", ...req.body },
      controller: "createNewCostEstimate",
    })
  ),
  updateExistingCostEstimate: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Cost estimate updated",
      data: { id: req.params.id, ...req.body },
      controller: "updateExistingCostEstimate",
    })
  ),
  deleteCostEstimateById: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Cost estimate deleted",
      controller: "deleteCostEstimateById",
    })
  ),
  generatePdf: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "PDF generated",
      data: { url: "https://example.com/pdf/ce.pdf", file_id: "file-1" },
      controller: "generatePdf",
    })
  ),
  getPdf: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "PDF retrieved",
      data: { url: "https://example.com/pdf/ce.pdf" },
      controller: "getPdf",
    })
  ),
  sendByEmail: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Email sent",
      controller: "sendByEmail",
    })
  ),
  getConversion: jest.fn((req: any, res: any) =>
    res.status(200).json({
      success: true,
      message: "Conversion data retrieved",
      data: { recipient_name: "John Doe" },
      controller: "getConversion",
    })
  ),
}));

// Mock middleware
jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "account-1", email: "test@example.com" };
    next();
  }),
  authorizeAccountPermissions: jest.fn((permission: string) => (req: any, res: any, next: any) => {
    req.permission = permission;
    next();
  }),
}));

// Mock validators
jest.unstable_mockModule(
  "../../../src/middleware/validators/fahrschule/cost-estimate-validation-middleware.js",
  () => ({
    __esModule: true,
    validateCreateCostEstimate: jest.fn((req: any, res: any, next: any) => next()),
    validateUpdateCostEstimate: jest.fn((req: any, res: any, next: any) => next()),
    validateSendEmail: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Import mocked modules
const costEstimateController = (await import(
  "../../../src/controllers/cost-estimate-controller.js"
)) as any;
const authMiddleware = (await import("../../../src/middleware/account-auth-middleware.js")) as any;
const validators = (await import(
  "../../../src/middleware/validators/fahrschule/cost-estimate-validation-middleware.js"
)) as any;

// Import the router
const costEstimateRoutes = await import("../../../src/routes/cost-estimate-routes.js");

describe("Cost Estimate Routes Integration Tests", () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/v1/cost-estimates", costEstimateRoutes.default);
  });

  describe("Route Structure and Controller Mapping", () => {
    describe("GET /api/v1/cost-estimates", () => {
      it("should route to getCostEstimates controller", async () => {
        const response = await request(app).get("/api/v1/cost-estimates").expect(200);

        expect(response.body.controller).toBe("getCostEstimates");
        expect(costEstimateController.getCostEstimates).toHaveBeenCalledTimes(1);
      });

      it("should pass query parameters correctly", async () => {
        await request(app)
          .get("/api/v1/cost-estimates?status=SENT&page=2&limit=10")
          .expect(200);

        const call = costEstimateController.getCostEstimates.mock.calls[0];
        expect(call[0].query.status).toBe("SENT");
        expect(call[0].query.page).toBe("2");
        expect(call[0].query.limit).toBe("10");
      });

      it("should pass search and date filters", async () => {
        await request(app)
          .get("/api/v1/cost-estimates?search=John&from_date=2024-01-01&to_date=2024-12-31")
          .expect(200);

        const call = costEstimateController.getCostEstimates.mock.calls[0];
        expect(call[0].query.search).toBe("John");
        expect(call[0].query.from_date).toBe("2024-01-01");
        expect(call[0].query.to_date).toBe("2024-12-31");
      });
    });

    describe("GET /api/v1/cost-estimates/:id", () => {
      it("should route to getCostEstimateById controller", async () => {
        const response = await request(app).get("/api/v1/cost-estimates/ce-123").expect(200);

        expect(response.body.controller).toBe("getCostEstimateById");
        expect(response.body.data.id).toBe("ce-123");
      });

      it("should pass id parameter correctly", async () => {
        await request(app).get("/api/v1/cost-estimates/ce-456").expect(200);

        const call = costEstimateController.getCostEstimateById.mock.calls[0];
        expect(call[0].params.id).toBe("ce-456");
      });
    });

    describe("POST /api/v1/cost-estimates", () => {
      it("should route to createNewCostEstimate controller", async () => {
        const createData = {
          recipient_name: "John Doe",
          recipient_email: "john@example.com",
        };

        const response = await request(app)
          .post("/api/v1/cost-estimates")
          .send(createData)
          .expect(201);

        expect(response.body.controller).toBe("createNewCostEstimate");
        expect(costEstimateController.createNewCostEstimate).toHaveBeenCalledTimes(1);
      });

      it("should pass request body correctly", async () => {
        const createData = {
          recipient_name: "Jane Doe",
          recipient_email: "jane@example.com",
          items: [{ description: "Lesson", quantity: 1, unit_price: 50 }],
        };

        await request(app).post("/api/v1/cost-estimates").send(createData).expect(201);

        const call = costEstimateController.createNewCostEstimate.mock.calls[0];
        expect(call[0].body).toEqual(createData);
      });
    });

    describe("PATCH /api/v1/cost-estimates/:id", () => {
      it("should route to updateExistingCostEstimate controller", async () => {
        const updateData = { status: "SENT" };

        const response = await request(app)
          .patch("/api/v1/cost-estimates/ce-123")
          .send(updateData)
          .expect(200);

        expect(response.body.controller).toBe("updateExistingCostEstimate");
        expect(response.body.data.id).toBe("ce-123");
      });

      it("should pass id and body correctly", async () => {
        const updateData = { recipient_name: "Updated Name", status: "ACCEPTED" };

        await request(app)
          .patch("/api/v1/cost-estimates/ce-789")
          .send(updateData)
          .expect(200);

        const call = costEstimateController.updateExistingCostEstimate.mock.calls[0];
        expect(call[0].params.id).toBe("ce-789");
        expect(call[0].body).toEqual(updateData);
      });
    });

    describe("DELETE /api/v1/cost-estimates/:id", () => {
      it("should route to deleteCostEstimateById controller", async () => {
        const response = await request(app).delete("/api/v1/cost-estimates/ce-123").expect(200);

        expect(response.body.controller).toBe("deleteCostEstimateById");
        expect(costEstimateController.deleteCostEstimateById).toHaveBeenCalledTimes(1);
      });

      it("should pass id parameter correctly", async () => {
        await request(app).delete("/api/v1/cost-estimates/ce-delete").expect(200);

        const call = costEstimateController.deleteCostEstimateById.mock.calls[0];
        expect(call[0].params.id).toBe("ce-delete");
      });
    });

    describe("POST /api/v1/cost-estimates/:id/pdf", () => {
      it("should route to generatePdf controller", async () => {
        const response = await request(app)
          .post("/api/v1/cost-estimates/ce-123/pdf")
          .expect(200);

        expect(response.body.controller).toBe("generatePdf");
        expect(response.body.data.url).toBeDefined();
        expect(response.body.data.file_id).toBeDefined();
      });
    });

    describe("GET /api/v1/cost-estimates/:id/pdf", () => {
      it("should route to getPdf controller", async () => {
        const response = await request(app).get("/api/v1/cost-estimates/ce-123/pdf").expect(200);

        expect(response.body.controller).toBe("getPdf");
        expect(response.body.data.url).toBeDefined();
      });
    });

    describe("POST /api/v1/cost-estimates/:id/send", () => {
      it("should route to sendByEmail controller", async () => {
        const emailData = { email: "recipient@example.com", message: "Please review" };

        const response = await request(app)
          .post("/api/v1/cost-estimates/ce-123/send")
          .send(emailData)
          .expect(200);

        expect(response.body.controller).toBe("sendByEmail");
      });

      it("should pass email data correctly", async () => {
        const emailData = { email: "test@example.com", message: "Custom message" };

        await request(app)
          .post("/api/v1/cost-estimates/ce-456/send")
          .send(emailData)
          .expect(200);

        const call = costEstimateController.sendByEmail.mock.calls[0];
        expect(call[0].params.id).toBe("ce-456");
        expect(call[0].body).toEqual(emailData);
      });
    });

    describe("GET /api/v1/cost-estimates/:id/conversion", () => {
      it("should route to getConversion controller", async () => {
        const response = await request(app)
          .get("/api/v1/cost-estimates/ce-123/conversion")
          .expect(200);

        expect(response.body.controller).toBe("getConversion");
        expect(response.body.data.recipient_name).toBe("John Doe");
      });
    });
  });

  describe("Middleware Application", () => {
    it("should apply authentication to all routes", async () => {
      jest.clearAllMocks();

      await request(app).get("/api/v1/cost-estimates");
      await request(app).get("/api/v1/cost-estimates/ce-1");
      await request(app).post("/api/v1/cost-estimates").send({});
      await request(app).patch("/api/v1/cost-estimates/ce-1").send({});
      await request(app).delete("/api/v1/cost-estimates/ce-1");

      expect(authMiddleware.authenticateAccount).toHaveBeenCalledTimes(5);
    });

    it("should apply correct permissions to routes", async () => {
      // READ permission for GET routes - check by examining request passed to controller
      await request(app).get("/api/v1/cost-estimates");
      let call = costEstimateController.getCostEstimates.mock.calls[0];
      expect(call[0].permission).toBe("READ_COST_ESTIMATE");

      // CREATE permission for POST routes
      await request(app).post("/api/v1/cost-estimates").send({});
      call = costEstimateController.createNewCostEstimate.mock.calls[0];
      expect(call[0].permission).toBe("CREATE_COST_ESTIMATE");

      // UPDATE permission for PATCH routes
      await request(app).patch("/api/v1/cost-estimates/ce-1").send({});
      call = costEstimateController.updateExistingCostEstimate.mock.calls[0];
      expect(call[0].permission).toBe("UPDATE_COST_ESTIMATE");

      // DELETE permission for DELETE routes
      await request(app).delete("/api/v1/cost-estimates/ce-1");
      call = costEstimateController.deleteCostEstimateById.mock.calls[0];
      expect(call[0].permission).toBe("DELETE_COST_ESTIMATE");
    });

    it("should apply validators to create route", async () => {
      jest.clearAllMocks();

      await request(app).post("/api/v1/cost-estimates").send({});

      expect(validators.validateCreateCostEstimate).toHaveBeenCalledTimes(1);
    });

    it("should apply validators to update route", async () => {
      jest.clearAllMocks();

      await request(app).patch("/api/v1/cost-estimates/ce-1").send({});

      expect(validators.validateUpdateCostEstimate).toHaveBeenCalledTimes(1);
    });

    it("should apply validators to send email route", async () => {
      jest.clearAllMocks();

      await request(app).post("/api/v1/cost-estimates/ce-1/send").send({});

      expect(validators.validateSendEmail).toHaveBeenCalledTimes(1);
    });
  });

  describe("HTTP Methods", () => {
    it("should only accept GET and POST for base route", async () => {
      await request(app).get("/api/v1/cost-estimates").expect(200);
      await request(app).post("/api/v1/cost-estimates").send({}).expect(201);
      await request(app).put("/api/v1/cost-estimates").expect(404);
      await request(app).delete("/api/v1/cost-estimates").expect(404);
    });

    it("should accept GET, PATCH, DELETE for single resource", async () => {
      await request(app).get("/api/v1/cost-estimates/ce-1").expect(200);
      await request(app).patch("/api/v1/cost-estimates/ce-1").send({}).expect(200);
      await request(app).delete("/api/v1/cost-estimates/ce-1").expect(200);
      await request(app).put("/api/v1/cost-estimates/ce-1").expect(404);
    });

    it("should accept GET and POST for PDF routes", async () => {
      await request(app).get("/api/v1/cost-estimates/ce-1/pdf").expect(200);
      await request(app).post("/api/v1/cost-estimates/ce-1/pdf").expect(200);
      await request(app).put("/api/v1/cost-estimates/ce-1/pdf").expect(404);
      await request(app).delete("/api/v1/cost-estimates/ce-1/pdf").expect(404);
    });

    it("should only accept POST for send route", async () => {
      await request(app).post("/api/v1/cost-estimates/ce-1/send").send({}).expect(200);
      await request(app).get("/api/v1/cost-estimates/ce-1/send").expect(404);
      await request(app).put("/api/v1/cost-estimates/ce-1/send").expect(404);
      await request(app).delete("/api/v1/cost-estimates/ce-1/send").expect(404);
    });

    it("should only accept GET for conversion route", async () => {
      await request(app).get("/api/v1/cost-estimates/ce-1/conversion").expect(200);
      await request(app).post("/api/v1/cost-estimates/ce-1/conversion").expect(404);
      await request(app).put("/api/v1/cost-estimates/ce-1/conversion").expect(404);
      await request(app).delete("/api/v1/cost-estimates/ce-1/conversion").expect(404);
    });
  });

  describe("Response Structure", () => {
    it("should return list response structure for GET /cost-estimates", async () => {
      const response = await request(app).get("/api/v1/cost-estimates").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
      expect(response.body).toHaveProperty("pagination");
      expect(response.body.pagination).toHaveProperty("total");
      expect(response.body.pagination).toHaveProperty("page");
      expect(response.body.pagination).toHaveProperty("limit");
      expect(response.body.pagination).toHaveProperty("totalPages");
    });

    it("should return single item structure for GET /cost-estimates/:id", async () => {
      const response = await request(app).get("/api/v1/cost-estimates/ce-123").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
      expect(response.body.data).toHaveProperty("id", "ce-123");
    });

    it("should return created item for POST", async () => {
      const response = await request(app)
        .post("/api/v1/cost-estimates")
        .send({ recipient_name: "Test" })
        .expect(201);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body.data).toHaveProperty("id");
    });

    it("should return success for DELETE", async () => {
      const response = await request(app).delete("/api/v1/cost-estimates/ce-123").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("message");
    });

    it("should return PDF data for PDF routes", async () => {
      const generateResponse = await request(app)
        .post("/api/v1/cost-estimates/ce-123/pdf")
        .expect(200);
      expect(generateResponse.body.data).toHaveProperty("url");
      expect(generateResponse.body.data).toHaveProperty("file_id");

      const getResponse = await request(app)
        .get("/api/v1/cost-estimates/ce-123/pdf")
        .expect(200);
      expect(getResponse.body.data).toHaveProperty("url");
    });
  });

  describe("Request Data Flow", () => {
    it("should pass authenticated account to all controllers", async () => {
      await request(app).get("/api/v1/cost-estimates/ce-1");

      const call = costEstimateController.getCostEstimateById.mock.calls[0];
      expect(call[0].account).toEqual({ id: "account-1", email: "test@example.com" });
    });

    it("should pass permission information to controllers", async () => {
      await request(app).post("/api/v1/cost-estimates").send({});

      const call = costEstimateController.createNewCostEstimate.mock.calls[0];
      expect(call[0].permission).toBe("CREATE_COST_ESTIMATE");
    });
  });
});
