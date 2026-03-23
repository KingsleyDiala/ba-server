/**
 * Application Logger
 * Centralized logging utility for the application
 */

type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

interface LogData {
  [key: string]: unknown;
}

/**
 * Format timestamp for log messages
 */
function getTimestamp(): string {
  return new Date().toISOString();
}

/**
 * Format log message with consistent structure
 */
function formatMessage(level: LogLevel, message: string, data?: LogData): string {
  const timestamp = getTimestamp();
  const dataStr = data ? `\n${JSON.stringify(data, null, 2)}` : "";
  return `[${timestamp}] [${level}] ${message}${dataStr}`;
}

export const logger = {
  /**
   * Log debug information (only when LOG_LEVEL=debug is explicitly set)
   */
  debug: (message: string, data?: LogData): void => {
    if (process.env.LOG_LEVEL === "debug") {
      console.log(formatMessage("DEBUG", message, data));
    }
  },

  /**
   * Log informational messages
   */
  info: (message: string, data?: LogData): void => {
    console.log(formatMessage("INFO", message, data));
  },

  /**
   * Log warning messages
   */
  warn: (message: string, data?: LogData): void => {
    console.warn(formatMessage("WARN", message, data));
  },

  /**
   * Log error messages
   */
  error: (message: string, error?: Error | LogData): void => {
    if (error instanceof Error) {
      console.error(
        formatMessage("ERROR", message, {
          name: error.name,
          message: error.message,
          stack: error.stack,
        })
      );
    } else {
      console.error(formatMessage("ERROR", message, error));
    }
  },
};
