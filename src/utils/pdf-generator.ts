import { getPuppeteerBrowser } from "./puppeteer-browser.js";
import { getPreviewText, getPageText } from "./document-translations.js";
import { PageSize, PageOrientation } from "../types/services/document-service.js";
import axios from "axios";

/**
 * PDF Generation Utilities
 * Handles PDF generation for both documents and previews
 */

// Simple in-memory cache for base64 converted images
const imageBase64Cache = new Map<string, { data: string; timestamp: number }>();
const CACHE_DURATION = 3600000; // 1 hour in milliseconds

// Clean up expired cache entries every 15 minutes
setInterval(() => {
  const now = Date.now();
  for (const [url, cache] of imageBase64Cache.entries()) {
    if (now - cache.timestamp > CACHE_DURATION) {
      imageBase64Cache.delete(url);
    }
  }
}, 900000); // 15 minutes

/**
 * Converts an image URL to base64 data URI with caching
 */
async function imageUrlToBase64(url: string): Promise<string | null> {
  try {
    // Check cache first
    const cached = imageBase64Cache.get(url);
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      return cached.data;
    }

    const response = await axios.get(url, {
      responseType: "arraybuffer",
      timeout: 5000, // Reduced to 5 second timeout
      maxContentLength: 5 * 1024 * 1024, // Max 5MB
    });

    const buffer = Buffer.from(response.data, "binary");
    const contentType = response.headers["content-type"] || "image/png";
    const base64 = buffer.toString("base64");
    const dataUri = `data:${contentType};base64,${base64}`;

    // Cache the result
    imageBase64Cache.set(url, { data: dataUri, timestamp: Date.now() });

    return dataUri;
  } catch (error: any) {
    console.error(`Failed to convert image URL to base64: ${error.message}`);
    return null;
  }
}

interface DocumentLayoutConfig {
  page_margins?: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  logo_file?: {
    url: string;
    file_name: string;
  };
  logo_type?: "SQUARE" | "HORIZONTAL" | "VERTICAL";
  logo_position?:
    | "TOP_LEFT"
    | "TOP_CENTER"
    | "TOP_RIGHT"
    | "HEADER_LEFT"
    | "HEADER_CENTER"
    | "HEADER_RIGHT";
}

/**
 * Generates header template with logo based on layout configuration
 */
async function generateHeaderTemplate(layoutConfig?: DocumentLayoutConfig): Promise<string> {
  if (!layoutConfig?.logo_file) {
    return '<div style="font-size: 10px;"></div>';
  }

  let headerContent = "";

  // Add logo if provided and position is in header
  if (layoutConfig.logo_file && layoutConfig.logo_position?.startsWith("HEADER_")) {
    const logoPosition = layoutConfig.logo_position;
    const logoStyle = generateLogoStyle(layoutConfig.logo_type, logoPosition);

    // Convert logo URL to base64 for header/footer templates
    const logoBase64 = await imageUrlToBase64(layoutConfig.logo_file.url);

    if (logoBase64) {
      // Increased logo size by 50%: max-height from 40px to 60px, max-width from 200px to 300px
      headerContent += `<img src="${logoBase64}" alt="Logo" style="${logoStyle} max-height: 60px; max-width: 300px;" />`;
    }
  }

  if (!headerContent) {
    return '<div style="font-size: 10px;"></div>';
  }

  // Determine flex justification based on position
  // Header needs padding on both sides to match body content (40px page margin + 20px content padding = 60px total)
  const headerPadding = "padding-left: 60px; padding-right: 60px;";
  let justifyContent = "flex-start"; // left

  if (layoutConfig.logo_position?.includes("CENTER")) {
    justifyContent = "center";
  } else if (layoutConfig.logo_position?.includes("RIGHT")) {
    justifyContent = "flex-end";
  }

  return `<div style="font-size: 10px; width: 100%; height: 80px; display: flex; align-items: center; justify-content: ${justifyContent}; ${headerPadding}">${headerContent}</div>`;
}

/**
 * Generates logo CSS style based on type and position
 */
function generateLogoStyle(logoType?: string, logoPosition?: string): string {
  let style = "";

  // For header positions, we don't need text-align since parent uses flexbox
  if (logoPosition?.startsWith("HEADER_")) {
    style += "display: inline-block;";
  } else {
    // For body positions (TOP_*), use proper alignment
    if (logoPosition?.includes("LEFT")) {
      style += "text-align: left; display: block;";
    } else if (logoPosition?.includes("CENTER")) {
      style += "text-align: center; display: block;";
    } else if (logoPosition?.includes("RIGHT")) {
      style += "text-align: right; display: block;";
    }
  }

  // Size constraints based on logo type
  if (logoType === "HORIZONTAL") {
    style += " max-width: 200px; max-height: 60px;";
  } else if (logoType === "VERTICAL") {
    style += " max-width: 80px; max-height: 120px;";
  } else {
    style += " max-width: 100px; max-height: 100px;";
  }

  return style;
}

/**
 * Generates body content with logo for non-header positions
 */
async function generateBodyWithLogo(
  htmlContent: string,
  layoutConfig?: DocumentLayoutConfig
): Promise<string> {
  // Skip body logo if no logo file or if logo position is in header
  if (!layoutConfig?.logo_file || layoutConfig.logo_position?.startsWith("HEADER_")) {
    return htmlContent;
  }

  const logoPosition = layoutConfig.logo_position || "TOP_LEFT";
  const logoStyle = generateLogoStyle(layoutConfig.logo_type, logoPosition);

  // Convert logo URL to base64
  const logoBase64 = await imageUrlToBase64(layoutConfig.logo_file.url);

  if (!logoBase64) {
    return htmlContent;
  }

  const logoHtml = `
    <div style="${logoStyle} margin-bottom: 20px;">
      <img src="${logoBase64}" alt="Logo" style="max-height: 80px; max-width: 250px; display: inline-block;" />
    </div>
  `;

  return logoHtml + htmlContent;
}

/**
 * Generate PDF for document using existing Puppeteer infrastructure with layout configuration
 */
export async function generateDocumentPDF(
  htmlContent: string,
  language: string = "en",
  layoutConfig?: DocumentLayoutConfig
): Promise<Buffer> {
  // Use the same PDF generation pattern as invoice service
  const browser = await getPuppeteerBrowser();
  const page = await browser.newPage();

  // Get localized page text
  const pageText = getPageText(language);

  // Use layout configuration margins or defaults
  const defaultMargins = {
    top: 72, // 1 inch
    right: 72,
    bottom: 72,
    left: 72,
  };

  const margins = {
    top: layoutConfig?.page_margins?.top ?? defaultMargins.top,
    right: layoutConfig?.page_margins?.right ?? defaultMargins.right,
    bottom: layoutConfig?.page_margins?.bottom ?? defaultMargins.bottom,
    left: layoutConfig?.page_margins?.left ?? defaultMargins.left,
  };

  // Generate header template with logo and custom content
  const headerTemplate = await generateHeaderTemplate(layoutConfig);

  // Generate body content with logo if not in header
  const bodyContent = await generateBodyWithLogo(htmlContent, layoutConfig);

  // Wrap content with proper HTML structure for page numbers
  const fullHtmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        @page {
          margin: ${margins.top}pt ${margins.right}pt ${margins.bottom}pt ${margins.left}pt;
        }
        body {
          font-family: Arial, sans-serif;
          font-size: 12px;
          line-height: 1.6;
          color: #333;
          margin: 0;
          padding: 0;
        }
        
        /* Enhanced formatting for proper line breaks and spacing */
        br {
          display: block;
          margin: 0.5em 0;
          line-height: 1.2;
        }
        
        p {
          margin: 0.8em 0;
          line-height: 1.6;
        }
        
        /* Ensure first paragraph has proper top margin */
        p:first-child {
          margin-top: 0;
        }
        
        /* Ensure last paragraph has proper bottom margin */
        p:last-child {
          margin-bottom: 0;
        }
        
        /* Handle consecutive breaks */
        br + br {
          margin-top: 0.3em;
        }
        
        /* Headings spacing */
        h1, h2, h3, h4, h5, h6 {
          margin: 1.2em 0 0.8em 0;
          line-height: 1.4;
        }

        /* Remove top margin from first element on first page */
        .document-content > h1:first-child,
        .document-content > h2:first-child,
        .document-content > h3:first-child,
        .document-content > h4:first-child,
        .document-content > h5:first-child,
        .document-content > h6:first-child,
        .document-content > p:first-child {
          margin-top: 0;
        }
        
        /* List spacing */
        ul, ol {
          margin: 0.8em 0;
          padding-left: 1.5em;
        }
        
        li {
          margin: 0.3em 0;
          line-height: 1.6;
        }
        
        /* Table spacing */
        table {
          border-collapse: collapse;
          margin: 1em 0;
          width: 100%;
        }
        
        td, th {
          padding: 0.5em;
          vertical-align: top;
          line-height: 1.4;
        }
        
        /* Blockquote spacing */
        blockquote {
          margin: 1em 0;
          padding: 0.8em 1.2em;
          border-left: 4px solid #ddd;
        }
        
        .document-content {
          padding: 20px;
        }
      </style>
    </head>
    <body>
      <div class="document-content">
        ${bodyContent}
      </div>
    </body>
    </html>
  `;

  // Since we're using base64 embedded images, we don't need to wait for network requests
  await page.setContent(fullHtmlContent, {
    waitUntil: "load",
    timeout: 15000, // 15 second timeout
  });

  const pdfBuffer = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: {
      top: `${margins.top}px`,
      right: `${margins.right}px`,
      bottom: `${margins.bottom}px`,
      left: `${margins.left}px`,
    },
    displayHeaderFooter: true,
    headerTemplate,
    footerTemplate: `<div style="font-size: 10px; color: #666; width: 100%; text-align: right; padding-left: 60px; padding-right: 60px;">${pageText} <span class="pageNumber"></span> / <span class="totalPages"></span></div>`,
    timeout: 20000, // 20 second timeout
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
    layoutConfig?: DocumentLayoutConfig;
  }
): Promise<Buffer> {
  const browser = await getPuppeteerBrowser();
  const page = await browser.newPage();

  // Get translation for preview watermark
  const language = options.language || "en";
  const previewText = getPreviewText(language);
  const pageText = getPageText(language);

  // Use layout configuration margins or defaults
  const defaultMargins = {
    top: 100, // Higher default for header
    right: 40,
    bottom: 60,
    left: 40,
  };

  const margins = {
    top: options.layoutConfig?.page_margins?.top ?? defaultMargins.top,
    right: options.layoutConfig?.page_margins?.right ?? defaultMargins.right,
    bottom: options.layoutConfig?.page_margins?.bottom ?? defaultMargins.bottom,
    left: options.layoutConfig?.page_margins?.left ?? defaultMargins.left,
  };

  // Adjust bottom margin for page numbers
  const bottomMargin = options.includePageNumbers
    ? Math.max(margins.bottom, 60) // At least 60px for page numbers
    : margins.bottom;

  // Generate header template with logo based on layout configuration
  const headerTemplate = await generateHeaderTemplate(options.layoutConfig);

  // Generate body content with logo if not in header
  const bodyContent = await generateBodyWithLogo(htmlContent, options.layoutConfig);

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
          margin: ${margins.top}pt ${margins.right}pt ${bottomMargin}pt ${margins.left}pt;
        }
        body { 
          font-family: Arial, sans-serif; 
          font-size: 12px;
          line-height: 1.6; 
          color: #333; 
          margin: 0;
          padding: 0;
        }
        
        /* Enhanced formatting for proper line breaks and spacing */
        br {
          display: block;
          margin: 0.5em 0;
          line-height: 1.2;
        }
        
        p {
          margin: 0.8em 0;
          line-height: 1.6;
        }
        
        /* Ensure first paragraph has proper top margin */
        p:first-child {
          margin-top: 0;
        }
        
        /* Ensure last paragraph has proper bottom margin */
        p:last-child {
          margin-bottom: 0;
        }
        
        /* Handle consecutive breaks */
        br + br {
          margin-top: 0.3em;
        }
        
        /* Headings spacing */
        h1, h2, h3, h4, h5, h6 {
          margin: 1.2em 0 0.8em 0;
          line-height: 1.4;
        }

        /* Remove top margin from first element on first page */
        .document-content > h1:first-child,
        .document-content > h2:first-child,
        .document-content > h3:first-child,
        .document-content > h4:first-child,
        .document-content > h5:first-child,
        .document-content > h6:first-child,
        .document-content > p:first-child {
          margin-top: 0;
        }
        
        /* List spacing */
        ul, ol {
          margin: 0.8em 0;
          padding-left: 1.5em;
        }
        
        li {
          margin: 0.3em 0;
          line-height: 1.6;
        }
        
        /* Table spacing */
        table {
          border-collapse: collapse;
          margin: 1em 0;
          width: 100%;
        }
        
        td, th {
          padding: 0.5em;
          vertical-align: top;
          line-height: 1.4;
        }
        
        /* Blockquote spacing */
        blockquote {
          margin: 1em 0;
          padding: 0.8em 1.2em;
          border-left: 4px solid #ddd;
        }
        
        .preview-watermark {
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-45deg);
          font-size: 84px;
          font-weight: 900;
          color: rgba(255, 0, 0, 0.08);
          background: none !important;
          background-color: rgba(0, 0, 0, 0) !important;
          background-image: none !important;
          border: none !important;
          box-shadow: none !important;
          outline: none !important;
          z-index: -1;
          pointer-events: none;
          user-select: none;
          text-shadow: none;
          -webkit-appearance: none;
          -moz-appearance: none;
          appearance: none;
          -webkit-text-fill-color: rgba(255, 0, 0, 0.08);
          -webkit-text-stroke: 0.5px rgba(255, 0, 0, 0.06);
        }
        .document-content {
          padding: 20px;
        }
      </style>
    </head>
    <body>
      <div class="preview-watermark">${previewText}</div>
      <div class="document-content">
        ${bodyContent}
      </div>
    </body>
    </html>
  `;
  // Since we're using base64 embedded images, we don't need to wait for network requests
  // Use 'load' instead of 'networkidle0' for faster rendering
  await page.setContent(styledHtmlContent, {
    waitUntil: "load",
    timeout: 15000, // 15 second timeout
  });

  const pdfBuffer = await page.pdf({
    format: options.pageSize,
    landscape: options.orientation === "landscape",
    printBackground: true,
    margin: {
      top: `${margins.top}px`,
      right: `${margins.right}px`,
      bottom: `${bottomMargin}px`,
      left: `${margins.left}px`,
    },
    displayHeaderFooter:
      Boolean(options.includePageNumbers) ||
      Boolean(
        options.layoutConfig?.logo_file &&
        options.layoutConfig?.logo_position?.startsWith("HEADER_")
      ),
    headerTemplate: headerTemplate,
    footerTemplate: options.includePageNumbers
      ? `<div style="font-size: 10px; color: #666; width: 100%; text-align: right; padding-left: 60px; padding-right: 60px;">${pageText} <span class="pageNumber"></span> / <span class="totalPages"></span></div>`
      : '<div style="font-size: 10px;"></div>',
    timeout: 20000, // 20 second timeout for PDF generation
  });

  await page.close();

  return Buffer.from(pdfBuffer);
}
