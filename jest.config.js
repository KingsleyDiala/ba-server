export default {
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: ["<rootDir>/tests/**/*.test.[jt]s"],
  testPathIgnorePatterns: ["/node_modules/"],
  setupFiles: ["<rootDir>/jest.env.setup.ts"],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  forceExit: true,
  extensionsToTreatAsEsm: [".ts"],
  moduleFileExtensions: ["ts", "js", "json", "node"],
  moduleNameMapper: {
    // Map @/alias/some/path.js to src/some/path.ts for ESM dynamic imports in tests
    "^@/(.*)\\.js$": "<rootDir>/src/$1.ts",
    // Map @/alias/some/path to src/some/path (for static imports)
    "^@/(.*)$": "<rootDir>/src/$1",
    // Also map relative imports ending in .js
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
