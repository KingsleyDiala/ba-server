module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.test.[jt]s"],
  extensionsToTreatAsEsm: [".ts"],
  moduleFileExtensions: ["ts", "js", "json", "node"],
  moduleNameMapper: {
    // Map @/ imports with .js extension to .ts source files for Jest
    // Map deep utility paths for services/utils/course
    "^@/utils/course/(.*)\\.js$": "<rootDir>/src/services/utils/course/$1.ts",
    // Map fahrschule utility
    "^@/utils/fahrschule/(.*)\\.js$": "<rootDir>/src/utils/fahrschule/$1.ts",
    // Map controllers/email
    "^@/controllers/email/(.*)\\.js$": "<rootDir>/src/controllers/email/$1.ts",
    // Fallback for other @/ imports
    "^@/(.*)\\.js$": "<rootDir>/src/$1.ts",
    // Map @/ imports without extension to source
    "^@/(.*)$": "<rootDir>/src/$1",
    "^(\\.{1,2}/.*)\\.js$": "$1",
  },
  transformIgnorePatterns: [
    "/node_modules/(?!@prisma/client)",
    "/node_modules/",
    "/dist/",
  ],
  verbose: true,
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
