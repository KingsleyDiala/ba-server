import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";

// Create mocks
const mockBrowser = {
  process: jest.fn(),
  connected: true,
  close: jest.fn(),
  on: jest.fn(),
};

const mockPuppeteerLaunch = jest.fn();

jest.unstable_mockModule("puppeteer", () => ({
  default: {
    launch: mockPuppeteerLaunch,
  },
}));

// Import type to clear module cache on each test
let getPuppeteerBrowser: typeof import("../../../src/utils/puppeteer-browser").getPuppeteerBrowser;

beforeEach(async () => {
  jest.clearAllMocks();

  // Reset mock browser state
  mockBrowser.connected = true;
  mockBrowser.process.mockReturnValue({ killed: false });
  mockBrowser.close.mockResolvedValue(undefined);
  mockBrowser.on.mockImplementation(() => {});
  mockPuppeteerLaunch.mockResolvedValue(mockBrowser);

  // Re-import module to reset singleton state
  jest.resetModules();
  const module = await import("../../../src/utils/puppeteer-browser.js");
  getPuppeteerBrowser = module.getPuppeteerBrowser;
});

describe("puppeteer-browser", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  // ==========================================================================
  // Browser creation tests
  // ==========================================================================
  describe("getPuppeteerBrowser", () => {
    describe("browser creation", () => {
      it("should create a new browser instance when none exists", async () => {
        const browser = await getPuppeteerBrowser();

        expect(mockPuppeteerLaunch).toHaveBeenCalled();
        expect(browser).toBe(mockBrowser);
      });

      it("should use headless mode", async () => {
        await getPuppeteerBrowser();

        expect(mockPuppeteerLaunch).toHaveBeenCalledWith(
          expect.objectContaining({
            headless: true,
          })
        );
      });

      it("should use production options in production environment", async () => {
        process.env.NODE_ENV = "production";

        // Re-import to get production config
        jest.resetModules();
        const module = await import("../../../src/utils/puppeteer-browser.js");

        await module.getPuppeteerBrowser();

        expect(mockPuppeteerLaunch).toHaveBeenCalledWith(
          expect.objectContaining({
            headless: true,
            args: expect.arrayContaining([
              "--no-sandbox",
              "--disable-setuid-sandbox",
              "--single-process",
              "--no-zygote",
            ]),
          })
        );
      });

      it("should register disconnect handler", async () => {
        await getPuppeteerBrowser();

        expect(mockBrowser.on).toHaveBeenCalledWith("disconnected", expect.any(Function));
      });
    });

    describe("browser reuse", () => {
      it("should reuse existing browser if connected", async () => {
        // First call creates browser
        await getPuppeteerBrowser();
        expect(mockPuppeteerLaunch).toHaveBeenCalledTimes(1);

        // Second call should reuse
        await getPuppeteerBrowser();
        expect(mockPuppeteerLaunch).toHaveBeenCalledTimes(1);
      });
    });

    describe("browser recreation scenarios", () => {
      it("should return browser instance", async () => {
        const browser = await getPuppeteerBrowser();
        expect(browser).toBeDefined();
        expect(browser).toBe(mockBrowser);
      });

      it("should handle launch errors", async () => {
        mockPuppeteerLaunch.mockRejectedValue(new Error("Launch failed"));

        await expect(getPuppeteerBrowser()).rejects.toThrow("Launch failed");
      });
    });

    describe("environment configuration", () => {
      it("should use simple options in non-production environment", async () => {
        process.env.NODE_ENV = "development";

        // Re-import to get development config
        jest.resetModules();
        const module = await import("../../../src/utils/puppeteer-browser.js");

        await module.getPuppeteerBrowser();

        // In development, args array should not be present or should be minimal
        const launchOptions = mockPuppeteerLaunch.mock.calls[0][0];
        expect(launchOptions.headless).toBe(true);
        // In dev, no sandbox args are needed
        expect(launchOptions.args).toBeUndefined();
      });

      it("should use test environment config", async () => {
        process.env.NODE_ENV = "test";

        // Re-import to get test config
        jest.resetModules();
        const module = await import("../../../src/utils/puppeteer-browser.js");

        await module.getPuppeteerBrowser();

        const launchOptions = mockPuppeteerLaunch.mock.calls[0][0];
        expect(launchOptions.headless).toBe(true);
      });
    });
  });
});
