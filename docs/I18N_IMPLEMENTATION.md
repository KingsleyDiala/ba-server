# Internationalization (i18n) Implementation

This document describes the i18n (internationalization) system implemented in the BA Server to support multiple languages for system messages, errors, and validation messages.

## 🌍 Overview

The i18n system is designed to translate system messages (errors, validation, success messages) based on the user's language preference, which is determined by:

1. **Cookie**: `language` cookie (primary)
2. **Header**: `Accept-Language` header (fallback)
3. **Query Parameter**: `?lng=en` (fallback)
4. **Default**: English (`en`)

## 📁 Project Structure

```bash
src/
├── locales/                    # Translation files
│   ├── en/                     # English translations
│   │   ├── common.json         # Common UI messages
│   │   ├── errors.json         # Error messages
│   │   ├── validation.json     # Validation messages
│   │   └── success.json        # Success messages
│   └── de/                     # German translations
│       ├── common.json
│       ├── errors.json
│       ├── validation.json
│       └── success.json
├── config/
│   └── i18n.ts                 # i18n configuration
├── middleware/
│   └── i18n-middleware.ts      # Express middleware
├── utils/
│   └── translate.ts            # Translation utilities
└── types/
    └── i18n.d.ts              # TypeScript type definitions
```

## 🚀 Supported Languages

- **English** (`en`) - Default
- **German** (`de`) - Full support

## 📝 Usage

### 1. In Controllers/Routes

```typescript
import { createTranslationHelpers } from "../utils/translate.js";

export const someController = (req: Request, res: Response) => {
  const { language, tError, tValidation, tSuccess } = createTranslationHelpers(req);

  // Use translation helpers
  const errorMessage = tError("auth.invalid_credentials");
  const successMessage = tSuccess("auth.login_success");

  res.json({
    success: true,
    message: successMessage,
    language,
  });
};
```

### 2. Using Error Classes with Translation

```typescript
import { BadRequestError, ValidationError } from "../middleware/appError.js";

// Simple error with translation key
throw new BadRequestError("Invalid request", undefined, "server.bad_request");

// Validation error with custom key
throw new ValidationError("Email is required", { field: "email" }, "email.required");
```

### 3. Using Request Translation Helpers

```typescript
// After i18n middleware is applied, req has translation methods
app.get("/some-route", (req, res) => {
  const errorMsg = req.translateError("auth.invalid_credentials");
  const validationMsg = req.translateValidation("email.required");
  const successMsg = req.translateSuccess("auth.login_success");

  res.json({ errorMsg, validationMsg, successMsg });
});
```

## 🔧 API Endpoints

### Test Endpoints

The system includes test endpoints to demonstrate i18n functionality:

#### 1. Get Translations

```http
GET /api/v1/test/i18n
Cookie: language=de
```

#### 2. Test Error Translation

```http
GET /api/v1/test/error?type=validation
Cookie: language=de
```

#### 3. Set Language

```http
POST /api/v1/test/language
Content-Type: application/json

{
  "language": "de"
}
```

## 📋 Translation Keys Structure

### Common Messages (`common.json`)

```json
{
  "success": "Success",
  "error": "Error",
  "loading": "Loading...",
  "save": "Save",
  "cancel": "Cancel"
}
```

### Error Messages (`errors.json`)

```json
{
  "server": {
    "internal_error": "Internal server error occurred",
    "not_found": "Resource not found",
    "unauthorized": "Unauthorized access"
  },
  "auth": {
    "invalid_credentials": "Invalid email or password",
    "session_expired": "Your session has expired"
  }
}
```

### Validation Messages (`validation.json`)

```json
{
  "email": {
    "required": "Email is required",
    "invalid": "Please enter a valid email address"
  },
  "password": {
    "required": "Password is required",
    "min_length": "Password must be at least 8 characters long"
  }
}
```

### Success Messages (`success.json`)

```json
{
  "auth": {
    "login_success": "Successfully logged in",
    "registration_success": "Account created successfully"
  },
  "general": {
    "operation_completed": "Operation completed successfully"
  }
}
```

## 🛠 Adding New Languages

1. **Create language directory**: `src/locales/[language-code]/`
2. **Add translation files**: Copy from `en/` and translate
3. **Update configuration**: Add language to `supportedLngs` in `src/config/i18n.ts`
4. **Test**: Use test endpoints to verify translations

Example for French (`fr`):

```bash
mkdir src/locales/fr
cp src/locales/en/*.json src/locales/fr/
# Translate the content in fr/*.json files
```

## 🎯 Best Practices

### 1. Naming Conventions

- Use dot notation: `namespace.category.key`
- Keep keys descriptive: `email.required` not `e1`
- Group related messages: `auth.*`, `validation.*`

### 2. Error Handling

- Always provide fallback English text
- Use translation keys in error classes
- Test with missing translations

### 3. Frontend Integration

- Set language cookie from frontend
- Send `Accept-Language` header
- Use language switching API

## 🔍 Examples

### Setting Language via Cookie

```javascript
// Frontend JavaScript
document.cookie = "language=de; max-age=31536000; path=/; SameSite=Strict";
```

### API Response with Translations

```json
{
  "success": false,
  "message": "E-Mail ist erforderlich",
  "details": {
    "field": "email",
    "code": "VALIDATION_ERROR"
  }
}
```

### Language Detection Priority

1. Cookie: `language=de`
2. Header: `Accept-Language: de-DE,de;q=0.9,en;q=0.8`
3. Query: `?lng=de`
4. Default: `en`

## 🚦 Testing

Use the provided test endpoints:

```bash
# Test English (default)
curl http://localhost:8000/api/v1/test/i18n

# Test German
curl -H "Cookie: language=de" http://localhost:8000/api/v1/test/i18n

# Test error translation
curl -H "Cookie: language=de" http://localhost:8000/api/v1/test/error?type=validation

# Set language
curl -X POST http://localhost:8000/api/v1/test/language \
  -H "Content-Type: application/json" \
  -d '{"language": "de"}'
```

## 🎉 Benefits

1. **User Experience**: Messages in user's preferred language
2. **Maintainability**: Centralized message management
3. **Scalability**: Easy to add new languages
4. **Flexibility**: Cookie-based preference with fallbacks
5. **Developer Friendly**: TypeScript support and helper functions

## 🔮 Future Enhancements

- Content translation (emails, static text)
- Pluralization support
- Date/time localization
- Number formatting
- RTL language support
