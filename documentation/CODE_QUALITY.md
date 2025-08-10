# Code Quality Setup

This project now includes comprehensive code quality checks to ensure consistent, error-free code.

## 🔧 Tools Configured

### 1. **Prettier** - Code Formatting

- **Auto-formats**: TypeScript, JavaScript, and JSON files
- **Configuration**: `.prettierrc` with consistent style rules
- **Commands**:

  ```bash
  pnpm run format        # Auto-fix formatting
  pnpm run format:check  # Check formatting without fixing
  ```

### 2. **ESLint** - Code Linting

- **Catches**: TypeScript errors, code quality issues, potential bugs
- **Configuration**: `eslint.config.js` with TypeScript-optimized rules
- **Commands**:

  ```bash
  pnpm run lint      # Check for issues
  pnpm run lint:fix  # Auto-fix what's possible
  ```

### 3. **TypeScript** - Type Checking

- **Validates**: Type safety without compilation
- **Commands**:

  ```bash
  pnpm run typecheck  # Validate all TypeScript
  ```

### 4. **Jest** - Testing

- **Runs**: Direct TypeScript tests via ts-jest
- **Commands**:

  ```bash
  pnpm test         # Run all tests
  pnpm test:watch   # Watch mode for development
  ```

## 🚀 Quick Commands

### For Development

```bash
# Fix all code quality issues at once
pnpm run code-quality

# Run the same checks as pre-commit hook
pnpm run pre-commit-check
```

### For Daily Workflow

```bash
# Start development server (no build needed)
pnpm dev

# Run tests while developing
pnpm test:watch

# Format code before committing
pnpm run format
```

## 🎯 Pre-Commit Hook

Every commit automatically runs:

1. ✨ **Format Check** - Ensures consistent code style
2. 🔍 **TypeScript Check** - Validates type safety
3. 🧪 **Tests** - Runs full test suite
4. 📝 **ESLint** - Shows warnings (non-blocking)
5. 🏗️ **Build Verification** - Confirms deployment readiness

## 📝 Development Workflow

1. **Write Code**: Use any editor, types and linting will guide you
2. **Auto-Format**: Run `pnpm run format` or let your editor handle it
3. **Fix Issues**: Run `pnpm run code-quality` to fix all auto-fixable issues
4. **Test**: Run `pnpm test` to validate functionality
5. **Commit**: Pre-commit hook automatically validates everything

## ⚙️ Configuration Files

- `.prettierrc` - Formatting rules
- `eslint.config.js` - Linting configuration
- `jest.config.js` - Test configuration
- `.husky/pre-commit` - Git hook setup

## 🎨 Editor Integration

Most editors will automatically:

- Format on save (Prettier)
- Show linting errors inline (ESLint)
- Highlight TypeScript issues
- Run tests in integrated terminals

## 🔄 No Build Required for Development

- **Development**: `pnpm dev` runs TypeScript directly via `tsx`
- **Tests**: Jest transforms TypeScript on-the-fly via `ts-jest`
- **Production**: `pnpm build` compiles to JavaScript for deployment

This setup ensures high code quality while maintaining fast development cycles!
