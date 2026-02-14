# Config Directory

Centralized configuration management for environment variables, internationalization, and database setup.

## Files

| File | Purpose |
|------|---------|
| `env.ts` | Zod schema validation for all environment variables |
| `i18n.ts` | i18next initialization with language detection |
| `db.ts` | PostgreSQL connection pool setup (deprecated, use Prisma) |
| `messages.ts` | Basic message constants |

## Environment Variables (`env.ts`)

Validates all environment variables at startup using Zod:

```typescript
import { env } from "@/config/env.js";

console.log(env.PORT);           // 8000
console.log(env.DATABASE_URL);   // PostgreSQL connection string
console.log(env.JWT_SECRET);     // JWT signing secret
```

**Required Variables:**
- `PORT` - Server port (default: 8000)
- `REMOTE_DATABASE_URL` - PostgreSQL connection
- `JWT_SECRET` - JWT signing secret
- `RESEND_API_KEY` - Email service (Resend)
- `RESEND_FROM_EMAIL` - Sender email address
- `AWS_*` - S3 credentials

## Internationalization (`i18n.ts`)

i18next setup with:
- **Detection priority:** cookie > header > querystring
- **Languages:** German (de) primary, English (en) fallback
- **Namespaces:** common, errors, validation, success, document-layout
- **Cookie expiry:** 1 year

```typescript
import { initI18n } from "@/config/i18n.js";

// Automatically initialized in server startup
```

## Usage

Configuration is loaded early in server initialization and used globally throughout the application.
