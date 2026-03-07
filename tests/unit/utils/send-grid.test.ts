import { jest } from "@jest/globals";

// Mock Resend
const mockResendSend = jest.fn<() => Promise<{ data: { id: string } | null; error: any }>>()
  .mockResolvedValue({ data: { id: "test-message-id" }, error: null });

jest.unstable_mockModule("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: mockResendSend,
    },
  })),
}));

// Mock email-utils
jest.unstable_mockModule("../../../src/utils/email-utils.js", () => ({
  getRecipientEmail: jest.fn((email: string) => email),
  getFahrschuleRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock user service
jest.unstable_mockModule("../../../src/services/db/auth/userService.js", () => ({
  getUserService: jest.fn(async () => ({
    id: "user-id",
    first_name: "Test",
    email: "test@example.com",
  })),
}));

// Mock account service
jest.unstable_mockModule("../../../src/services/db/auth/account-service.js", () => ({
  getAccountService: jest.fn(async () => ({
    id: "account-id",
    entity_id: "user-id",
    email: "test@example.com",
  })),
}));

let sendResetPasswordEmail: typeof import("../../../src/utils/sendGrid").sendResetPasswordEmail;
let sendAccountPasswordResetEmail: typeof import("../../../src/utils/sendGrid").sendAccountPasswordResetEmail;

beforeAll(async () => {
  const module = await import("../../../src/utils/sendGrid.js");
  sendResetPasswordEmail = module.sendResetPasswordEmail;
  sendAccountPasswordResetEmail = module.sendAccountPasswordResetEmail;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockResendSend.mockResolvedValue({ data: { id: "test-message-id" }, error: null });
});

describe("sendResetPasswordEmail", () => {
  it("should always return fake success response for legacy function", async () => {
    const options = { to: "test@example.com", from: "noreply@example.com" };
    const result = await sendResetPasswordEmail(options);
    expect(result).toEqual({ status: "sent" });
  });
});

describe("sendAccountPasswordResetEmail", () => {
  it("should send password reset email via Resend", async () => {
    const result = await sendAccountPasswordResetEmail("test@example.com", "reset-token-123");

    expect(result.status).toBe("sent");
    expect(mockResendSend).toHaveBeenCalledTimes(1);

    const sendCall = mockResendSend.mock.calls[0][0] as any;
    expect(sendCall.to).toBe("test@example.com");
    expect(sendCall.subject).toContain("Passwort");
    expect(sendCall.html).toContain("reset-token-123");
  });

  it("should include personalized greeting", async () => {
    await sendAccountPasswordResetEmail("test@example.com", "token");

    const sendCall = mockResendSend.mock.calls[0][0] as any;
    expect(sendCall.html).toContain("Hallo Test");
  });

  it("should handle Resend errors gracefully", async () => {
    mockResendSend.mockResolvedValue({ data: null, error: { name: "Error", message: "API Error" } });

    const result = await sendAccountPasswordResetEmail("test@example.com", "token");

    // Returns sent to prevent enumeration
    expect(result.status).toBe("sent");
  });
});
