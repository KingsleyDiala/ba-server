import "dotenv/config";

// config.ts

interface EnvConfig {
  PORT: number;
  DB_USER: string;
  DB_PASSWORD: string;
  DB_PORT: number;
  DB_HOST: string;
  DB_NAME: string;
  JWT_SECRET: string;
  SENDGRID_API_KEY: string;
  CLIENT_URL: string;
  DATABASE_URL: string;
  REMOTE_DATABASE_URL: string;
  UPLOADTHING_TOKEN: string;
  CORS_ORIGINS: string[];
  PUPPETEER_CACHE_DIR: string;
  PUPPETEER_EXECUTABLE_PATH: string;
}

function getEnvVar(key: string, required = true): string {
  const value = process.env[key];
  if (required && (value === undefined || value === "")) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value as string;
}

const evnConfig: EnvConfig = {
  PORT: Number(getEnvVar("PORT")),
  DB_USER: getEnvVar("DB_USER"),
  DB_PASSWORD: getEnvVar("DB_PASSWORD"),
  DB_PORT: Number(getEnvVar("DB_PORT")),
  DB_HOST: getEnvVar("DB_HOST"),
  DB_NAME: getEnvVar("DB_NAME"),
  JWT_SECRET: getEnvVar("JWT_SECRET"),
  SENDGRID_API_KEY: getEnvVar("SENDGRID_API_KEY"),
  CLIENT_URL: getEnvVar("CLIENT_URL"),
  DATABASE_URL: getEnvVar("DATABASE_URL"),
  REMOTE_DATABASE_URL: getEnvVar("REMOTE_DATABASE_URL"),
  UPLOADTHING_TOKEN: getEnvVar("UPLOADTHING_TOKEN"),
  CORS_ORIGINS: getEnvVar("CORS_ORIGINS").split(","),
  PUPPETEER_CACHE_DIR: getEnvVar("PUPPETEER_CACHE_DIR"),
  PUPPETEER_EXECUTABLE_PATH: getEnvVar("PUPPETEER_EXECUTABLE_PATH"),
};

export default evnConfig;
export type { EnvConfig };
