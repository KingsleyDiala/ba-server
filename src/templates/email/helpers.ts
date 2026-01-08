/**
 * Shared helpers for email templates
 */

/**
 * Escape HTML special characters to prevent XSS
 */
export function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return text.replace(/[&<>"']/g, char => map[char]);
}

/**
 * Build a detail row for info boxes (label: value format)
 * @param label - The label text (will be escaped)
 * @param value - The value text (will be escaped)
 * @param options - Optional styling overrides
 */
export function buildDetailRow(
  label: string,
  value: string,
  options: {
    labelColor?: string;
    valueColor?: string;
    labelWidth?: string;
    valueBold?: boolean;
  } = {}
): string {
  const {
    labelColor = "#6e6e6e",
    valueColor = "#282828",
    labelWidth = "120px",
    valueBold = true,
  } = options;

  const fontWeight = valueBold ? "font-weight: bold;" : "";

  return `
    <tr>
      <td style="padding: 6px; color: ${labelColor}; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; line-height: 20px; width: ${labelWidth};">${escapeHtml(label)}</td>
      <td style="padding: 6px; color: ${valueColor}; font-family: 'PT Sans', Arial, sans-serif; font-size: 14px; line-height: 20px; ${fontWeight}">${escapeHtml(value)}</td>
    </tr>
  `;
}

/**
 * Render star rating as HTML
 */
export function renderStars(rating: number): string {
  const filled = "★".repeat(rating);
  const empty = "☆".repeat(5 - rating);
  return `<span style="color: #ed8936; font-weight: bold;">${filled}${empty}</span> (${rating}/5)`;
}

/**
 * Render a list of items as HTML table rows
 */
export function renderListItems(
  items: string[],
  options: {
    bullet?: string;
    color?: string;
    padding?: string;
  } = {}
): string {
  const { bullet = "•", color = "#6e6e6e", padding = "8px 0 8px 15px" } = options;

  let html = "";
  for (const item of items) {
    html += `
      <tr>
        <td style="font-size: 14px; color: ${color}; font-family: 'PT Sans', Arial, sans-serif; padding: ${padding}; line-height: 20px;">
          ${bullet} ${escapeHtml(item)}
        </td>
      </tr>
    `;
  }
  return html;
}

/**
 * Truncate text to a maximum length with ellipsis
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return text.substring(0, maxLength - 3) + "...";
}
