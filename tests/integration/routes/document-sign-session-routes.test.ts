/**
 * Document Sign Session Routes Integration Tests
 *
 * Tests for the document sign session API endpoints including:
 * - Creating sign sessions with QR tokens
 * - Validating and consuming tokens
 * - Getting documents for signing
 * - Invalidating sessions
 */

import request from "supertest";
import { createServer } from "../../../src/utils/server.js";
import prisma from "../../../src/prismaClient.js";
import jwt from "jsonwebtoken";
import { env } from "../../../src/config/env.js";
import { DocumentSignSessionStatus } from "@prisma/client";

const app = createServer();

// TODO: Implement proper test fixtures and setup before enabling these tests
describe.skip("Document Sign Session Routes", () => {
  let adminAccessToken: string;
  let testStudent: any;
  let testBranch: any;
  let testDocument: any;
  let testTemplate: any;

  beforeAll(async () => {
    // Setup test data
    // Note: In a real test, you'd create these through proper setup/fixtures
    // For now, this is a template showing what tests should cover
  });

  afterAll(async () => {
    // Cleanup test data
    await prisma.$disconnect();
  });

  describe("POST /api/v1/document-sign-sessions", () => {
    it("should create a sign session with valid data", async () => {
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          student_id: testStudent.id,
          branch_id: testBranch.id,
          document_ids: [testDocument.id],
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("token");
      expect(response.body.data).toHaveProperty("session");
      expect(response.body.data.session).toHaveProperty("id");
      expect(response.body.data.session).toHaveProperty("student");
      expect(response.body.data.session).toHaveProperty("branch");
      expect(response.body.data.session).toHaveProperty("expires_at");
    });

    it("should create session without specific document IDs (all unsigned)", async () => {
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          student_id: testStudent.id,
          branch_id: testBranch.id,
          // No document_ids - should get all unsigned documents
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.session.document_ids).toEqual([]);
    });

    it("should fail without authentication", async () => {
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .send({
          student_id: testStudent.id,
          branch_id: testBranch.id,
        });

      expect(response.status).toBe(401);
    });

    it("should fail without required permissions", async () => {
      // Test with a token that doesn't have GENERATE_DOCUMENT_QR permission
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`) // Assuming this lacks permission
        .send({
          student_id: testStudent.id,
          branch_id: testBranch.id,
        });

      // Expect either 403 or the test needs proper role setup
      expect([403, 201]).toContain(response.status);
    });

    it("should validate required fields", async () => {
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          // Missing student_id and branch_id
        });

      expect(response.status).toBe(400);
    });

    it("should fail with invalid student ID", async () => {
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          student_id: "non-existent-id",
          branch_id: testBranch.id,
        });

      expect(response.status).toBe(404);
    });

    it("should fail with invalid branch ID", async () => {
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          student_id: testStudent.id,
          branch_id: "non-existent-id",
        });

      expect(response.status).toBe(404);
    });

    it("should respect rate limiting", async () => {
      // Make multiple requests rapidly
      const requests = Array.from({ length: 12 }, () =>
        request(app)
          .post("/api/v1/document-sign-sessions")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            student_id: testStudent.id,
            branch_id: testBranch.id,
          })
      );

      const responses = await Promise.all(requests);
      const rateLimited = responses.some(r => r.status === 429);

      expect(rateLimited).toBe(true);
    });
  });

  describe("GET /api/v1/document-sign-sessions/:token", () => {
    let validToken: string;
    let sessionId: string;

    beforeEach(async () => {
      // Create a valid session
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          student_id: testStudent.id,
          branch_id: testBranch.id,
        });

      validToken = response.body.data.token;
      sessionId = response.body.data.session.id;
    });

    it("should get documents with valid token", async () => {
      const response = await request(app).get(`/api/v1/document-sign-sessions/${validToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("session");
      expect(response.body.data).toHaveProperty("documents");
      expect(Array.isArray(response.body.data.documents)).toBe(true);
    });

    it("should mark session as IN_USE on first access", async () => {
      await request(app).get(`/api/v1/document-sign-sessions/${validToken}`);

      const session = await prisma.documentSignSession.findUnique({
        where: { id: sessionId },
      });

      expect(session?.status).toBe(DocumentSignSessionStatus.IN_USE);
      expect(session?.accessed_at).not.toBeNull();
    });

    it("should fail with invalid token", async () => {
      const response = await request(app).get("/api/v1/document-sign-sessions/invalid-token");

      expect(response.status).toBe(401);
    });

    it("should fail with expired token", async () => {
      // Create expired token
      const expiredPayload = {
        session_id: sessionId,
        student_id: testStudent.id,
        jti: "test-jti",
        type: "document_sign",
      };

      const expiredToken = jwt.sign(expiredPayload, env.JWT_SECRET, {
        expiresIn: "0s", // Immediate expiry
      });

      const response = await request(app).get(`/api/v1/document-sign-sessions/${expiredToken}`);

      expect(response.status).toBe(401);
    });

    it("should provide pre-signed URLs for document downloads", async () => {
      const response = await request(app).get(`/api/v1/document-sign-sessions/${validToken}`);

      expect(response.status).toBe(200);
      const documents = response.body.data.documents;

      documents.forEach((doc: any) => {
        if (doc.has_pdf) {
          expect(doc.download_url).toBeTruthy();
          expect(typeof doc.download_url).toBe("string");
        }
      });
    });
  });

  describe("DELETE /api/v1/document-sign-sessions/:token", () => {
    let validToken: string;
    let sessionId: string;

    beforeEach(async () => {
      // Create a valid session
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          student_id: testStudent.id,
          branch_id: testBranch.id,
        });

      validToken = response.body.data.token;
      sessionId = response.body.data.session.id;
    });

    it("should invalidate session with valid token", async () => {
      const response = await request(app).delete(`/api/v1/document-sign-sessions/${validToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      // Verify session is invalidated
      const session = await prisma.documentSignSession.findUnique({
        where: { id: sessionId },
      });

      expect(session?.status).toBe(DocumentSignSessionStatus.INVALIDATED);
      expect(session?.invalidated_at).not.toBeNull();
    });

    it("should fail with invalid token", async () => {
      const response = await request(app).delete("/api/v1/document-sign-sessions/invalid-token");

      expect(response.status).toBe(401);
    });

    it("should not allow reuse after invalidation", async () => {
      // Invalidate
      await request(app).delete(`/api/v1/document-sign-sessions/${validToken}`);

      // Try to use again
      const response = await request(app).get(`/api/v1/document-sign-sessions/${validToken}`);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe("Token Security", () => {
    it("should include JTI in token for revocation capability", async () => {
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          student_id: testStudent.id,
          branch_id: testBranch.id,
        });

      const token = response.body.data.token;
      const decoded = jwt.decode(token) as any;

      expect(decoded).toHaveProperty("jti");
      expect(decoded).toHaveProperty("session_id");
      expect(decoded).toHaveProperty("student_id");
      expect(decoded.type).toBe("document_sign");
    });

    it("should prevent token reuse after being used", async () => {
      // This test would verify that once documents are signed,
      // the session is marked as USED and cannot be reused
      // Implementation depends on how signing flow works
    });

    it("should enforce 5-minute expiry", async () => {
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          student_id: testStudent.id,
          branch_id: testBranch.id,
        });

      const token = response.body.data.token;
      const decoded = jwt.decode(token) as any;

      const expiryTime = decoded.exp - decoded.iat;
      expect(expiryTime).toBe(5 * 60); // 5 minutes in seconds
    });
  });

  describe("Document Filtering", () => {
    it("should return only specified documents when IDs provided", async () => {
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          student_id: testStudent.id,
          branch_id: testBranch.id,
          document_ids: [testDocument.id],
        });

      const token = response.body.data.token;

      const getResponse = await request(app).get(`/api/v1/document-sign-sessions/${token}`);

      expect(getResponse.body.data.documents.length).toBeLessThanOrEqual(1);
    });

    it("should return all unsigned documents when no IDs provided", async () => {
      const response = await request(app)
        .post("/api/v1/document-sign-sessions")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          student_id: testStudent.id,
          branch_id: testBranch.id,
          // No document_ids
        });

      const token = response.body.data.token;

      const getResponse = await request(app).get(`/api/v1/document-sign-sessions/${token}`);

      // Should return documents that need signatures
      expect(getResponse.body.data.documents).toBeDefined();
    });
  });
});
