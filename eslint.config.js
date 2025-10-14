import typescriptEslint from "@typescript-eslint/eslint-plugin";
import typescriptParser from "@typescript-eslint/parser";
import prettier from "eslint-plugin-prettier";
import prettierConfig from "eslint-config-prettier";

export default [
  {
    files: ["**/*.{ts,js}"],
    ignores: [
      "dist/**",
      "build/**",
      "node_modules/**",
      "coverage/**",
      "*.config.js",
      "jest.setup.ts",
      "jest.env.setup.ts",
      "**/__tests__/**",
      "**/*.test.ts",
      "**/*.spec.ts",
      "src/server.js", // Exclude compiled JS file
    ],
    languageOptions: {
      parser: typescriptParser,
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: "module",
        project: "./tsconfig.json",
      },
    },
    plugins: {
      "@typescript-eslint": typescriptEslint,
      prettier: prettier,
    },
    rules: {
      ...typescriptEslint.configs.recommended.rules,
      ...prettierConfig.rules,
      "prettier/prettier": "error",

      // TypeScript rules - better code quality
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-empty-object-type": "warn",
      "@typescript-eslint/ban-ts-comment": "warn", // Warn about @ts-ignore - should be rare
      "@typescript-eslint/explicit-function-return-type": "off", // Keep off - too verbose
      "@typescript-eslint/explicit-module-boundary-types": "off", // Keep off - too verbose
      "@typescript-eslint/no-non-null-assertion": "warn", // Warn about ! operator - can cause runtime errors
      "@typescript-eslint/no-require-imports": "warn", // Prefer ES6 imports for better tree shaking
      "@typescript-eslint/triple-slash-reference": "warn", // Prefer regular imports

      // PERFORMANCE AND QUALITY RULES - Important for production code
      "prefer-const": "error", // const is more performant than let
      "no-var": "error", // var has function scope issues
      eqeqeq: ["error", "always"], // === is more performant and safer than ==
      curly: ["error", "all"], // Prevents bugs from missing braces
      "no-console": ["warn", { allow: ["warn", "error"] }], // Allow error logging but warn about debug logs

      // Additional performance and safety rules
      "no-duplicate-imports": "error", // Reduces bundle size
      "no-unreachable": "error", // Dead code detection
      "no-unused-expressions": "error", // Catches potential bugs
      "no-useless-return": "error", // Clean up unnecessary returns
    },
  },
];
