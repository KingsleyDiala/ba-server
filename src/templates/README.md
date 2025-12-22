# Templates Directory

HTML and data templates for documents, emails, and invoices.

## Structure

```
templates/
├── documents/               # PDF document templates (11 files)
│   ├── agb.html            # Terms and conditions
│   ├── ausbildungsnachweis.html  # Training record
│   ├── ausbildungsvertrag.html   # Training contract
│   ├── bescheinigung.html  # Certificate
│   ├── datenschutz.html    # Privacy policy
│   ├── pruefungsantrag.html # Test application
│   ├── rechnung.html       # Invoice
│   └── ...
├── email/                   # Email templates
│   ├── appointment-reminder-sendgrid.html
│   └── resetPassword.ts
└── invoice/                 # Invoice template data
```

## Document Templates

HTML templates with variable placeholders:

```html
<!DOCTYPE html>
<html>
<head>
  <style>
    /* Styling for PDF */
  </style>
</head>
<body>
  <h1>Ausbildungsvertrag</h1>
  <p>Name: {{studentName}}</p>
  <p>Geburtsdatum: {{birthDate}}</p>
  <p>Fahrschule: {{schoolName}}</p>
</body>
</html>
```

## Variable Injection

Templates use `{{variable}}` placeholders:

```typescript
import { renderTemplate } from "@/utils/template-utils.js";

const html = await renderTemplate("ausbildungsvertrag.html", {
  studentName: "Max Mustermann",
  birthDate: "01.01.2000",
  schoolName: "Fahrschule Berlin"
});
```

## PDF Generation

Templates are rendered to PDF using Puppeteer:

```typescript
import { generatePdf } from "@/utils/pdf-generator.js";

const pdfBuffer = await generatePdf(html, {
  format: "A4",
  margin: { top: "20mm", bottom: "20mm" }
});
```

## Email Templates

Email templates support:
- HTML formatting
- SendGrid integration
- Test data JSON for preview

```typescript
// resetPassword.ts
export const resetPasswordTemplate = (name: string, resetLink: string) => `
  <h1>Password Reset</h1>
  <p>Hello ${name},</p>
  <p>Click <a href="${resetLink}">here</a> to reset your password.</p>
`;
```

## Adding New Templates

1. Create HTML file in appropriate directory
2. Use `{{variable}}` for dynamic content
3. Add corresponding rendering in `document-service.ts`
4. Test PDF output with various data
