# Locales Directory

Multi-language translation files organized by language code and namespace.

## Structure

```
locales/
├── de/                      # German (primary language)
│   ├── common.json          # UI basics (save, cancel, delete)
│   ├── errors.json          # Error messages
│   ├── validation.json      # Form validation messages
│   ├── success.json         # Success messages
│   ├── document-layout.json # Document templates
│   ├── invoice.json         # Invoice strings
│   └── payment.json         # Payment strings
└── en/                      # English (fallback)
    └── (same structure)
```

## Key Structure

Use nested keys for organization:

```json
{
  "auth": {
    "invalid_credentials": "Invalid email or password",
    "session_expired": "Your session has expired",
    "login_success": "Successfully logged in"
  },
  "student": {
    "created": "Student created successfully",
    "not_found": "Student not found",
    "updated": "Student information updated"
  }
}
```

## Usage in Code

```typescript
import { createTranslationHelpers } from "@/utils/translate.js";

const { t, tError, tSuccess } = createTranslationHelpers(language);

// Access translations
const message = t("auth.invalid_credentials");
const errorMsg = tError("student.not_found");
const successMsg = tSuccess("student.created");
```

## Adding Translations

1. Add key to **both** `de/` and `en/` files
2. Use descriptive, nested key names
3. Keep messages user-friendly
4. Test both languages

## Namespaces

| Namespace | Purpose |
|-----------|---------|
| `common` | Shared UI text |
| `errors` | Error messages |
| `validation` | Form validation |
| `success` | Success notifications |
| `document-layout` | PDF templates |
| `invoice` | Invoice-specific |
| `payment` | Payment-related |
