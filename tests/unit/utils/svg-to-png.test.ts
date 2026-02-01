import { jest, describe, it, expect, beforeAll, beforeEach, afterEach } from "@jest/globals";

// Mock sharp
const mockSharp = jest.fn();
mockSharp.mockReturnValue({
  resize: jest.fn().mockReturnThis(),
  png: jest.fn().mockReturnThis(),
  toBuffer: jest.fn(),
});

jest.unstable_mockModule("sharp", () => ({
  __esModule: true,
  default: mockSharp,
}));

// Mock logger
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock global fetch
const mockFetch = jest.fn();

describe("SVG to PNG Utils", () => {
  let isSvgUrl: typeof import("../../../src/utils/svg-to-png.js").isSvgUrl;
  let convertSvgToPngDataUri: typeof import("../../../src/utils/svg-to-png.js").convertSvgToPngDataUri;
  let getEmailCompatibleLogoUrl: typeof import("../../../src/utils/svg-to-png.js").getEmailCompatibleLogoUrl;
  let clearImageCache: typeof import("../../../src/utils/svg-to-png.js").clearImageCache;

  beforeAll(async () => {
    // Set up global fetch mock
    global.fetch = mockFetch as unknown as typeof fetch;

    const module = await import("../../../src/utils/svg-to-png.js");
    isSvgUrl = module.isSvgUrl;
    convertSvgToPngDataUri = module.convertSvgToPngDataUri;
    getEmailCompatibleLogoUrl = module.getEmailCompatibleLogoUrl;
    clearImageCache = module.clearImageCache;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    clearImageCache();
  });

  afterEach(() => {
    clearImageCache();
  });

  describe("isSvgUrl", () => {
    it("should return true for .svg extension", () => {
      expect(isSvgUrl("https://example.com/logo.svg")).toBe(true);
      expect(isSvgUrl("https://example.com/path/to/image.svg")).toBe(true);
    });

    it("should return true for .svg with query params", () => {
      expect(isSvgUrl("https://example.com/logo.svg?v=123")).toBe(true);
      expect(isSvgUrl("https://example.com/logo.svg?size=large")).toBe(true);
    });

    it("should be case insensitive", () => {
      expect(isSvgUrl("https://example.com/logo.SVG")).toBe(true);
      expect(isSvgUrl("https://example.com/logo.Svg")).toBe(true);
    });

    it("should return false for non-SVG URLs", () => {
      expect(isSvgUrl("https://example.com/logo.png")).toBe(false);
      expect(isSvgUrl("https://example.com/logo.jpg")).toBe(false);
      expect(isSvgUrl("https://example.com/logo.gif")).toBe(false);
      expect(isSvgUrl("https://example.com/logo.webp")).toBe(false);
    });

    it("should return false for empty or null input", () => {
      expect(isSvgUrl("")).toBe(false);
      expect(isSvgUrl(null as any)).toBe(false);
      expect(isSvgUrl(undefined as any)).toBe(false);
    });

    it("should not match svg in middle of filename", () => {
      expect(isSvgUrl("https://example.com/mysvgfile.png")).toBe(false);
    });
  });

  describe("convertSvgToPngDataUri", () => {
    it("should return empty string for empty input", async () => {
      const result = await convertSvgToPngDataUri("");
      expect(result).toBe("");
    });

    it("should return original URL for non-SVG files", async () => {
      const url = "https://example.com/logo.png";
      const result = await convertSvgToPngDataUri(url);
      expect(result).toBe(url);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("should convert SVG to PNG data URI", async () => {
      const svgUrl = "https://example.com/logo.svg";
      const svgContent = '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>';
      const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47]); // PNG magic bytes

      mockFetch.mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(Buffer.from(svgContent).buffer),
      });

      mockSharp.mockReturnValue({
        resize: jest.fn().mockReturnThis(),
        png: jest.fn().mockReturnThis(),
        toBuffer: jest.fn().mockResolvedValue(pngBuffer),
      });

      const result = await convertSvgToPngDataUri(svgUrl);

      expect(result).toContain("data:image/png;base64,");
      expect(mockFetch).toHaveBeenCalledWith(svgUrl);
      expect(mockSharp).toHaveBeenCalled();
    });

    it("should cache converted images", async () => {
      const svgUrl = "https://example.com/logo.svg";
      const svgContent = '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>';
      const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

      mockFetch.mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(Buffer.from(svgContent).buffer),
      });

      mockSharp.mockReturnValue({
        resize: jest.fn().mockReturnThis(),
        png: jest.fn().mockReturnThis(),
        toBuffer: jest.fn().mockResolvedValue(pngBuffer),
      });

      // First call
      await convertSvgToPngDataUri(svgUrl);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Second call should use cache
      await convertSvgToPngDataUri(svgUrl);
      expect(mockFetch).toHaveBeenCalledTimes(1); // Still 1, used cache
    });

    it("should return original URL when fetch fails", async () => {
      const svgUrl = "https://example.com/logo.svg";

      mockFetch.mockResolvedValue({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });

      const result = await convertSvgToPngDataUri(svgUrl);
      expect(result).toBe(svgUrl); // Falls back to original URL
    });

    it("should return original URL when conversion throws error", async () => {
      const svgUrl = "https://example.com/logo.svg";

      mockFetch.mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(Buffer.from("<invalid>").buffer),
      });

      mockSharp.mockReturnValue({
        resize: jest.fn().mockReturnThis(),
        png: jest.fn().mockReturnThis(),
        toBuffer: jest.fn().mockRejectedValue(new Error("Invalid SVG")),
      });

      const result = await convertSvgToPngDataUri(svgUrl);
      expect(result).toBe(svgUrl);
    });

    it("should use default width when not specified", async () => {
      const svgUrl = "https://example.com/logo.svg";
      const svgContent = "<svg></svg>";
      const pngBuffer = Buffer.from([0x89, 0x50]);

      mockFetch.mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(Buffer.from(svgContent).buffer),
      });

      const mockResize = jest.fn().mockReturnThis();
      mockSharp.mockReturnValue({
        resize: mockResize,
        png: jest.fn().mockReturnThis(),
        toBuffer: jest.fn().mockResolvedValue(pngBuffer),
      });

      await convertSvgToPngDataUri(svgUrl);

      expect(mockResize).toHaveBeenCalledWith(
        expect.objectContaining({
          width: 400, // Default width
        })
      );
    });

    it("should use custom width when specified", async () => {
      const svgUrl = "https://example.com/logo.svg";
      const svgContent = "<svg></svg>";
      const pngBuffer = Buffer.from([0x89, 0x50]);

      mockFetch.mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(Buffer.from(svgContent).buffer),
      });

      const mockResize = jest.fn().mockReturnThis();
      mockSharp.mockReturnValue({
        resize: mockResize,
        png: jest.fn().mockReturnThis(),
        toBuffer: jest.fn().mockResolvedValue(pngBuffer),
      });

      await convertSvgToPngDataUri(svgUrl, { width: 800 });

      expect(mockResize).toHaveBeenCalledWith(
        expect.objectContaining({
          width: 800,
        })
      );
    });

    it("should use transparent background", async () => {
      const svgUrl = "https://example.com/logo.svg";
      const svgContent = "<svg></svg>";
      const pngBuffer = Buffer.from([0x89, 0x50]);

      mockFetch.mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(Buffer.from(svgContent).buffer),
      });

      const mockResize = jest.fn().mockReturnThis();
      mockSharp.mockReturnValue({
        resize: mockResize,
        png: jest.fn().mockReturnThis(),
        toBuffer: jest.fn().mockResolvedValue(pngBuffer),
      });

      await convertSvgToPngDataUri(svgUrl);

      expect(mockResize).toHaveBeenCalledWith(
        expect.objectContaining({
          background: { r: 255, g: 255, b: 255, alpha: 0 },
        })
      );
    });
  });

  describe("getEmailCompatibleLogoUrl", () => {
    it("should return null for null input", async () => {
      const result = await getEmailCompatibleLogoUrl(null);
      expect(result).toBeNull();
    });

    it("should return original URL for non-SVG images", async () => {
      const url = "https://example.com/logo.png";
      const result = await getEmailCompatibleLogoUrl(url);
      expect(result).toBe(url);
    });

    it("should convert SVG to PNG for email compatibility", async () => {
      const svgUrl = "https://example.com/logo.svg";
      const svgContent = "<svg></svg>";
      const pngBuffer = Buffer.from([0x89, 0x50]);

      mockFetch.mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(Buffer.from(svgContent).buffer),
      });

      mockSharp.mockReturnValue({
        resize: jest.fn().mockReturnThis(),
        png: jest.fn().mockReturnThis(),
        toBuffer: jest.fn().mockResolvedValue(pngBuffer),
      });

      const result = await getEmailCompatibleLogoUrl(svgUrl);
      expect(result).toContain("data:image/png;base64,");
    });

    it("should use 400px width for email logos", async () => {
      const svgUrl = "https://example.com/logo.svg";
      const svgContent = "<svg></svg>";
      const pngBuffer = Buffer.from([0x89, 0x50]);

      mockFetch.mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(Buffer.from(svgContent).buffer),
      });

      const mockResize = jest.fn().mockReturnThis();
      mockSharp.mockReturnValue({
        resize: mockResize,
        png: jest.fn().mockReturnThis(),
        toBuffer: jest.fn().mockResolvedValue(pngBuffer),
      });

      await getEmailCompatibleLogoUrl(svgUrl);

      expect(mockResize).toHaveBeenCalledWith(
        expect.objectContaining({
          width: 400,
        })
      );
    });
  });

  describe("clearImageCache", () => {
    it("should clear all cached images", async () => {
      const svgUrl = "https://example.com/logo.svg";
      const svgContent = "<svg></svg>";
      const pngBuffer = Buffer.from([0x89, 0x50]);

      mockFetch.mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(Buffer.from(svgContent).buffer),
      });

      mockSharp.mockReturnValue({
        resize: jest.fn().mockReturnThis(),
        png: jest.fn().mockReturnThis(),
        toBuffer: jest.fn().mockResolvedValue(pngBuffer),
      });

      // First call - should fetch
      await convertSvgToPngDataUri(svgUrl);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Second call - should use cache
      await convertSvgToPngDataUri(svgUrl);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Clear cache
      clearImageCache();

      // Third call - should fetch again
      await convertSvgToPngDataUri(svgUrl);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });
});
