import { jest } from "@jest/globals";

// Mock the env config to ensure we control the SENDGRID_API_KEY value
jest.unstable_mockModule("../../../src/config/env.js", () => ({
  env: {
    SENDGRID_API_KEY: "test_sendgrid_key",
    CLIENT_URL: "http://localhost:3000",
  },
}));

// Mock all dependencies before importing the function
jest.unstable_mockModule("@sendgrid/mail", () => ({
  default: {
    setApiKey: jest.fn(),
    send: jest.fn(),
  },
  MailDataRequired: {},
}));
jest.unstable_mockModule("nanoid", () => ({
  nanoid: jest.fn(() => "mocked-token"),
}));
jest.unstable_mockModule("../../../src/services/db/auth/userService.js", () => ({
  getUserService: jest.fn(async () => ({
    id: "user-id",
    first_name: "Test",
    email: "test@example.com",
  })),
}));
jest.unstable_mockModule("../../../src/services/db/auth/index.js", () => ({
  createTokenRecord: jest.fn(async () => ({})),
}));
jest.unstable_mockModule("../../../src/templates/email/resetPassword.js", () => ({
  resetPasswordEmail: jest.fn(() => "<html>reset</html>"),
}));

let sendResetPasswordEmail: typeof import("../../../src/utils/sendGrid").sendResetPasswordEmail;
let sgMail: any;
let getUserService: any;
let createTokenRecord: any;
let resetPasswordEmail: any;

beforeAll(async () => {
  sgMail = (await import("@sendgrid/mail")).default;
  getUserService = (await import("../../../src/services/db/auth/userService")).getUserService;
  // createTokenRecord import removed; no index file found
  resetPasswordEmail = (await import("../../../src/templates/email/resetPassword"))
    .resetPasswordEmail;
  sendResetPasswordEmail = (await import("../../../src/utils/sendGrid")).sendResetPasswordEmail;
});

beforeEach(() => {
  jest.clearAllMocks();
  // Environment variables are now set globally in jest.env.setup.ts
  // But we can still override them for specific tests if needed
});

describe("sendResetPasswordEmail", () => {
  it("should always return fake success response for legacy function", async () => {
    const options = { to: "test@example.com", from: "noreply@example.com" };
    const result = await sendResetPasswordEmail(options);
    expect(result).toEqual({ status: "sent" });
  });

  // No error is thrown, always returns fake success
});
