export const logger = {
  debug: (message: string, data?: any) =>
    console.log(`[DEBUG] ${message}`, data),
  error: (message: string, data?: any) =>
    console.error(`[ERROR] ${message}`, data),
};
