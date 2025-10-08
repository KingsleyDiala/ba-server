import { getPuppeteerBrowser } from "./puppeteer-browser.js";
import { getPreviewText, getPageText } from "./document-translations.js";
import { PageSize, PageOrientation } from "../types/services/document-service.js";

/**
 * PDF Generation Utilities
 * Handles PDF generation for both documents and previews
 */

/**
 * Generate PDF for document using existing Puppeteer infrastructure
 */
export async function generateDocumentPDF(
  htmlContent: string,
  language: string = "en"
): Promise<Buffer> {
  // Use the same PDF generation pattern as invoice service
  const browser = await getPuppeteerBrowser();
  const page = await browser.newPage();

  // Get localized page text
  const pageText = getPageText(language);

  // Wrap content with proper HTML structure for page numbers
  const fullHtmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        @page {
          margin: 60px 20px 40px 20px;
        }
        body {
          font-family: Arial, sans-serif;
          font-size: 12px;
          line-height: 1.6;
          color: #333;
          margin: 0;
          padding: 0;
        }
        .document-content {
          padding: 20px;
        }
      </style>
    </head>
    <body>
      <div class="document-content">
        ${htmlContent}
      </div>
    </body>
    </html>
  `;

  await page.setContent(fullHtmlContent, { waitUntil: "networkidle0" });

  const pdfBuffer = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "60px", right: "20px", bottom: "40px", left: "20px" },
    displayHeaderFooter: true,
    headerTemplate: '<div style="font-size: 10px;"></div>',
    footerTemplate: `<div style="font-size: 10px; color: #666; width: 100%; text-align: right; padding-right: 20px;">${pageText} <span class="pageNumber"></span> / <span class="totalPages"></span></div>`,
  });

  await page.close();

  return Buffer.from(pdfBuffer);
}

/**
 * Generate PDF for preview with custom options
 */
export async function generatePreviewPDF(
  htmlContent: string,
  options: {
    pageSize: PageSize;
    orientation: PageOrientation;
    includePageNumbers?: boolean;
    language?: string;
  }
): Promise<Buffer> {
  const browser = await getPuppeteerBrowser();
  const page = await browser.newPage();

  // Get translation for preview watermark
  const language = options.language || "en";
  const previewText = getPreviewText(language);
  const pageText = getPageText(language);

  // Set enhanced HTML content with proper styling and page numbers
  const styledHtmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Document Preview</title>
      <style>
        @page { 
          size: ${options.pageSize} ${options.orientation}; 
          margin: 60px 20px ${options.includePageNumbers ? "40px" : "20px"} 20px;
        }
        body { 
          font-family: Arial, sans-serif; 
          font-size: 12px;
          line-height: 1.6; 
          color: #333; 
          margin: 0;
          padding: 0;
        }
        .preview-watermark {
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-45deg);
          font-size: 84px;
          font-weight: 900;
          color: rgba(255, 0, 0, 0.25);
          z-index: -1;
          pointer-events: none;
          user-select: none;
          text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.1);
        }
        .document-content {
          padding: 20px;
        }
      </style>
    </head>
    <body>
      <div class="preview-watermark">${previewText}</div>
      <div class="document-content">
        ${htmlContent}
      </div>
    </body>
    </html>
  `;

  await page.setContent(styledHtmlContent, { waitUntil: "networkidle0" });

  const pdfBuffer = await page.pdf({
    format: options.pageSize,
    landscape: options.orientation === "landscape",
    printBackground: true,
    margin: {
      top: "60px",
      right: "20px",
      bottom: options.includePageNumbers ? "40px" : "20px",
      left: "20px",
    },
    displayHeaderFooter: Boolean(options.includePageNumbers),
    headerTemplate: '<div style="font-size: 10px;"></div>',
    footerTemplate: options.includePageNumbers
      ? `<div style="font-size: 10px; color: #666; width: 100%; text-align: right; padding-right: 20px;">${pageText} <span class="pageNumber"></span> / <span class="totalPages"></span></div>`
      : '<div style="font-size: 10px;"></div>',
  });

  await page.close();

  return Buffer.from(pdfBuffer);
}
