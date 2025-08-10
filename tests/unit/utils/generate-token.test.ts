import { jest } from "@jest/globals";
import { Response } from "express";

// Use unstable_mockModule for ESM compatibility
jest.unstable_mockModule("jsonwebtoken", () => ({
  __esModule: true,
  default: {
    sign: jest.fn(),
  },
  sign: jest.fn(),
}));

// Mock Response
const mockResponse = () =>
  ({
    cookie: jest.fn(),
  }) as unknown as Response;

describe("generateToken", () => {
  let generateToken: typeof import("../../../src/utils/generateToken").default;
  let jwtSign: jest.Mock;

  beforeAll(async () => {
    const jwtModule = await import("jsonwebtoken");
    jwtSign = (jwtModule.default as any).sign as jest.Mock;
    const mod = await import("../../../src/utils/generateToken");
    generateToken = mod.default;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    if (!jwtSign) {
      throw new Error("jwtSign is undefined");
    }
    jwtSign.mockReturnValue("mocked-token");
  });

  it("should generate a JWT token and set it as a cookie", () => {
    const userId = "user123";
    const jwtSecret = "test_jwt_secret";
    process.env.JWT_SECRET = jwtSecret;
    process.env.NODE_ENV = "production";

    const res = mockResponse();
    const result = generateToken(res, userId);

    expect(jwtSign).toHaveBeenCalledWith({ userId }, jwtSecret, {
      expiresIn: "1d",
    });
    expect(result).toBe("mocked-token");
    expect(res.cookie).toHaveBeenCalledWith(
      "jwt",
      "mocked-token",
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        maxAge: 24 * 60 * 60 * 1000,
      })
    );
  });

  it("should set secure to false in development environment", () => {
    const userId = "user123";
    process.env.NODE_ENV = "development";

    const res = mockResponse();
    generateToken(res, userId);

    expect(res.cookie).toHaveBeenCalledWith(
      "jwt",
      "mocked-token",
      expect.objectContaining({
        secure: false,
      })
    );
  });

  it("should throw an error if jwt.sign fails", () => {
    const userId = "user123";
    const errorMessage = "Invalid secret";
    jwtSign.mockImplementation(() => {
      throw new Error(errorMessage);
    });

    const res = mockResponse();

    expect(() => generateToken(res, userId)).toThrow(errorMessage);
  });
});
