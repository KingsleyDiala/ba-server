import Handlebars from "handlebars";

// Prisma JsonValue type
type JsonValue = string | number | boolean | JsonObject | JsonArray | null;
interface JsonObject {
  [key: string]: JsonValue;
}
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
interface JsonArray extends Array<JsonValue> {}

/**
 * TipTap document structure types
 */
export interface TipTapDocument {
  type: "doc";
  content: TipTapNode[];
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, any>;
  content?: TipTapNode[];
  text?: string;
  marks?: TipTapMark[];
}

export interface TipTapMark {
  type: string;
  attrs?: Record<string, any>;
}

/**
 * Validates if the given JSON is a valid TipTap document structure
 */
export function validateTipTapJSON(json: any): boolean {
  try {
    if (!json || typeof json !== "object" || Array.isArray(json)) {
      return false;
    }

    if (json.type !== "doc") {
      return false;
    }
    if (!Array.isArray(json.content)) {
      return false;
    }

    // Basic validation - could be more comprehensive
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks if the template content is HTML format (not TipTap JSON)
 * HTML templates start with HTML tags like <!DOCTYPE, <html, or other HTML elements
 */
export function isHTMLTemplate(content: any): boolean {
  // If it's not a string, it could be TipTap JSON object
  if (typeof content !== "string") {
    return false;
  }

  const trimmedContent = content.trim();

  // Check for common HTML patterns
  return (
    trimmedContent.startsWith("<!DOCTYPE") ||
    trimmedContent.startsWith("<html") ||
    trimmedContent.startsWith("<HTML") ||
    trimmedContent.startsWith("<!doctype") ||
    // Also check for templates that start directly with HTML tags
    (trimmedContent.startsWith("<") && !trimmedContent.startsWith("<{"))
  );
}

/**
 * Processes an HTML template with Handlebars variable substitution
 */
export function processHTMLTemplate(htmlContent: string, variables: Record<string, any>): string {
  // Process Handlebars template with variables
  const template = Handlebars.compile(htmlContent);
  return template(variables);
}

/**
 * Converts JsonValue to TipTapDocument (with validation)
 */
export function jsonToTipTapDocument(json: JsonValue): TipTapDocument {
  if (!validateTipTapJSON(json)) {
    throw new Error("Invalid TipTap JSON structure");
  }
  return json as unknown as TipTapDocument;
} /**
 * Processes TipTap JSON template and converts to HTML with variable substitution
 */
export function processTipTapTemplate(
  document: TipTapDocument,
  variables: Record<string, any>
): string {
  // Convert TipTap JSON to HTML
  const html = convertTipTapToHTML(document);

  // Process Handlebars template with variables
  const template = Handlebars.compile(html);
  let rendered = template(variables);

  // Clean up empty table rows left by Handlebars {{#each}}/{{/each}} and {{#if}}/{{/if}} control tags.
  // These tags are placed in dedicated <tr><td colspan="N"><p></p></td></tr> rows which become
  // empty after Handlebars processing. Remove them to avoid blank rows in tables.
  rendered = rendered.replace(
    /<tr>\s*<td[^>]*>\s*(?:<p[^>]*>\s*<\/p>|<p[^>]*>\s*<br\s*\/?>\s*<\/p>)\s*<\/td>\s*<\/tr>/gi,
    ""
  );

  // Clean up truly empty paragraphs left by Handlebars control tags ({{#if}}/{{/if}}, {{#each}}/{{/each}}).
  // Intentional TipTap spacer paragraphs contain <br> and are NOT matched by this regex.
  rendered = rendered.replace(/<p[^>]*>\s*<\/p>/g, "");

  return rendered;
}

/**
 * Converts a TipTap JSON document to raw HTML.
 * Does NOT perform Handlebars variable substitution — use
 * `convertTipTapToHTMLWithVariables` for that.
 */
export function convertTipTapToHTML(document: TipTapDocument): string {
  return convertNodesToHTML(document.content);
}

/**
 * Converts an array of TipTap nodes to HTML
 */
function convertNodesToHTML(nodes: TipTapNode[]): string {
  return nodes.map(node => convertNodeToHTML(node)).join("");
}

/**
 * Converts a single TipTap node to HTML
 */
function convertNodeToHTML(node: TipTapNode): string {
  switch (node.type) {
    case "doc":
      return convertNodesToHTML(node.content || []);

    case "paragraph": {
      const paragraphContent = convertNodesToHTML(node.content || []);
      // Empty paragraphs need <br> to preserve line breaks (matches TipTap editor behavior)
      const inner = paragraphContent || "<br>";
      return `<p${getAlignmentStyle(node.attrs?.textAlign)}>${inner}</p>`;
    }

    case "heading":
      const level = node.attrs?.level || 1;
      const headingContent = convertNodesToHTML(node.content || []);
      return `<h${level}${getAlignmentStyle(node.attrs?.textAlign)}>${headingContent}</h${level}>`;

    case "text":
      let text = node.text || "";

      // Apply marks (formatting)
      if (node.marks && node.marks.length > 0) {
        for (const mark of node.marks) {
          text = applyMark(text, mark);
        }
      }

      return text;

    case "hardBreak":
      return "<br>";

    case "bulletList":
      const listContent = convertNodesToHTML(node.content || []);
      return `<ul>${listContent}</ul>`;

    case "orderedList":
      const orderedListContent = convertNodesToHTML(node.content || []);
      return `<ol>${orderedListContent}</ol>`;

    case "listItem":
      const itemContent = convertNodesToHTML(node.content || []);
      return `<li>${itemContent}</li>`;

    case "blockquote":
      const quoteContent = convertNodesToHTML(node.content || []);
      return `<blockquote>${quoteContent}</blockquote>`;

    case "codeBlock":
      const codeContent = convertNodesToHTML(node.content || []);
      return `<pre><code>${codeContent}</code></pre>`;

    case "table": {
      const tableContent = convertNodesToHTML(node.content || []);
      return `<table>${tableContent}</table>`;
    }

    case "tableRow": {
      const rowContent = convertNodesToHTML(node.content || []);
      return `<tr>${rowContent}</tr>`;
    }

    case "tableHeader": {
      const colspan = node.attrs?.colspan || 1;
      const rowspan = node.attrs?.rowspan || 1;
      const colwidth = node.attrs?.colwidth;
      const widthStyle = colwidth ? ` style="width: ${colwidth[0]}px"` : "";
      const spanAttrs =
        (colspan > 1 ? ` colspan="${colspan}"` : "") + (rowspan > 1 ? ` rowspan="${rowspan}"` : "");
      const thContent = convertNodesToHTML(node.content || []);
      return `<th${spanAttrs}${widthStyle}>${thContent}</th>`;
    }

    case "tableCell": {
      const cellColspan = node.attrs?.colspan || 1;
      const cellRowspan = node.attrs?.rowspan || 1;
      const cellColwidth = node.attrs?.colwidth;
      const cellWidthStyle = cellColwidth ? ` style="width: ${cellColwidth[0]}px"` : "";
      const cellSpanAttrs =
        (cellColspan > 1 ? ` colspan="${cellColspan}"` : "") +
        (cellRowspan > 1 ? ` rowspan="${cellRowspan}"` : "");
      const cellContent = convertNodesToHTML(node.content || []);
      return `<td${cellSpanAttrs}${cellWidthStyle}>${cellContent}</td>`;
    }

    case "horizontalRule":
      return "<hr>";

    case "htmlBlock": {
      // htmlBlock nodes store raw HTML in attrs.html
      const rawHtml = node.attrs?.html || "";
      return rawHtml;
    }

    case "signaturePlaceholder": {
      // Render signature placeholder as a visual element
      const attrs = node.attrs || {};
      const signatureType = attrs.type || "student";
      const width = attrs.width || 150;
      const height = attrs.height || 75;
      const label = attrs.label || "Unterschrift";

      return `
        <div class="signature-placeholder" 
             data-type="${signatureType}" 
             data-width="${width}" 
             data-height="${height}"
             style="width: ${width}px; height: ${height}px; border: 2px dashed #3b82f6; background: #eff6ff; padding: 20px; margin: 20px 0; border-radius: 8px; text-align: center; page-break-inside: avoid;">
          <div class="signature-label" style="font-weight: bold; color: #1e40af; margin-bottom: 10px;">
            ${label}
          </div>
        </div>
      `.trim();
    }

    default:
      // For unknown nodes, just process their content
      if (node.content) {
        return convertNodesToHTML(node.content);
      }
      return "";
  }
}

/**
 * Applies formatting marks to text
 */
function applyMark(text: string, mark: TipTapMark): string {
  switch (mark.type) {
    case "bold":
      return `<strong>${text}</strong>`;

    case "italic":
      return `<em>${text}</em>`;

    case "underline":
      return `<u>${text}</u>`;

    case "strike":
      return `<s>${text}</s>`;

    case "code":
      return `<code>${text}</code>`;

    case "link":
      const href = mark.attrs?.href || "#";
      const target = mark.attrs?.target ? ` target="${mark.attrs.target}"` : "";
      return `<a href="${href}"${target}>${text}</a>`;

    case "textStyle":
      let style = "";
      if (mark.attrs?.color) {
        style += `color: ${mark.attrs.color};`;
      }
      if (mark.attrs?.backgroundColor) {
        style += `background-color: ${mark.attrs.backgroundColor};`;
      }
      if (mark.attrs?.fontSize) {
        style += `font-size: ${mark.attrs.fontSize};`;
      }
      return style ? `<span style="${style}">${text}</span>` : text;

    case "placeholder":
      // For placeholders, we keep the Handlebars syntax
      // The actual replacement will happen later in the Handlebars compilation
      return text; // text should already contain {{variable.name}} format

    default:
      return text;
  }
}

/**
 * Gets CSS style for text alignment
 */
function getAlignmentStyle(textAlign?: string): string {
  if (!textAlign || textAlign === "left") {
    return "";
  }
  return ` style="text-align: ${textAlign}"`;
}
