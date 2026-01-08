/**
 * Jest Configuration for Real Integration Tests
 * These tests hit actual database - not mocked
 */
export default {
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: ["<rootDir>/tests/e2e/**/*.e2e.test.ts"],
  testPathIgnorePatterns: ["/node_modules/"],
  setupFiles: ["<rootDir>/jest.env.setup.ts"],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  // Run tests sequentially to avoid DB conflicts
  maxWorkers: 1,
  // Increase timeout for DB operations
  testTimeout: 30000,
  forceExit: true,
  extensionsToTreatAsEsm: [".ts"],
  moduleFileExtensions: ["ts", "js", "json", "node"],
  moduleNameMapper: {
    "^@/(.*)\\.js$": "<rootDir>/src/$1.ts",
    "^@/(.*)$": "<rootDir>/src/$1",
    "^(\\.{1,2}/.*)\\.js$": "$1",
  },
  transformIgnorePatterns: ["/node_modules/(?!@prisma/client)", "/node_modules/", "/dist/"],
  verbose: true,
  clearMocks: true,
  automock: false,
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        useESM: true,
        tsconfig: "tsconfig.json",
      },
    ],
  },
};
