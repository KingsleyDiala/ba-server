import Handlebars from "handlebars";
import { BadRequestError } from "../middleware/appError.js";

// TipTap JSON node types
export interface TipTapNode {
  type: string;
  attrs?: Record<string, any>;
  content?: TipTapNode[];
  marks?: Array<{
    type: string;
    attrs?: Record<string, any>;
  }>;
  text?: string;
}

export interface TipTapDocument {
  type: "doc";
  content: TipTapNode[];
}

/**
 * Convert TipTap JSON to HTML string while preserving Handlebars placeholders
 */
export function convertTipTapToHTML(node: TipTapNode): string {
  if (node.text) {
    // Handle text nodes - preserve any Handlebars syntax
    let text = node.text;

    // Apply marks (formatting) if they exist
    if (node.marks) {
      node.marks.forEach(mark => {
        switch (mark.type) {
          case "bold":
            text = `<strong>${text}</strong>`;
            break;
          case "italic":
            text = `<em>${text}</em>`;
            break;
          case "underline":
            text = `<u>${text}</u>`;
            break;
          case "strike":
            text = `<s>${text}</s>`;
            break;
          case "code":
            text = `<code>${text}</code>`;
            break;
          case "link":
            const href = mark.attrs?.href || "#";
            const target = mark.attrs?.target ? ` target="${mark.attrs.target}"` : "";
            text = `<a href="${href}"${target}>${text}</a>`;
            break;
        }
      });
    }

    return text;
  }

  if (!node.content || node.content.length === 0) {
    // Handle nodes that should render even when empty
    switch (node.type) {
      case "hardBreak":
        return "<br>";
      case "horizontalRule":
        return "<hr>";
      default:
        return "";
    }
  }

  const contentHTML = node.content.map(convertTipTapToHTML).join("");

  // Handle different node types
  switch (node.type) {
    case "doc":
      return contentHTML;
    case "paragraph":
      return `<p>${contentHTML}</p>`;
    case "heading":
      const level = node.attrs?.level || 1;
      return `<h${level}>${contentHTML}</h${level}>`;
    case "bulletList":
      return `<ul>${contentHTML}</ul>`;
    case "orderedList":
      const start = node.attrs?.start ? ` start="${node.attrs.start}"` : "";
      return `<ol${start}>${contentHTML}</ol>`;
    case "listItem":
      return `<li>${contentHTML}</li>`;
    case "blockquote":
      return `<blockquote>${contentHTML}</blockquote>`;
    case "codeBlock":
      const language = node.attrs?.language || "";
      const className = language ? ` class="language-${language}"` : "";
      return `<pre><code${className}>${contentHTML}</code></pre>`;
    case "hardBreak":
      return "<br>";
    case "horizontalRule":
      return "<hr>";
    case "table":
      return `<table>${contentHTML}</table>`;
    case "tableRow":
      return `<tr>${contentHTML}</tr>`;
    case "tableCell":
      const colspan = node.attrs?.colspan > 1 ? ` colspan="${node.attrs.colspan}"` : "";
      const rowspan = node.attrs?.rowspan > 1 ? ` rowspan="${node.attrs.rowspan}"` : "";
      return `<td${colspan}${rowspan}>${contentHTML}</td>`;
    case "tableHeader":
      const headerColspan = node.attrs?.colspan > 1 ? ` colspan="${node.attrs.colspan}"` : "";
      const headerRowspan = node.attrs?.rowspan > 1 ? ` rowspan="${node.attrs.rowspan}"` : "";
      return `<th${headerColspan}${headerRowspan}>${contentHTML}</th>`;
    default:
      // For unknown node types, just return the content
      return contentHTML;
  }
}

/**
 * Clean malformed Handlebars syntax from HTML template
 */
export function cleanMalformedHandlebarsSyntax(htmlTemplate: string): string {
  let cleanedTemplate = htmlTemplate;

  // First, protect valid Handlebars variables
  const validHandlebarsPattern = /\{\{[a-zA-Z_][a-zA-Z0-9_.]*\}\}/g;
  const validHandlebars = [];
  let index = 0;

  cleanedTemplate = cleanedTemplate.replace(validHandlebarsPattern, match => {
    validHandlebars.push(match);
    return `__VALID_HANDLEBARS_${index++}__`;
  });

  // Pattern 1: {{<tag>variable_name</tag>}} -> extract variable_name
  cleanedTemplate = cleanedTemplate.replace(
    /\{\{<[^>]*>([a-zA-Z_][a-zA-Z0-9_.]*)<\/[^>]+>\}\}/g,
    (_, variableName) => `{{${variableName.trim()}}}`
  );

  // Pattern 2: {{</tag><tag>variable_name</tag>}} -> extract variable_name
  cleanedTemplate = cleanedTemplate.replace(
    /\{\{<\/[^>]+><[^>]*>([a-zA-Z_][a-zA-Z0-9_.]*)<\/[^>]+>\}\}/g,
    (_, variableName) => `{{${variableName.trim()}}}`
  );

  // Pattern 3: <strong>{{</strong><strong><a href="...">variable</a></strong><strong>}}</strong>
  cleanedTemplate = cleanedTemplate.replace(
    /<(strong|em|b|i)>\{\{<\/\1><\1><a[^>]*>([a-zA-Z_][a-zA-Z0-9_.]*)<\/a><\/\1><\1>\}\}<\/\1>/g,
    (_, _tag, variableName) => `{{${variableName.trim()}}}`
  );

  // Pattern 4: More general malformed patterns - remove HTML tags from within Handlebars
  cleanedTemplate = cleanedTemplate.replace(
    /\{\{[^}]*<[^>]*>([a-zA-Z_][a-zA-Z0-9_.]*)<[^}]*\}\}/g,
    (_, variableName) => `{{${variableName.trim()}}}`
  );

  // Pattern 5: Clean up remaining malformed Handlebars patterns
  cleanedTemplate = cleanedTemplate.replace(/\{\{[^}]*<[^}]*\}\}/g, "");
  cleanedTemplate = cleanedTemplate.replace(/\{\{[^}]*>[^}]*\}\}/g, "");

  // Restore valid Handlebars
  validHandlebars.forEach((handlebars, i) => {
    cleanedTemplate = cleanedTemplate.replace(`__VALID_HANDLEBARS_${i}__`, handlebars);
  });

  return cleanedTemplate;
}

/**
 * Process TipTap JSON template with Handlebars variables
 */
export function processTipTapTemplate(
  tipTapJson: TipTapDocument | any,
  variables: Record<string, any>
): string {
  try {
    // Convert TipTap JSON to HTML
    const htmlTemplate = convertTipTapToHTML(tipTapJson);

    // Clean malformed Handlebars syntax
    const cleanedTemplate = cleanMalformedHandlebarsSyntax(htmlTemplate);

    // Compile with Handlebars
    const template = Handlebars.compile(cleanedTemplate);

    // Render with variables
    return template(variables);
  } catch (error) {
    // Enhanced error messaging for debugging
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Log additional context for debugging in development
    if (process.env.NODE_ENV === "development") {
      console.error("TipTap Template Processing Error:", {
        error: errorMessage,
        tipTapJson: JSON.stringify(tipTapJson, null, 2),
        variables: JSON.stringify(variables, null, 2),
      });
    }

    throw new BadRequestError(`Failed to process TipTap template: ${errorMessage}`);
  }
}

/**
 * Validate TipTap JSON structure
 */
export function validateTipTapJSON(json: any): json is TipTapDocument {
  return json && typeof json === "object" && json.type === "doc" && Array.isArray(json.content);
}
