import { describe, it, expect } from "@jest/globals";
import {
  validateTipTapJSON,
  isHTMLTemplate,
  processHTMLTemplate,
  processTipTapTemplate,
  jsonToTipTapDocument,
  type TipTapDocument,
} from "../../../src/utils/tiptap-utils";

describe("TipTap Utils", () => {
  describe("validateTipTapJSON", () => {
    it("should return true for valid TipTap document", () => {
      const validDoc = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Hello World" }],
          },
        ],
      };

      expect(validateTipTapJSON(validDoc)).toBe(true);
    });

    it("should return false for null", () => {
      expect(validateTipTapJSON(null)).toBe(false);
    });

    it("should return false for undefined", () => {
      expect(validateTipTapJSON(undefined)).toBe(false);
    });

    it("should return false for arrays", () => {
      expect(validateTipTapJSON([{ type: "doc" }])).toBe(false);
    });

    it("should return false for non-object types", () => {
      expect(validateTipTapJSON("string")).toBe(false);
      expect(validateTipTapJSON(123)).toBe(false);
      expect(validateTipTapJSON(true)).toBe(false);
    });

    it("should return false for object without type property", () => {
      expect(validateTipTapJSON({ content: [] })).toBe(false);
    });

    it("should return false for object with wrong type", () => {
      expect(validateTipTapJSON({ type: "paragraph", content: [] })).toBe(false);
    });

    it("should return false for doc without content array", () => {
      expect(validateTipTapJSON({ type: "doc" })).toBe(false);
      expect(validateTipTapJSON({ type: "doc", content: "not an array" })).toBe(false);
    });

    it("should return true for empty doc with empty content array", () => {
      expect(validateTipTapJSON({ type: "doc", content: [] })).toBe(true);
    });
  });

  describe("isHTMLTemplate", () => {
    it("should return true for DOCTYPE declaration", () => {
      expect(isHTMLTemplate("<!DOCTYPE html><html><body></body></html>")).toBe(true);
      expect(isHTMLTemplate("<!doctype html><html></html>")).toBe(true);
    });

    it("should return true for html tag start", () => {
      expect(isHTMLTemplate("<html><body></body></html>")).toBe(true);
      expect(isHTMLTemplate("<HTML><BODY></BODY></HTML>")).toBe(true);
    });

    it("should return true for any HTML tag start", () => {
      expect(isHTMLTemplate("<div>Content</div>")).toBe(true);
      expect(isHTMLTemplate("<p>Paragraph</p>")).toBe(true);
      expect(isHTMLTemplate("<span>Text</span>")).toBe(true);
    });

    it("should return true with leading whitespace", () => {
      expect(isHTMLTemplate("  <!DOCTYPE html>")).toBe(true);
      expect(isHTMLTemplate("\n<html>")).toBe(true);
    });

    it("should return false for non-string input", () => {
      expect(isHTMLTemplate({ type: "doc", content: [] })).toBe(false);
      expect(isHTMLTemplate(123)).toBe(false);
      expect(isHTMLTemplate(null)).toBe(false);
    });

    it("should return false for Handlebars-like tags", () => {
      expect(isHTMLTemplate("<{variable}>")).toBe(false);
    });

    it("should return false for plain text", () => {
      expect(isHTMLTemplate("Hello World")).toBe(false);
    });
  });

  describe("processHTMLTemplate", () => {
    it("should replace single variable", () => {
      const html = "<p>Hello {{name}}</p>";
      const variables = { name: "World" };

      const result = processHTMLTemplate(html, variables);
      expect(result).toBe("<p>Hello World</p>");
    });

    it("should replace multiple variables", () => {
      const html = "<p>{{greeting}} {{name}}!</p>";
      const variables = { greeting: "Hello", name: "John" };

      const result = processHTMLTemplate(html, variables);
      expect(result).toBe("<p>Hello John!</p>");
    });

    it("should replace nested variables", () => {
      const html = "<p>{{student.first_name}} {{student.last_name}}</p>";
      const variables = {
        student: {
          first_name: "John",
          last_name: "Doe",
        },
      };

      const result = processHTMLTemplate(html, variables);
      expect(result).toBe("<p>John Doe</p>");
    });

    it("should handle arrays in templates", () => {
      const html = "<ul>{{#each items}}<li>{{this}}</li>{{/each}}</ul>";
      const variables = { items: ["Apple", "Banana", "Cherry"] };

      const result = processHTMLTemplate(html, variables);
      expect(result).toBe("<ul><li>Apple</li><li>Banana</li><li>Cherry</li></ul>");
    });

    it("should handle conditionals", () => {
      const html = "{{#if isActive}}Active{{else}}Inactive{{/if}}";
      const variables = { isActive: true };

      const result = processHTMLTemplate(html, variables);
      expect(result).toBe("Active");
    });

    it("should handle missing variables gracefully", () => {
      const html = "<p>Hello {{name}}</p>";
      const variables = {};

      const result = processHTMLTemplate(html, variables);
      expect(result).toBe("<p>Hello </p>");
    });

    it("should preserve HTML structure", () => {
      const html = `
        <div class="container">
          <h1>{{title}}</h1>
          <p>{{content}}</p>
        </div>
      `;
      const variables = { title: "Test", content: "Body text" };

      const result = processHTMLTemplate(html, variables);
      expect(result).toContain("<h1>Test</h1>");
      expect(result).toContain("<p>Body text</p>");
    });
  });

  describe("jsonToTipTapDocument", () => {
    it("should convert valid JSON to TipTapDocument", () => {
      const json = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Hello" }],
          },
        ],
      };

      const result = jsonToTipTapDocument(json);
      expect(result.type).toBe("doc");
      expect(result.content).toHaveLength(1);
    });

    it("should throw error for invalid JSON", () => {
      expect(() => jsonToTipTapDocument(null)).toThrow("Invalid TipTap JSON structure");
      expect(() => jsonToTipTapDocument({ type: "invalid" })).toThrow(
        "Invalid TipTap JSON structure"
      );
    });
  });

  describe("processTipTapTemplate", () => {
    it("should convert paragraph to HTML", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Hello World" }],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toBe("<p>Hello World</p>");
    });

    it("should convert headings to HTML", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 1 },
            content: [{ type: "text", text: "Title" }],
          },
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "Subtitle" }],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<h1>Title</h1>");
      expect(result).toContain("<h2>Subtitle</h2>");
    });

    it("should handle text alignment", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            attrs: { textAlign: "center" },
            content: [{ type: "text", text: "Centered" }],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain('style="text-align: center"');
    });

    it("should handle bold text", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Bold text",
                marks: [{ type: "bold" }],
              },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<strong>Bold text</strong>");
    });

    it("should handle italic text", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Italic text",
                marks: [{ type: "italic" }],
              },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<em>Italic text</em>");
    });

    it("should handle underline text", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Underlined",
                marks: [{ type: "underline" }],
              },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<u>Underlined</u>");
    });

    it("should handle strikethrough text", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Strikethrough",
                marks: [{ type: "strike" }],
              },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<s>Strikethrough</s>");
    });

    it("should handle inline code", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "code",
                marks: [{ type: "code" }],
              },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<code>code</code>");
    });

    it("should handle links", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Click here",
                marks: [{ type: "link", attrs: { href: "https://example.com", target: "_blank" } }],
              },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain('<a href="https://example.com" target="_blank">Click here</a>');
    });

    it("should handle textStyle with color", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Colored text",
                marks: [{ type: "textStyle", attrs: { color: "red" } }],
              },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain('style="color: red;"');
    });

    it("should handle bullet lists", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "bulletList",
            content: [
              {
                type: "listItem",
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "Item 1" }] },
                ],
              },
              {
                type: "listItem",
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "Item 2" }] },
                ],
              },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<ul>");
      expect(result).toContain("<li>");
      expect(result).toContain("Item 1");
      expect(result).toContain("Item 2");
    });

    it("should handle ordered lists", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "orderedList",
            content: [
              {
                type: "listItem",
                content: [
                  { type: "paragraph", content: [{ type: "text", text: "First" }] },
                ],
              },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<ol>");
      expect(result).toContain("<li>");
    });

    it("should handle blockquotes", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "blockquote",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Quote text" }] },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<blockquote>");
      expect(result).toContain("Quote text");
    });

    it("should handle code blocks", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "codeBlock",
            content: [{ type: "text", text: "const x = 1;" }],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<pre><code>const x = 1;</code></pre>");
    });

    it("should handle hard breaks", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Line 1" },
              { type: "hardBreak" },
              { type: "text", text: "Line 2" },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("Line 1<br>Line 2");
    });

    it("should handle horizontal rules", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Above" }] },
          { type: "horizontalRule" },
          { type: "paragraph", content: [{ type: "text", text: "Below" }] },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<hr>");
    });

    it("should handle signature placeholders", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "signaturePlaceholder",
            attrs: {
              type: "student",
              width: 200,
              height: 100,
              label: "Student Signature",
            },
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain('class="signature-placeholder"');
      expect(result).toContain('data-type="student"');
      expect(result).toContain("Student Signature");
    });

    it("should replace Handlebars variables", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Hello {{name}}" }],
          },
        ],
      };

      const result = processTipTapTemplate(doc, { name: "John" });
      expect(result).toBe("<p>Hello John</p>");
    });

    it("should replace nested variables", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Name: {{student.first_name}} {{student.last_name}}" }],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {
        student: { first_name: "Jane", last_name: "Doe" },
      });
      expect(result).toBe("<p>Name: Jane Doe</p>");
    });

    it("should handle multiple marks on same text", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Bold Italic",
                marks: [{ type: "bold" }, { type: "italic" }],
              },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toContain("<strong>");
      expect(result).toContain("<em>");
    });

    it("should handle unknown node types gracefully", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [
          {
            type: "unknownNode" as any,
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Nested content" }] },
            ],
          },
        ],
      };

      const result = processTipTapTemplate(doc, {});
      // Should process nested content even if parent node is unknown
      expect(result).toContain("Nested content");
    });

    it("should handle empty document", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toBe("");
    });

    it("should handle paragraph without content", () => {
      const doc: TipTapDocument = {
        type: "doc",
        content: [{ type: "paragraph" }],
      };

      const result = processTipTapTemplate(doc, {});
      expect(result).toBe("<p><br></p>");
    });
  });
});
