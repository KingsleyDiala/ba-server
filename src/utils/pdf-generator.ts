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
export async function imageUrlToBase64(url: string): Promise<string | null> {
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

/** System font stack with Inter as preferred (loaded via Google Fonts when available) */
const FONT_FAMILY =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

/** Google Fonts link tag for Inter — used in server-side HTML for Puppeteer rendering */
const INTER_FONT_LINK =
  '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">';

/**
 * Shared document CSS used by all three generators (PDF, preview HTML, preview PDF).
 * Single source of truth — prevents style drift between outputs.
 */
function getDocumentCSS(): string {
  return `
    /* Enhanced formatting for proper line breaks and spacing */
    br {
      display: block;
      margin: 0.4em 0;
      line-height: 1.2;
    }

    p {
      margin: 0.6em 0;
      line-height: 1.5;
    }

    p:first-child {
      margin-top: 0;
    }

    p:last-child {
      margin-bottom: 0;
    }

    br + br {
      margin-top: 0.3em;
    }

    /* Heading hierarchy with clear size differentiation */
    h1 { font-size: 22px; margin: 0.8em 0 0.5em 0; line-height: 1.3; font-weight: 700; }
    h2 { font-size: 18px; margin: 0.7em 0 0.4em 0; line-height: 1.3; font-weight: 700; }
    h3 { font-size: 15px; margin: 0.6em 0 0.3em 0; line-height: 1.3; font-weight: 600; }
    h4 { font-size: 13px; margin: 0.5em 0 0.2em 0; line-height: 1.3; font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; color: #555; }
    h5 { font-size: 12px; margin: 0.5em 0 0.2em 0; line-height: 1.3; font-weight: 600; }
    h6 { font-size: 11px; margin: 0.5em 0 0.2em 0; line-height: 1.3; font-weight: 600; }

    /* Remove top margin from first element */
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
      margin: 0.6em 0;
      padding-left: 1.5em;
    }

    li {
      margin: 0.2em 0;
      line-height: 1.5;
    }

    /* Modern table styling with rounded corners */
    table {
      border-collapse: separate;
      border-spacing: 0;
      margin: 0.6em 0;
      width: 100%;
      font-size: 11px;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      overflow: hidden;
    }

    th {
      background-color: #f3f4f6;
      font-weight: 600;
      text-align: left;
      padding: 8px 12px;
      border-bottom: 1px solid #e5e7eb;
      border-right: 1px solid #e5e7eb;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #6b7280;
    }

    th:last-child {
      border-right: none;
    }

    td {
      padding: 7px 12px;
      border-bottom: 1px solid #e5e7eb;
      border-right: 1px solid #e5e7eb;
      vertical-align: top;
      line-height: 1.4;
    }

    td:last-child {
      border-right: none;
    }

    tr:last-child td {
      border-bottom: none;
    }

    tr:nth-child(even) td {
      background-color: #fafafa;
    }

    tr {
      page-break-inside: avoid;
    }

    /* Horizontal rule */
    hr {
      border: none;
      border-top: 1px solid #d1d5db;
      margin: 0.8em 0;
    }

    /* Blockquote spacing */
    blockquote {
      margin: 0.8em 0;
      padding: 0.6em 1em;
      border-left: 3px solid #d1d5db;
      color: #555;
    }

    .document-content {
      padding: 0 20px 20px 20px;
    }
  `;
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

  // Use layout configuration margins or defaults (matching preview defaults)
  const defaultMargins = {
    top: 100,
    right: 40,
    bottom: 60,
    left: 40,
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
      ${INTER_FONT_LINK}
      <style>
        @page {
          margin: ${margins.top}pt ${margins.right}pt ${margins.bottom}pt ${margins.left}pt;
        }
        body {
          font-family: ${FONT_FAMILY};
          font-size: 12px;
          line-height: 1.6;
          color: #333;
          margin: 0;
          padding: 0;
        }
        ${getDocumentCSS()}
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
 * Generate styled HTML for preview (matches what Puppeteer renders for PDF)
 */
export async function generatePreviewHTML(
  htmlContent: string,
  options: {
    pageSize?: string;
    orientation?: string;
    language?: string;
    layoutConfig?: DocumentLayoutConfig;
    includePageNumbers?: boolean;
  }
): Promise<string> {
  const language = options.language || "en";
  const previewText = getPreviewText(language);
  const pageText = getPageText(language);
  const orientation = options.orientation || "portrait";

  const defaultMargins = {
    top: 100,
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

  // Generate body content with logo if applicable (for TOP_* positions)
  const bodyContent = await generateBodyWithLogo(htmlContent, options.layoutConfig);

  // Build header HTML for HEADER_* positions (rendered inside margin area, like Puppeteer)
  let headerInnerHtml = "";
  const hasHeaderLogo =
    options.layoutConfig?.logo_file && options.layoutConfig?.logo_position?.startsWith("HEADER_");

  if (hasHeaderLogo) {
    const logoPosition = options.layoutConfig!.logo_position!;
    const logoStyle = generateLogoStyle(options.layoutConfig!.logo_type, logoPosition);
    const logoBase64 = await imageUrlToBase64(options.layoutConfig!.logo_file!.url);

    if (logoBase64) {
      let justifyContent = "flex-start";
      if (logoPosition.includes("CENTER")) {
        justifyContent = "center";
      } else if (logoPosition.includes("RIGHT")) {
        justifyContent = "flex-end";
      }

      headerInnerHtml = `<div style="width: 100%; height: 100%; display: flex; align-items: center; justify-content: ${justifyContent}; padding-left: 60px; padding-right: 60px;">
        <img src="${logoBase64}" alt="Logo" style="${logoStyle} max-height: 60px; max-width: 300px;" />
      </div>`;
    }
  }

  const showHeaderFooter = Boolean(options.includePageNumbers) || Boolean(hasHeaderLogo);

  // Build footer HTML (page numbers, like Puppeteer)
  const showPageNumbers = Boolean(options.includePageNumbers);

  // A4 dimensions in px at 96dpi: 794 x 1123
  const pageWidth = orientation === "landscape" ? 1123 : 794;
  const pageHeight = orientation === "landscape" ? 794 : 1123;
  // Content area is the page minus margins (matching Puppeteer behavior)
  const contentAreaHeight = pageHeight - margins.top - margins.bottom;

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Document Preview</title>
      ${INTER_FONT_LINK}
      <style>
        * { box-sizing: border-box; }
        html, body {
          margin: 0;
          padding: 0;
          background: #e5e7eb;
          font-family: ${FONT_FAMILY};
          font-size: 12px;
          line-height: 1.6;
          color: #333;
        }

        /*
         * Page layout simulating Puppeteer PDF rendering:
         * - The .page is the full paper sheet
         * - .page-header sits in the top margin area (position: absolute)
         * - .page-footer sits in the bottom margin area (position: absolute)
         * - .page-content-area is the body content area (positioned via margins)
         * This mirrors how Puppeteer renders: margins define the content area,
         * headers/footers render within the margin space.
         */
        .page {
          position: relative;
          width: ${pageWidth}px;
          min-height: ${pageHeight}px;
          margin: 24px auto;
          background: #fff;
          box-shadow: 0 2px 8px rgba(0,0,0,0.15);
          overflow: hidden;
        }

        /* Header area: positioned in the top margin */
        .page-header {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: ${margins.top}px;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          z-index: 2;
        }
        .page-header-inner {
          width: 100%;
          height: 100%;
        }

        /* Footer area: positioned in the bottom margin */
        .page-footer {
          position: absolute;
          bottom: 0;
          left: 0;
          right: 0;
          height: ${margins.bottom}px;
          display: flex;
          align-items: flex-end;
          justify-content: flex-end;
          padding: 0 60px 10px 60px;
          overflow: hidden;
          z-index: 2;
          font-size: 10px;
          color: #666;
        }

        /* Content area: matches Puppeteer's margin-bounded content region */
        .page-content-area {
          position: relative;
          margin: ${margins.top}px ${margins.right}px ${margins.bottom}px ${margins.left}px;
          min-height: ${contentAreaHeight}px;
          z-index: 1;
        }

        /* Override .document-content from shared CSS — preview needs relative positioning, no padding */
        .document-content {
          position: relative;
          padding: 0;
        }

        ${getDocumentCSS()}

        .preview-watermark {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-45deg);
          font-size: 84px;
          font-weight: 900;
          color: rgba(255, 0, 0, 0.08);
          z-index: 100;
          pointer-events: none;
          user-select: none;
        }

        /* Margin guides — subtle lines showing where margins are */
        .page-margin-guide-top {
          position: absolute;
          top: ${margins.top}px;
          left: 0;
          right: 0;
          border-top: 1px dashed rgba(0,0,0,0.06);
          z-index: 3;
          pointer-events: none;
        }
        .page-margin-guide-bottom {
          position: absolute;
          bottom: ${margins.bottom}px;
          left: 0;
          right: 0;
          border-top: 1px dashed rgba(0,0,0,0.06);
          z-index: 3;
          pointer-events: none;
        }
      </style>
    </head>
    <body>
      <div class="page" id="page-1">
        <div class="preview-watermark">${previewText}</div>
        <div class="page-margin-guide-top"></div>
        <div class="page-margin-guide-bottom"></div>
        ${showHeaderFooter ? `<div class="page-header"><div class="page-header-inner">${headerInnerHtml}</div></div>` : ""}
        ${showHeaderFooter ? `<div class="page-footer">${showPageNumbers ? `${pageText} <span class="page-num">1</span> / <span class="total-pages">1</span>` : ""}</div>` : ""}
        <div class="page-content-area">
          <div class="document-content">
            ${bodyContent}
          </div>
        </div>
      </div>

      <script>
        // Paginate content to simulate Puppeteer's multi-page PDF rendering
        (function() {
          var page = document.getElementById('page-1');
          var contentArea = page.querySelector('.page-content-area');
          var content = page.querySelector('.document-content');
          var maxContentHeight = ${contentAreaHeight};
          var margins = { top: ${margins.top}, right: ${margins.right}, bottom: ${margins.bottom}, left: ${margins.left} };
          var pageWidth = ${pageWidth};
          var pageHeight = ${pageHeight};
          var showHeaderFooter = ${showHeaderFooter ? "true" : "false"};
          var showPageNumbers = ${showPageNumbers ? "true" : "false"};
          var pageText = ${JSON.stringify(pageText)};
          var watermarkHTML = page.querySelector('.preview-watermark').outerHTML;
          var headerHTML = page.querySelector('.page-header') ? page.querySelector('.page-header').outerHTML : '';
          var guideTopHTML = page.querySelector('.page-margin-guide-top').outerHTML;
          var guideBottomHTML = page.querySelector('.page-margin-guide-bottom').outerHTML;

          // Wait for images/fonts to load
          setTimeout(function() {
            var scrollH = content.scrollHeight;
            if (scrollH <= maxContentHeight) {
              // Single page — update total pages
              updatePageNumbers();
              return;
            }

            // Clone all child nodes for redistribution
            var children = Array.from(content.childNodes).map(function(n) { return n.cloneNode(true); });
            content.innerHTML = '';

            var pages = [page];
            var currentContent = content;
            var pageIndex = 0;

            function createNewPage() {
              pageIndex++;
              var newPage = document.createElement('div');
              newPage.className = 'page';
              newPage.id = 'page-' + (pageIndex + 1);
              newPage.style.position = 'relative';
              newPage.style.width = pageWidth + 'px';
              newPage.style.minHeight = pageHeight + 'px';
              newPage.style.margin = '24px auto';
              newPage.style.background = '#fff';
              newPage.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)';
              newPage.style.overflow = 'hidden';

              // Add watermark
              newPage.innerHTML = watermarkHTML + guideTopHTML + guideBottomHTML;

              // Add header (repeats on every page like Puppeteer)
              if (showHeaderFooter && headerHTML) {
                newPage.insertAdjacentHTML('beforeend', headerHTML);
              }

              // Add footer (repeats on every page like Puppeteer)
              if (showHeaderFooter) {
                var footerDiv = document.createElement('div');
                footerDiv.className = 'page-footer';
                footerDiv.style.position = 'absolute';
                footerDiv.style.bottom = '0';
                footerDiv.style.left = '0';
                footerDiv.style.right = '0';
                footerDiv.style.height = margins.bottom + 'px';
                footerDiv.style.display = 'flex';
                footerDiv.style.alignItems = 'flex-end';
                footerDiv.style.justifyContent = 'flex-end';
                footerDiv.style.padding = '0 60px 10px 60px';
                footerDiv.style.fontSize = '10px';
                footerDiv.style.color = '#666';
                footerDiv.style.zIndex = '2';
                if (showPageNumbers) {
                  footerDiv.innerHTML = pageText + ' <span class="page-num">' + (pageIndex + 1) + '</span> / <span class="total-pages">?</span>';
                }
                newPage.appendChild(footerDiv);
              }

              // Add content area
              var newContentArea = document.createElement('div');
              newContentArea.className = 'page-content-area';
              newContentArea.style.position = 'relative';
              newContentArea.style.margin = margins.top + 'px ' + margins.right + 'px ' + margins.bottom + 'px ' + margins.left + 'px';
              newContentArea.style.minHeight = maxContentHeight + 'px';
              newContentArea.style.zIndex = '1';

              var newContent = document.createElement('div');
              newContent.className = 'document-content';
              newContent.style.position = 'relative';
              newContentArea.appendChild(newContent);
              newPage.appendChild(newContentArea);
              document.body.appendChild(newPage);
              pages.push(newPage);
              currentContent = newContent;
              return newContent;
            }

            function splitTableAcrossPages(table) {
              // Get all rows from the table
              var rows = Array.from(table.querySelectorAll('tr'));
              if (rows.length === 0) return;

              // Identify header rows (rows containing <th> elements)
              var headerRows = [];
              for (var i = 0; i < rows.length; i++) {
                if (rows[i].querySelector('th')) {
                  headerRows.push(rows[i].cloneNode(true));
                } else {
                  break;
                }
              }
              var dataRows = rows.slice(headerRows.length);

              // Remove all data rows from the original table, keep headers
              dataRows.forEach(function(row) { row.parentNode.removeChild(row); });

              // Re-add data rows one by one, splitting to new pages as needed
              var currentTable = table;
              var tbody = currentTable.querySelector('tbody') || currentTable;

              dataRows.forEach(function(row) {
                tbody.appendChild(row);
                var contentHeight = currentContent.scrollHeight;
                if (contentHeight > maxContentHeight && tbody.querySelectorAll('tr').length > headerRows.length + 1) {
                  // Remove the row that caused overflow
                  tbody.removeChild(row);

                  // Create new page with a continuation table
                  createNewPage();
                  var newTable = document.createElement('table');
                  // Copy table attributes/styles
                  for (var a = 0; a < table.attributes.length; a++) {
                    newTable.setAttribute(table.attributes[a].name, table.attributes[a].value);
                  }
                  newTable.style.cssText = table.style.cssText;

                  // Add header rows to the continuation table
                  headerRows.forEach(function(hr) {
                    newTable.appendChild(hr.cloneNode(true));
                  });

                  // Add the overflow row
                  newTable.appendChild(row);

                  currentContent.appendChild(newTable);
                  currentTable = newTable;
                  tbody = currentTable.querySelector('tbody') || currentTable;
                }
              });
            }

            children.forEach(function(child) {
              currentContent.appendChild(child);
              var newHeight = currentContent.scrollHeight;
              if (newHeight > maxContentHeight && currentContent.childNodes.length > 1) {
                // Check if this child is a table that can be split
                if (child.tagName === 'TABLE') {
                  // First, remove and re-add to check if it fits on a fresh page
                  currentContent.removeChild(child);
                  var heightBefore = currentContent.scrollHeight;

                  // If remaining content already uses most of the page, start table on new page
                  createNewPage();
                  currentContent.appendChild(child);

                  // Now check if the table itself overflows
                  if (currentContent.scrollHeight > maxContentHeight) {
                    // Table is too tall even for a fresh page — split it by rows
                    splitTableAcrossPages(child);
                  }
                } else {
                  currentContent.removeChild(child);
                  createNewPage();
                  currentContent.appendChild(child);
                }
              } else if (newHeight > maxContentHeight && currentContent.childNodes.length === 1 && child.tagName === 'TABLE') {
                // Single table that's too tall for the page — split it
                splitTableAcrossPages(child);
              }
            });

            updatePageNumbers();
          }, 100);

          function updatePageNumbers() {
            if (!showPageNumbers) return;
            var allPages = document.querySelectorAll('.page');
            var total = allPages.length;
            allPages.forEach(function(p, i) {
              var numEl = p.querySelector('.page-num');
              var totalEl = p.querySelector('.total-pages');
              if (numEl) numEl.textContent = (i + 1).toString();
              if (totalEl) totalEl.textContent = total.toString();
            });
          }
        })();
      </script>
    </body>
    </html>
  `;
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
      ${INTER_FONT_LINK}
      <style>
        @page {
          size: ${options.pageSize} ${options.orientation};
          margin: ${margins.top}pt ${margins.right}pt ${bottomMargin}pt ${margins.left}pt;
        }
        body {
          font-family: ${FONT_FAMILY};
          font-size: 12px;
          line-height: 1.6;
          color: #333;
          margin: 0;
          padding: 0;
        }
        ${getDocumentCSS()}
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
          z-index: 100;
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
          padding: 0 20px 20px 20px;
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
