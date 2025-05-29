module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: [
    "<rootDir>/src/__tests__/integration/**/*.test.ts",
    "<rootDir>/src/__tests__/unit/**/*.test.ts",
    "<rootDir>/src/__tests__/feature/**/*.test.ts",
  ],
  moduleFileExtensions: ["ts", "js", "json", "node"],
};
