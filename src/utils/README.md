# Utils Directory

Reusable utility functions, helpers, and integration adapters.

## Structure

```
utils/
├── Translation Helpers
│   ├── translate.ts                    # Core translation wrapper
│   ├── response-translation-helper.ts  # API response messages
│   ├── validation-translation-helper.ts # Validation errors
│   ├── service-translation-helper.ts   # Service-level translations
│   └── enum-localization.ts            # Enum value translations
│
├── Document & PDF
│   ├── pdf-generator.ts                # Puppeteer HTML-to-PDF
│   ├── document-variables.ts           # Template variable substitution
│   ├── document-validation-helper.ts   # Document validation
│   └── template-utils.ts               # Template rendering
│
├── External Services
│   ├── sendGrid.ts                     # SendGrid email wrapper
│   ├── server.ts                       # Express app factory
│   └── system-init.ts                  # Startup initialization
│
├── Notifications
│   ├── notification-templates.ts       # Message templates
│   └── admin-notification-helper.ts    # Admin alerts
│
├── Validation
│   └── email-validation.ts             # Email format validation
│
├── Formatting
│   └── format-date.ts                  # Date formatting
│
├── Editor
│   └── tiptap-utils.ts                 # Rich text utilities
│
└── fahrschule/                         # Domain-specific utilities
    └── ...
```

## Translation Helpers

### Response Messages

```typescript
import { createResponseMessages, getLanguageFromReq } from "@/utils/response-translation-helper.js";

const language = getLanguageFromReq(req);
const { tSuccess, tError } = createResponseMessages(language);

res.json({ message: tSuccess("student.created") });
```

### Validation Messages

```typescript
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

const { tValidation } = createValidationMessages(language);
const errorMsg = tValidation("email.invalid");
```

## PDF Generation

```typescript
import { generatePdf } from "@/utils/pdf-generator.js";

const pdfBuffer = await generatePdf(htmlContent, {
  format: "A4",
  printBackground: true,
  margin: { top: "20mm", right: "15mm", bottom: "20mm", left: "15mm" }
});
```

## Email Sending

```typescript
import { sendEmail } from "@/utils/sendGrid.js";

await sendEmail({
  to: "user@example.com",
  subject: "Welcome",
  html: "<h1>Welcome to our service</h1>"
});
```

## Date Formatting

```typescript
import { formatDate, formatDateTime } from "@/utils/format-date.js";

const date = formatDate(new Date());       // "01.01.2024"
const dateTime = formatDateTime(new Date()); // "01.01.2024 14:30"
```

## Server Factory

```typescript
import { createServer } from "@/utils/server.js";

const app = createServer();
app.listen(8000);
```

## Adding New Utilities

1. Create file in `/utils/` or subdirectory
2. Export named functions (not default)
3. Keep functions pure when possible
4. Accept `language` parameter for i18n
5. Handle errors gracefully
6. Add JSDoc comments for complex functions
