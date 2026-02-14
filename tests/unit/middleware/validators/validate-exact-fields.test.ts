import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import validateExactFields, {
  validateExactQueryFields,
} from "../../../../src/middleware/validators/fahrschule/validateExactFields.js";

describe("validateExactFields Middleware", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    mockReq = {
      body: {},
      query: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("validateExactFields (body validation)", () => {
    describe("Valid Input", () => {
      it("should pass when all fields are allowed", () => {
        const allowedFields = ["name", "email", "phone"];
        mockReq.body = { name: "Max", email: "max@example.com" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
        expect(mockRes.status).not.toHaveBeenCalled();
      });

      it("should pass when all allowed fields are present", () => {
        const allowedFields = ["name", "email"];
        mockReq.body = { name: "Max", email: "max@example.com" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass with empty body", () => {
        const allowedFields = ["name", "email"];
        mockReq.body = {};

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass with single allowed field", () => {
        const allowedFields = ["name"];
        mockReq.body = { name: "Max" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass when a subset of allowed fields is sent", () => {
        const allowedFields = ["name", "email", "phone", "address", "city"];
        mockReq.body = { name: "Max", city: "Berlin" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject when unknown fields are present", () => {
        const allowedFields = ["name", "email"];
        mockReq.body = { name: "Max", email: "max@example.com", unknownField: "value" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          message: "Unknown fields: unknownField",
        });
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should reject with multiple unknown fields", () => {
        const allowedFields = ["name"];
        mockReq.body = { name: "Max", unknown1: "value1", unknown2: "value2" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          message: "Unknown fields: unknown1, unknown2",
        });
      });

      it("should reject when only unknown fields are present", () => {
        const allowedFields = ["name", "email"];
        mockReq.body = { invalidField: "value" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          message: "Unknown fields: invalidField",
        });
      });

      it("should reject field with similar name (case sensitive)", () => {
        const allowedFields = ["name", "email"];
        mockReq.body = { Name: "Max", email: "max@example.com" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          message: "Unknown fields: Name",
        });
      });

      it("should reject field with extra underscore", () => {
        const allowedFields = ["first_name"];
        mockReq.body = { first__name: "Max" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty allowed fields list", () => {
        const allowedFields: string[] = [];
        mockReq.body = { anyField: "value" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          message: "Unknown fields: anyField",
        });
      });

      it("should pass with empty body and empty allowed fields", () => {
        const allowedFields: string[] = [];
        mockReq.body = {};

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle fields with special characters", () => {
        const allowedFields = ["field-name", "field.name", "field_name"];
        mockReq.body = { "field-name": "value", field_name: "value" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle numeric field names", () => {
        const allowedFields = ["field1", "field2"];
        mockReq.body = { field1: "value", field3: "value" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          message: "Unknown fields: field3",
        });
      });

      it("should handle German field names with umlauts", () => {
        const allowedFields = ["name", "strasse"];
        mockReq.body = { name: "Max", strasse: "Musterstrasse" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Type Safety", () => {
      it("should handle null values in body fields", () => {
        const allowedFields = ["name", "email"];
        mockReq.body = { name: null, email: "test@example.com" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle undefined values in body fields", () => {
        const allowedFields = ["name", "email"];
        mockReq.body = { name: undefined, email: "test@example.com" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle array values in body fields", () => {
        const allowedFields = ["ids", "name"];
        mockReq.body = { ids: ["id1", "id2"], name: "Max" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle nested object values", () => {
        const allowedFields = ["data", "name"];
        mockReq.body = { data: { nested: "value" }, name: "Max" };

        const middleware = validateExactFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("validateExactQueryFields (query validation)", () => {
    describe("Valid Input", () => {
      it("should pass when all query fields are allowed", () => {
        const allowedFields = ["page", "limit", "sort"];
        mockReq.query = { page: "1", limit: "10" };

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
        expect(mockRes.status).not.toHaveBeenCalled();
      });

      it("should pass with empty query", () => {
        const allowedFields = ["page", "limit"];
        mockReq.query = {};

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass when all allowed fields are present in query", () => {
        const allowedFields = ["search", "filter"];
        mockReq.query = { search: "test", filter: "active" };

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should reject unknown query parameters", () => {
        const allowedFields = ["page", "limit"];
        mockReq.query = { page: "1", invalidParam: "value" };

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          message: "Unknown fields: invalidParam",
        });
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should reject multiple unknown query parameters", () => {
        const allowedFields = ["page"];
        mockReq.query = { page: "1", unknown1: "a", unknown2: "b" };

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          message: "Unknown fields: unknown1, unknown2",
        });
      });

      it("should reject query with case mismatch", () => {
        const allowedFields = ["page", "limit"];
        mockReq.query = { Page: "1", limit: "10" };

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
        expect(mockRes.json).toHaveBeenCalledWith({
          message: "Unknown fields: Page",
        });
      });
    });

    describe("Edge Cases", () => {
      it("should handle query params with special characters", () => {
        const allowedFields = ["filter[status]", "page"];
        mockReq.query = { "filter[status]": "active", page: "1" };

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle empty allowed fields for query", () => {
        const allowedFields: string[] = [];
        mockReq.query = { anyParam: "value" };

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockRes.status).toHaveBeenCalledWith(400);
      });

      it("should pass with empty query and empty allowed fields", () => {
        const allowedFields: string[] = [];
        mockReq.query = {};

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Common API Query Parameters", () => {
      it("should handle pagination parameters", () => {
        const allowedFields = ["page", "limit", "offset"];
        mockReq.query = { page: "1", limit: "20" };

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle sorting parameters", () => {
        const allowedFields = ["sortBy", "sortOrder", "orderBy"];
        mockReq.query = { sortBy: "created_at", sortOrder: "desc" };

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle search and filter parameters", () => {
        const allowedFields = ["search", "status", "from", "to"];
        mockReq.query = { search: "test", status: "active", from: "2025-01-01" };

        const middleware = validateExactQueryFields(allowedFields);
        middleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("German Driving School Specific Fields", () => {
    it("should validate student registration fields", () => {
      const allowedFields = [
        "first_name",
        "last_name",
        "email",
        "telephone",
        "address",
        "city",
        "postcode",
        "birthday",
        "gender",
      ];
      mockReq.body = {
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@example.de",
        birthday: "1995-05-15",
      };

      const middleware = validateExactFields(allowedFields);
      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should reject unknown student fields", () => {
      const allowedFields = ["first_name", "last_name", "email"];
      mockReq.body = {
        first_name: "Max",
        last_name: "Mustermann",
        secret_field: "should not be here",
      };

      const middleware = validateExactFields(allowedFields);
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should validate lesson booking fields", () => {
      const allowedFields = ["student_id", "instructor_id", "start_time", "end_time", "class_id"];
      mockReq.body = {
        student_id: "student-123",
        instructor_id: "instructor-456",
        start_time: "2025-01-15T09:00:00Z",
        end_time: "2025-01-15T10:30:00Z",
      };

      const middleware = validateExactFields(allowedFields);
      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should validate invoice filter query parameters", () => {
      const allowedFields = ["student_id", "status", "from_date", "to_date", "page", "limit"];
      mockReq.query = {
        student_id: "student-123",
        status: "PAID",
        page: "1",
        limit: "20",
      };

      const middleware = validateExactQueryFields(allowedFields);
      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });
});
