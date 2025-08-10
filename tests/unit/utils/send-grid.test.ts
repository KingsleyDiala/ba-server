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
  resetPasswordEmail = (await import("../../../src/templates/email/resetPassword")).resetPasswordEmail;
  sendResetPasswordEmail = (await import("../../../src/utils/sendGrid")).sendResetPasswordEmail;
});

beforeEach(() => {
  jest.clearAllMocks();
  // Environment variables are now set globally in jest.env.setup.ts
  // But we can still override them for specific tests if needed
});

describe("sendResetPasswordEmail", () => {
  it("should send a reset password email and return the response", async () => {
    const fakeResponse = { status: "sent" };
    sgMail.send.mockResolvedValue(fakeResponse);

    const options = { to: "test@example.com", from: "noreply@example.com" };
    const result = await sendResetPasswordEmail(options);

    expect(sgMail.setApiKey).toHaveBeenCalledWith("test_sendgrid_key");
    expect(getUserService).toHaveBeenCalledWith({ email: "test@example.com" });
    expect(resetPasswordEmail).toHaveBeenCalledWith({
      userFirstName: "Test",
      resetPasswordLink: "http://localhost:3000/auth/reset-password?token=mocked-token",
    });
    expect(sgMail.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "test@example.com",
        from: "noreply@example.com",
        html: "<html>reset</html>",
      })
    );
    expect(result).toBe(fakeResponse);
  });

  it("should throw an error if something fails", async () => {
    sgMail.send.mockRejectedValue(new Error("Send failed"));
    await expect(sendResetPasswordEmail({ to: "fail@example.com" })).rejects.toThrow("Send failed");
  });
});
