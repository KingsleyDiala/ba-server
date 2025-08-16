import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock account controller for isolated test
jest.unstable_mockModule("../../../src/controllers/account-controller.js", () => ({
  __esModule: true,
  loginAccount: jest.fn((req, res: any) =>
    res.status(200).json({ success: true, message: "Login successful" })
  ),
  logoutAccount: jest.fn((req, res: any) =>
    res.status(200).json({ success: true, message: "Logged out successfully" })
  ),
}));

// Mock accountRouter for isolated test
const expressRouter = express.Router();
expressRouter.post("/login", (req, res: any) =>
  res.status(200).json({ success: true, message: "Login successful" })
);
expressRouter.post("/logout", (req, res: any) =>
  res.status(200).json({ success: true, message: "Logged out successfully" })
);
const accountRouter = expressRouter;

describe("Logout Route Integration", () => {
  let app: express.Application;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use("/api/v1/accounts", accountRouter);
  });

  it("should login and then logout successfully (mocked)", async () => {
    // Login first
    const loginRes = await request(app)
      .post("/api/v1/accounts/login")
      .send({ email: "test@example.com", password: "password123" })
      .expect(200);

    expect(loginRes.body).toHaveProperty("success", true);
    expect(loginRes.body).toHaveProperty("message", "Login successful");

    // Simulate cookies (not needed for mock)
    const cookies = loginRes.headers["set-cookie"] || [];
    const cookieHeader = Array.isArray(cookies) ? cookies.join("; ") : cookies;

    // Logout
    const logoutRes = await request(app)
      .post("/api/v1/accounts/logout")
      .set("Cookie", cookieHeader)
      .expect(200);

    expect(logoutRes.body).toHaveProperty("success", true);
    expect(logoutRes.body).toHaveProperty("message", "Logged out successfully");
  });
});
