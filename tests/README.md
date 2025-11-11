# Test Structure Documentation

This directory contains all tests for the BA Server application, organized using industry best practices for scalable and maintainable testing.

## 🏗️ Test Architecture

```bash
tests/
├── unit/           # Unit tests - isolated component testing
├── feature/        # Feature tests - business logic integration
├── integration/    # Integration tests - full system interactions
├── helpers/        # Test utilities and shared helpers
├── fixtures/       # Test data and mock objects
└── README.md       # This documentation
```

## 🧪 Test Types

### Unit Tests (`tests/unit/`)

**Purpose**: Test individual functions, classes, and components in isolation

- **Scope**: Single functions, pure business logic, utilities
- **Mocking**: Heavy mocking of external dependencies
- **Speed**: Fast (< 100ms per test)
- **Coverage**: High test coverage for critical business logic

```bash
unit/
├── utils/          # Utility function tests
├── services/       # Service layer unit tests
├── middleware/     # Middleware component tests
├── controllers/    # Controller logic tests (mocked dependencies)
└── jobs/          # Cron job logic tests
```

### Feature Tests (`tests/feature/`)

**Purpose**: Test complete user workflows and business features

- **Scope**: Multi-component interactions, user scenarios
- **Mocking**: Minimal mocking, test database usage
- **Speed**: Medium (100ms-1s per test)
- **Coverage**: End-to-end feature validation

```bash
feature/
├── auth/          # Authentication workflows
├── fahrschule/    # Driving school business features
└── users/         # User management features
```

### Integration Tests (`tests/integration/`)

**Purpose**: Test system interactions with external services

- **Scope**: Database operations, API contracts, external services
- **Mocking**: Real connections, test environments
- **Speed**: Slower (1s+ per test)
- **Coverage**: Critical integration points

```bash
integration/
├── api/           # API contract and endpoint tests
└── database/      # Database operation tests
```

## 🛠️ Test Utilities

### Helpers (`tests/helpers/`)

Shared utilities for test setup, teardown, and common operations:

- Database setup/cleanup utilities
- Mock factories and builders
- Authentication helpers
- Test server setup

### Fixtures (`tests/fixtures/`)

Static test data and mock objects:

- Sample API responses
- Test user data
- Mock database records
- Configuration samples

## 🎯 Testing Standards

### Naming Conventions

- **Files**: `*.test.ts` for all test files
- **Describe blocks**: Use clear, descriptive names
- **Test cases**: Use "should" statements for expectations

```typescript
describe("UserService", () => {
  describe("createUser", () => {
    it("should create a new user with valid data", () => {
      // test implementation
    });

    it("should throw ValidationError for invalid email", () => {
      // test implementation
    });
  });
});
```

### Test Structure (AAA Pattern)

```typescript
it("should perform expected behavior", () => {
  // Arrange - Set up test data and conditions
  const userData = { email: "test@example.com", name: "Test User" };

  // Act - Execute the function under test
  const result = createUser(userData);

  // Assert - Verify the expected outcome
  expect(result).toEqual(
    expect.objectContaining({
      email: "test@example.com",
      name: "Test User",
    })
  );
});
```

## 🚀 Running Tests

### All Tests

```bash
npm test
```

### By Test Type

```bash
# Unit tests only
npm run test:unit

# Feature tests only
npm run test:feature

# Integration tests only
npm run test:integration
```

### Coverage Reports

```bash
npm run test:coverage
```

### Watch Mode

```bash
npm run test:watch
```

## 📊 Test Guidelines

### Unit Tests

- ✅ Test pure functions and business logic
- ✅ Mock all external dependencies
- ✅ Test edge cases and error conditions
- ✅ Aim for >90% code coverage
- ❌ Don't test framework code or trivial getters/setters

### Feature Tests

- ✅ Test complete user workflows
- ✅ Use test database for data operations
- ✅ Test happy path and error scenarios
- ✅ Validate business rules and constraints
- ❌ Don't test implementation details

### Integration Tests

- ✅ Test actual database operations
- ✅ Test API contracts and responses
- ✅ Test external service integrations
- ✅ Use realistic test data
- ❌ Don't duplicate unit test coverage

## 🔧 Configuration

### Jest Configuration

Test configuration is managed through:

- `jest.config.js` - Main Jest configuration
- `jest.setup.ts` - Global test setup
- `jest.env.setup.ts` - Environment configuration

### Environment Variables

Test environment variables should be configured in:

- `.env.test` - Test-specific environment variables
- Test database connections
- Mock service configurations

## 📈 Migration Plan

This new structure maintains backward compatibility while providing a clear migration path:

1. **Phase 1**: Create new structure (✅ Complete)
2. **Phase 2**: Migrate existing tests to appropriate categories
3. **Phase 3**: Update Jest configuration to use new structure
4. **Phase 4**: Add missing test coverage
5. **Phase 5**: Remove old test structure

## 🤝 Contributing

When adding new tests:

1. Choose the appropriate test type (unit/feature/integration)
2. Follow the established naming conventions
3. Use shared helpers and fixtures when possible
4. Write descriptive test names and documentation
5. Ensure tests are deterministic and isolated

For questions about test placement or structure, refer to this documentation or ask the team.
