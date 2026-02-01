import { jest } from "@jest/globals";
import { Request, Response, NextFunction } from "express";
import { z } from "zod";

// Mock appError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    details?: any;
    constructor(message: string, details?: any) {
      super(message);
      this.name = "BadRequestError";
      this.details = details;
    }
  },
}));

// Mock translate
jest.unstable_mockModule("../../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateValidation: jest.fn(() => "Validation failed"),
}));

// Import validators and error
const { validateZod, validateBody, validateParams, validateQuery, formatZodError } =
  await import("../../../../src/middleware/validators/zod-validation.js");
const { BadRequestError } = await import("../../../../src/middleware/appError.js");

describe("Zod Validation Middleware Tests", () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;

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

  describe("validateZod", () => {
    const testSchema = z.object({
      body: z.object({
        name: z.string().min(1),
        email: z.string().email(),
      }),
      params: z.object({
        id: z.string().uuid(),
      }),
      query: z.object({
        page: z.string().optional(),
      }),
    });

    it("should pass validation with valid data", () => {
      mockReq.body = { name: "John", email: "john@example.com" };
      mockReq.params = { id: "550e8400-e29b-41d4-a716-446655440000" };
      mockReq.query = { page: "1" };

      const middleware = validateZod(testSchema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(Error));
    });

    it("should update request with validated data", () => {
      mockReq.body = { name: "John", email: "john@example.com" };
      mockReq.params = { id: "550e8400-e29b-41d4-a716-446655440000" };
      mockReq.query = {};

      const middleware = validateZod(testSchema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.body).toEqual({ name: "John", email: "john@example.com" });
    });

    it("should throw BadRequestError for invalid body", () => {
      mockReq.body = { name: "", email: "invalid" };
      mockReq.params = { id: "550e8400-e29b-41d4-a716-446655440000" };
      mockReq.query = {};

      const middleware = validateZod(testSchema);

      expect(() => {
        middleware(mockReq as Request, mockRes as Response, mockNext);
      }).toThrow(BadRequestError);

      expect(mockNext).not.toHaveBeenCalled();
    });

    it("should throw BadRequestError for invalid params", () => {
      mockReq.body = { name: "John", email: "john@example.com" };
      mockReq.params = { id: "not-a-uuid" };
      mockReq.query = {};

      const middleware = validateZod(testSchema);

      expect(() => {
        middleware(mockReq as Request, mockRes as Response, mockNext);
      }).toThrow(BadRequestError);
    });
  });

  describe("validateBody", () => {
    const bodySchema = z.object({
      username: z.string().min(3),
      password: z.string().min(8),
    });

    it("should pass validation with valid body", () => {
      mockReq.body = { username: "john", password: "password123" };

      const middleware = validateBody(bodySchema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should update request body with validated data", () => {
      mockReq.body = { username: "john", password: "password123" };

      const middleware = validateBody(bodySchema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.body.username).toBe("john");
    });

    it("should throw BadRequestError for invalid body", () => {
      mockReq.body = { username: "jo", password: "short" };

      const middleware = validateBody(bodySchema);

      expect(() => {
        middleware(mockReq as Request, mockRes as Response, mockNext);
      }).toThrow(BadRequestError);
    });

    it("should throw BadRequestError for missing required fields", () => {
      mockReq.body = { username: "john" };

      const middleware = validateBody(bodySchema);

      expect(() => {
        middleware(mockReq as Request, mockRes as Response, mockNext);
      }).toThrow(BadRequestError);
    });
  });

  describe("validateParams", () => {
    const paramsSchema = z.object({
      id: z.string().uuid(),
    });

    it("should pass validation with valid params", () => {
      mockReq.params = { id: "550e8400-e29b-41d4-a716-446655440000" };

      const middleware = validateParams(paramsSchema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should throw BadRequestError for invalid params", () => {
      mockReq.params = { id: "invalid-uuid" };

      const middleware = validateParams(paramsSchema);

      expect(() => {
        middleware(mockReq as Request, mockRes as Response, mockNext);
      }).toThrow(BadRequestError);
    });

    it("should throw BadRequestError for missing params", () => {
      mockReq.params = {};

      const middleware = validateParams(paramsSchema);

      expect(() => {
        middleware(mockReq as Request, mockRes as Response, mockNext);
      }).toThrow(BadRequestError);
    });
  });

  describe("validateQuery", () => {
    const querySchema = z.object({
      page: z.string().regex(/^\d+$/).optional(),
      limit: z.string().regex(/^\d+$/).optional(),
      search: z.string().max(100).optional(),
    });

    it("should pass validation with valid query", () => {
      mockReq.query = { page: "1", limit: "10", search: "test" };

      const middleware = validateQuery(querySchema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should pass validation with empty query (all optional)", () => {
      mockReq.query = {};

      const middleware = validateQuery(querySchema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should throw BadRequestError for invalid page format", () => {
      mockReq.query = { page: "abc" };

      const middleware = validateQuery(querySchema);

      expect(() => {
        middleware(mockReq as Request, mockRes as Response, mockNext);
      }).toThrow(BadRequestError);
    });

    it("should throw BadRequestError when search exceeds max length", () => {
      mockReq.query = { search: "a".repeat(101) };

      const middleware = validateQuery(querySchema);

      expect(() => {
        middleware(mockReq as Request, mockRes as Response, mockNext);
      }).toThrow(BadRequestError);
    });
  });

  describe("formatZodError", () => {
    it("should format ZodError into API response format", () => {
      const schema = z.object({
        name: z.string().min(1, "Name is required"),
        email: z.string().email("Invalid email"),
      });

      let zodError: z.ZodError | null = null;
      try {
        schema.parse({ name: "", email: "invalid" });
      } catch (error) {
        if (error instanceof z.ZodError) {
          zodError = error;
        }
      }

      expect(zodError).not.toBeNull();
      const formatted = formatZodError(zodError!);

      expect(formatted).toEqual({
        success: false,
        message: "Validation failed",
        errors: expect.arrayContaining([
          expect.objectContaining({
            field: expect.any(String),
            message: expect.any(String),
            code: expect.any(String),
          }),
        ]),
      });
    });

    it("should include field path in formatted error", () => {
      const schema = z.object({
        user: z.object({
          profile: z.object({
            name: z.string().min(1),
          }),
        }),
      });

      let zodError: z.ZodError | null = null;
      try {
        schema.parse({ user: { profile: { name: "" } } });
      } catch (error) {
        if (error instanceof z.ZodError) {
          zodError = error;
        }
      }

      const formatted = formatZodError(zodError!);

      expect(formatted.errors[0].field).toBe("user.profile.name");
    });
  });

  describe("Language support", () => {
    it("should use language from request for error messages", () => {
      mockReq.getLanguage = jest.fn().mockReturnValue("de");
      mockReq.body = { invalid: "data" };

      const schema = z.object({
        name: z.string(),
      });

      const middleware = validateBody(schema);

      expect(() => {
        middleware(mockReq as Request, mockRes as Response, mockNext);
      }).toThrow(BadRequestError);

      expect(mockReq.getLanguage).toHaveBeenCalled();
    });

    it("should default to English when no language specified", () => {
      mockReq.getLanguage = undefined;
      mockReq.body = { invalid: "data" };

      const schema = z.object({
        name: z.string(),
      });

      const middleware = validateBody(schema);

      expect(() => {
        middleware(mockReq as Request, mockRes as Response, mockNext);
      }).toThrow(BadRequestError);
    });
  });

  describe("Complex validation scenarios", () => {
    it("should validate nested objects", () => {
      const schema = z.object({
        user: z.object({
          name: z.string(),
          address: z.object({
            street: z.string(),
            city: z.string(),
          }),
        }),
      });

      mockReq.body = {
        user: {
          name: "John",
          address: {
            street: "123 Main St",
            city: "Berlin",
          },
        },
      };

      const middleware = validateBody(schema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should validate arrays", () => {
      const schema = z.object({
        items: z.array(
          z.object({
            id: z.string(),
            quantity: z.number().positive(),
          })
        ),
      });

      mockReq.body = {
        items: [
          { id: "item-1", quantity: 5 },
          { id: "item-2", quantity: 3 },
        ],
      };

      const middleware = validateBody(schema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should validate union types", () => {
      const schema = z.object({
        payment: z.discriminatedUnion("type", [
          z.object({ type: z.literal("card"), cardNumber: z.string() }),
          z.object({ type: z.literal("bank"), iban: z.string() }),
        ]),
      });

      mockReq.body = {
        payment: { type: "card", cardNumber: "4111111111111111" },
      };

      const middleware = validateBody(schema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });
});
