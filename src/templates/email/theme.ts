/**
 * Email template theme constants
 * Centralized design tokens for consistent styling across all email templates
 */

export const emailTheme = {
  colors: {
    // Box themes with background and border colors
    info: { bg: "#e3f2fd", border: "#2196f3" }, // Blue - confirmations, bookings
    warning: { bg: "#fff3cd", border: "#ffc107" }, // Yellow - reminders, warnings
    error: { bg: "#f8d7da", border: "#dc3545" }, // Red - cancellations, rejections
    success: { bg: "#d4edda", border: "#28a745" }, // Green - approvals, passed
    neutral: { bg: "#f8f9fa", border: "#e9ecef" }, // Gray - preparation tips, etc.
    orange: { bg: "#fff3e0", border: "#e65100" }, // Orange - what to bring

    // Text colors
    text: {
      primary: "#282828", // Main text
      secondary: "#6e6e6e", // Labels, descriptions
      brand: "#0a3172", // Brand blue
      success: "#28a745", // Success green
      successDark: "#155724", // Dark success green (for green boxes)
      error: "#dc3545", // Error red
      warning: "#e65100", // Warning orange
      muted: "#718096", // Muted gray
    },

    // Star rating
    star: "#ed8936",

    // Rating box (low ratings)
    ratingBox: { bg: "#fff5f5", border: "#fc8181" },

    // Instructor card
    instructorCard: { bg: "#ffffff", border: "#e2e8f0" },

    // Summary box
    summaryBox: { bg: "#f7fafc" },
  },

  // Standard spacing values
  spacing: {
    rowPadding: "6px",
    boxPadding: "20px",
    sectionGap: "25px",
  },

  // Typography
  typography: {
    fontFamily: "'PT Sans', Arial, sans-serif",
    lineHeight: {
      normal: "20px",
      relaxed: "22px",
      loose: "26px",
    },
    fontSize: {
      xs: "12px",
      sm: "14px",
      base: "16px",
      lg: "18px",
      xl: "24px",
    },
  },

  // Border styles
  borders: {
    radius: "10px",
    leftAccent: "4px solid",
  },
} as const;

// Type exports for type-safe usage
export type EmailTheme = typeof emailTheme;
export type BoxTheme = keyof typeof emailTheme.colors;
