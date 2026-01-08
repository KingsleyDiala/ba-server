import { jest } from "@jest/globals";

// Mock page object
const mockPage = {
  setContent: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
  pdf: jest.fn<() => Promise<Uint8Array>>().mockResolvedValue(new Uint8Array([80, 68, 70])), // "PDF" bytes
  close: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
};

// Mock browser object
const mockBrowser = {
  newPage: jest.fn<() => Promise<typeof mockPage>>().mockResolvedValue(mockPage),
};

// Mock puppeteer-browser
jest.unstable_mockModule("../../../src/utils/puppeteer-browser.js", () => ({
  getPuppeteerBrowser: jest.fn<() => Promise<typeof mockBrowser>>().mockResolvedValue(mockBrowser),
}));

// Mock document-translations
jest.unstable_mockModule("../../../src/utils/document-translations.js", () => ({
  getPreviewText: jest.fn<(lang: string) => string>((lang) => (lang === "de" ? "VORSCHAU" : "PREVIEW")),
  getPageText: jest.fn<(lang: string) => string>((lang) => (lang === "de" ? "Seite" : "Page")),
}));

// Mock axios for image URL conversion
const mockAxiosGet = jest.fn<() => Promise<{ data: ArrayBuffer; headers: Record<string, string> }>>();

jest.unstable_mockModule("axios", () => ({
  __esModule: true,
  default: {
    get: mockAxiosGet,
  },
}));

let generateDocumentPDF: typeof import("../../../src/utils/pdf-generator").generateDocumentPDF;
let generatePreviewPDF: typeof import("../../../src/utils/pdf-generator").generatePreviewPDF;

beforeAll(async () => {
  const module = await import("../../../src/utils/pdf-generator.js");
  generateDocumentPDF = module.generateDocumentPDF;
  generatePreviewPDF = module.generatePreviewPDF;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockPage.setContent.mockResolvedValue(undefined);
  mockPage.pdf.mockResolvedValue(new Uint8Array([80, 68, 70]));
  mockPage.close.mockResolvedValue(undefined);
  mockBrowser.newPage.mockResolvedValue(mockPage);

  // Reset axios mock
  mockAxiosGet.mockResolvedValue({
    data: Buffer.from("fake-image-data"),
    headers: { "content-type": "image/png" },
  });
});

describe("pdf-generator", () => {
  // ==========================================================================
  // generateDocumentPDF tests
  // ==========================================================================
  describe("generateDocumentPDF", () => {
    it("should generate a PDF buffer from HTML content", async () => {
      const html = "<p>Test document content</p>";

      const result = await generateDocumentPDF(html);

      expect(result).toBeInstanceOf(Buffer);
      expect(mockBrowser.newPage).toHaveBeenCalled();
      expect(mockPage.setContent).toHaveBeenCalled();
      expect(mockPage.pdf).toHaveBeenCalled();
      expect(mockPage.close).toHaveBeenCalled();
    });

    it("should use default English language when not specified", async () => {
      const html = "<p>Content</p>";

      await generateDocumentPDF(html);

      // The page text should be "Page" for English
      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          footerTemplate: expect.stringContaining("Page"),
        })
      );
    });

    it("should use German language when specified", async () => {
      const html = "<p>Content</p>";

      await generateDocumentPDF(html, "de");

      // The page text should be "Seite" for German
      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          footerTemplate: expect.stringContaining("Seite"),
        })
      );
    });

    it("should wrap content in proper HTML structure", async () => {
      const html = "<p>Test</p>";

      await generateDocumentPDF(html);

      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.stringContaining("<!DOCTYPE html>"),
        expect.any(Object)
      );
      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.stringContaining("<p>Test</p>"),
        expect.any(Object)
      );
    });

    it("should include CSS styling in the document", async () => {
      const html = "<p>Test</p>";

      await generateDocumentPDF(html);

      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.stringContaining("font-family: Arial, sans-serif"),
        expect.any(Object)
      );
    });

    it("should use A4 format for PDF", async () => {
      const html = "<p>Test</p>";

      await generateDocumentPDF(html);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          format: "A4",
        })
      );
    });

    it("should enable printBackground", async () => {
      const html = "<p>Test</p>";

      await generateDocumentPDF(html);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          printBackground: true,
        })
      );
    });

    it("should display header and footer", async () => {
      const html = "<p>Test</p>";

      await generateDocumentPDF(html);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          displayHeaderFooter: true,
        })
      );
    });

    it("should include page numbers in footer", async () => {
      const html = "<p>Test</p>";

      await generateDocumentPDF(html);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          footerTemplate: expect.stringContaining("pageNumber"),
        })
      );
      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          footerTemplate: expect.stringContaining("totalPages"),
        })
      );
    });

    it("should use default margins when no layout config provided", async () => {
      const html = "<p>Test</p>";

      await generateDocumentPDF(html);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          margin: expect.objectContaining({
            top: "72px",
            right: "72px",
            bottom: "72px",
            left: "72px",
          }),
        })
      );
    });

    it("should use custom margins from layout config", async () => {
      const html = "<p>Test</p>";
      const layoutConfig = {
        page_margins: {
          top: 50,
          right: 40,
          bottom: 60,
          left: 40,
        },
      };

      await generateDocumentPDF(html, "en", layoutConfig);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          margin: expect.objectContaining({
            top: "50px",
            right: "40px",
            bottom: "60px",
            left: "40px",
          }),
        })
      );
    });

    it("should close the page after PDF generation", async () => {
      const html = "<p>Test</p>";

      await generateDocumentPDF(html);

      expect(mockPage.close).toHaveBeenCalledTimes(1);
    });

    it("should set content with load wait option", async () => {
      const html = "<p>Test</p>";

      await generateDocumentPDF(html);

      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          waitUntil: "load",
        })
      );
    });

    it("should include document-content wrapper class", async () => {
      const html = "<p>Test</p>";

      await generateDocumentPDF(html);

      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.stringContaining('class="document-content"'),
        expect.any(Object)
      );
    });

    describe("with logo configuration", () => {
      it("should generate header with logo in HEADER_LEFT position", async () => {
        mockAxiosGet.mockResolvedValue({
          data: Buffer.from("fake-image"),
          headers: { "content-type": "image/png" },
        });

        const layoutConfig = {
          logo_file: {
            url: "https://example.com/logo.png",
            file_name: "logo.png",
          },
          logo_position: "HEADER_LEFT" as const,
          logo_type: "SQUARE" as const,
        };

        await generateDocumentPDF("<p>Test</p>", "en", layoutConfig);

        // Should have called axios to fetch image
        expect(mockAxiosGet).toHaveBeenCalledWith(
          "https://example.com/logo.png",
          expect.objectContaining({
            responseType: "arraybuffer",
          })
        );
      });

      it("should generate header with logo in HEADER_CENTER position", async () => {
        mockAxiosGet.mockResolvedValue({
          data: Buffer.from("fake-image"),
          headers: { "content-type": "image/png" },
        });

        const layoutConfig = {
          logo_file: {
            url: "https://example.com/logo-center.png",
            file_name: "logo-center.png",
          },
          logo_position: "HEADER_CENTER" as const,
        };

        await generateDocumentPDF("<p>Test</p>", "en", layoutConfig);

        expect(mockAxiosGet).toHaveBeenCalled();
      });

      it("should generate header with logo in HEADER_RIGHT position", async () => {
        mockAxiosGet.mockResolvedValue({
          data: Buffer.from("fake-image"),
          headers: { "content-type": "image/png" },
        });

        const layoutConfig = {
          logo_file: {
            url: "https://example.com/logo-right.png",
            file_name: "logo-right.png",
          },
          logo_position: "HEADER_RIGHT" as const,
        };

        await generateDocumentPDF("<p>Test</p>", "en", layoutConfig);

        expect(mockAxiosGet).toHaveBeenCalled();
      });

      it("should embed logo in body for TOP_LEFT position", async () => {
        mockAxiosGet.mockResolvedValue({
          data: Buffer.from("fake-image"),
          headers: { "content-type": "image/png" },
        });

        const layoutConfig = {
          logo_file: {
            url: "https://example.com/logo-top-left.png",
            file_name: "logo-top-left.png",
          },
          logo_position: "TOP_LEFT" as const,
        };

        await generateDocumentPDF("<p>Test</p>", "en", layoutConfig);

        // Should include logo in body content
        expect(mockPage.setContent).toHaveBeenCalledWith(
          expect.stringContaining("data:image/png;base64"),
          expect.any(Object)
        );
      });

      it("should handle logo fetch failure gracefully", async () => {
        mockAxiosGet.mockRejectedValue(new Error("Network error"));

        const layoutConfig = {
          logo_file: {
            url: "https://example.com/logo-error.png",
            file_name: "logo-error.png",
          },
          logo_position: "TOP_LEFT" as const,
        };

        // Should not throw
        const result = await generateDocumentPDF("<p>Test</p>", "en", layoutConfig);
        expect(result).toBeInstanceOf(Buffer);
      });

      it("should use HORIZONTAL logo style", async () => {
        mockAxiosGet.mockResolvedValue({
          data: Buffer.from("fake-image"),
          headers: { "content-type": "image/png" },
        });

        const layoutConfig = {
          logo_file: {
            url: "https://example.com/logo-horizontal.png",
            file_name: "logo-horizontal.png",
          },
          logo_position: "TOP_CENTER" as const,
          logo_type: "HORIZONTAL" as const,
        };

        await generateDocumentPDF("<p>Test</p>", "en", layoutConfig);

        expect(mockAxiosGet).toHaveBeenCalled();
      });

      it("should use VERTICAL logo style", async () => {
        mockAxiosGet.mockResolvedValue({
          data: Buffer.from("fake-image"),
          headers: { "content-type": "image/png" },
        });

        const layoutConfig = {
          logo_file: {
            url: "https://example.com/logo-vertical.png",
            file_name: "logo-vertical.png",
          },
          logo_position: "TOP_RIGHT" as const,
          logo_type: "VERTICAL" as const,
        };

        await generateDocumentPDF("<p>Test</p>", "en", layoutConfig);

        expect(mockAxiosGet).toHaveBeenCalled();
      });

      it("should return empty header template when no logo config", async () => {
        await generateDocumentPDF("<p>Test</p>", "en", {});

        // Header template should be minimal
        expect(mockPage.pdf).toHaveBeenCalledWith(
          expect.objectContaining({
            headerTemplate: expect.stringContaining('font-size: 10px'),
          })
        );
      });
    });
  });

  // ==========================================================================
  // generatePreviewPDF tests
  // ==========================================================================
  describe("generatePreviewPDF", () => {
    it("should generate a preview PDF with watermark", async () => {
      const html = "<p>Preview content</p>";

      const result = await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
      });

      expect(result).toBeInstanceOf(Buffer);
      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.stringContaining("preview-watermark"),
        expect.any(Object)
      );
    });

    it("should include English preview watermark text", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
        language: "en",
      });

      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.stringContaining("PREVIEW"),
        expect.any(Object)
      );
    });

    it("should include German preview watermark text", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
        language: "de",
      });

      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.stringContaining("VORSCHAU"),
        expect.any(Object)
      );
    });

    it("should use specified page size", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "Letter",
        orientation: "portrait",
      });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          format: "Letter",
        })
      );
    });

    it("should use portrait orientation", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
      });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          landscape: false,
        })
      );
    });

    it("should use landscape orientation", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "landscape",
      });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          landscape: true,
        })
      );
    });

    it("should include page numbers when requested", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
        includePageNumbers: true,
      });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          displayHeaderFooter: true,
          footerTemplate: expect.stringContaining("pageNumber"),
        })
      );
    });

    it("should not include page numbers in footer when not requested", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
        includePageNumbers: false,
      });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          footerTemplate: expect.not.stringContaining("pageNumber"),
        })
      );
    });

    it("should use default margins when no layout config", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
      });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          margin: expect.objectContaining({
            top: "100px",
            left: "40px",
            right: "40px",
          }),
        })
      );
    });

    it("should use custom margins from layout config", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
        layoutConfig: {
          page_margins: {
            top: 80,
            right: 50,
            bottom: 50,
            left: 50,
          },
        },
      });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          margin: expect.objectContaining({
            top: "80px",
            right: "50px",
            left: "50px",
          }),
        })
      );
    });

    it("should ensure minimum bottom margin for page numbers", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
        includePageNumbers: true,
        layoutConfig: {
          page_margins: {
            top: 50,
            right: 40,
            bottom: 30, // Less than minimum 60
            left: 40,
          },
        },
      });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          margin: expect.objectContaining({
            bottom: "60px", // Should be at least 60px
          }),
        })
      );
    });

    it("should close the page after PDF generation", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
      });

      expect(mockPage.close).toHaveBeenCalledTimes(1);
    });

    it("should enable printBackground for preview", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
      });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          printBackground: true,
        })
      );
    });

    it("should include watermark CSS styling", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
      });

      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.stringContaining("transform: translate(-50%, -50%) rotate(-45deg)"),
        expect.any(Object)
      );
    });

    it("should set content with load wait option", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
      });

      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          waitUntil: "load",
        })
      );
    });

    it("should default to English language when not specified", async () => {
      const html = "<p>Content</p>";

      await generatePreviewPDF(html, {
        pageSize: "A4",
        orientation: "portrait",
      });

      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.stringContaining("PREVIEW"),
        expect.any(Object)
      );
    });

    describe("with logo configuration", () => {
      it("should include logo in header for HEADER positions", async () => {
        mockAxiosGet.mockResolvedValue({
          data: Buffer.from("fake-image"),
          headers: { "content-type": "image/png" },
        });

        await generatePreviewPDF("<p>Test</p>", {
          pageSize: "A4",
          orientation: "portrait",
          layoutConfig: {
            logo_file: {
              url: "https://example.com/preview-logo-header.png",
              file_name: "preview-logo-header.png",
            },
            logo_position: "HEADER_CENTER",
          },
        });

        expect(mockAxiosGet).toHaveBeenCalled();
        expect(mockPage.pdf).toHaveBeenCalledWith(
          expect.objectContaining({
            displayHeaderFooter: true,
          })
        );
      });

      it("should include logo in body for TOP positions", async () => {
        mockAxiosGet.mockResolvedValue({
          data: Buffer.from("fake-image"),
          headers: { "content-type": "image/jpeg" },
        });

        await generatePreviewPDF("<p>Test</p>", {
          pageSize: "A4",
          orientation: "portrait",
          layoutConfig: {
            logo_file: {
              url: "https://example.com/preview-logo-top.jpg",
              file_name: "preview-logo-top.jpg",
            },
            logo_position: "TOP_LEFT",
          },
        });

        expect(mockPage.setContent).toHaveBeenCalledWith(
          expect.stringContaining("data:image/jpeg;base64"),
          expect.any(Object)
        );
      });
    });
  });
});
