/**
 * Puppeteer Mock
 *
 * Reusable mock for puppeteer browser automation
 * Use setupPuppeteerMocks() before importing services that use Puppeteer
 */

import { jest } from "@jest/globals";

// Mock page methods
export const mockPage = {
  setContent: jest.fn().mockResolvedValue(undefined),
  pdf: jest.fn().mockResolvedValue(Buffer.from("mock-pdf-content")),
  screenshot: jest.fn().mockResolvedValue(Buffer.from("mock-screenshot")),
  goto: jest.fn().mockResolvedValue(undefined),
  waitForSelector: jest.fn().mockResolvedValue(undefined),
  evaluate: jest.fn().mockResolvedValue(undefined),
  close: jest.fn().mockResolvedValue(undefined),
  setViewport: jest.fn().mockResolvedValue(undefined),
  emulateMediaType: jest.fn().mockResolvedValue(undefined),
  addStyleTag: jest.fn().mockResolvedValue(undefined),
  addScriptTag: jest.fn().mockResolvedValue(undefined),
};

// Mock browser methods
export const mockBrowser = {
  newPage: jest.fn().mockResolvedValue(mockPage),
  close: jest.fn().mockResolvedValue(undefined),
  version: jest.fn().mockReturnValue("HeadlessChrome/mock"),
  pages: jest.fn().mockResolvedValue([mockPage]),
  isConnected: jest.fn().mockReturnValue(true),
};

// Mock launch function
export const mockLaunch = jest.fn().mockResolvedValue(mockBrowser);

/**
 * Setup Puppeteer mocks - call this before importing services that use Puppeteer
 *
 * @example
 * ```typescript
 * import { setupPuppeteerMocks, mockPage, mockBrowser } from "../../mocks/puppeteer.mock.js";
 *
 * setupPuppeteerMocks();
 *
 * // Now import the service
 * const { generatePDF } = await import("../../../src/services/pdf-generator.js");
 *
 * // Configure mock responses
 * mockPage.pdf.mockResolvedValue(Buffer.from("custom-pdf-content"));
 * ```
 */
export function setupPuppeteerMocks() {
  jest.unstable_mockModule("puppeteer", () => ({
    __esModule: true,
    default: {
      launch: mockLaunch,
    },
    launch: mockLaunch,
  }));
}

/**
 * Reset all Puppeteer mocks - call in beforeEach
 */
export function resetPuppeteerMocks() {
  mockPage.setContent.mockReset().mockResolvedValue(undefined);
  mockPage.pdf.mockReset().mockResolvedValue(Buffer.from("mock-pdf-content"));
  mockPage.screenshot.mockReset().mockResolvedValue(Buffer.from("mock-screenshot"));
  mockPage.goto.mockReset().mockResolvedValue(undefined);
  mockPage.waitForSelector.mockReset().mockResolvedValue(undefined);
  mockPage.evaluate.mockReset().mockResolvedValue(undefined);
  mockPage.close.mockReset().mockResolvedValue(undefined);
  mockPage.setViewport.mockReset().mockResolvedValue(undefined);
  mockPage.emulateMediaType.mockReset().mockResolvedValue(undefined);
  mockPage.addStyleTag.mockReset().mockResolvedValue(undefined);
  mockPage.addScriptTag.mockReset().mockResolvedValue(undefined);

  mockBrowser.newPage.mockReset().mockResolvedValue(mockPage);
  mockBrowser.close.mockReset().mockResolvedValue(undefined);
  mockBrowser.version.mockReset().mockReturnValue("HeadlessChrome/mock");
  mockBrowser.pages.mockReset().mockResolvedValue([mockPage]);
  mockBrowser.isConnected.mockReset().mockReturnValue(true);

  mockLaunch.mockReset().mockResolvedValue(mockBrowser);
}

/**
 * Configure mock PDF generation with custom content
 */
export function configureMockPDF(content: Buffer | string = "mock-pdf-content") {
  const pdfBuffer = Buffer.isBuffer(content) ? content : Buffer.from(content);
  mockPage.pdf.mockResolvedValue(pdfBuffer);
}

/**
 * Configure mock to throw error during PDF generation
 */
export function configureMockPDFError(errorMessage = "PDF generation failed") {
  mockPage.pdf.mockRejectedValue(new Error(errorMessage));
}

/**
 * Configure mock browser launch to fail
 */
export function configureMockBrowserLaunchError(errorMessage = "Browser launch failed") {
  mockLaunch.mockRejectedValue(new Error(errorMessage));
}
