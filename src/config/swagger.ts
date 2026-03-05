/**
 * Swagger/OpenAPI spec generator
 *
 * Boots the Express app (without listening) and extracts all registered routes
 * to build an OpenAPI 3.0 spec. Run via: pnpm swagger:generate
 */

import path from "path";
import { writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { createServer } from "../utils/server.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// Route prefix → tag mapping
// ============================================================================

const TAG_MAP: Record<string, string> = {
  "/api/v1/accounts": "Auth",
  "/api/v1/2fa": "2FA",
  "/api/v1/admin/retention": "Data Retention",
  "/api/v1/admin": "Admin",
  "/api/v1/users": "Users",
  "/api/v1/roles": "Roles",
  "/api/v1/countries": "Countries",
  "/api/v1/health": "Health",
  "/api/v1/documents": "Documents",
  "/api/v1/document-sign-sessions": "Document Signing",
  "/api/v1/audit": "Audit",
  "/api/v1/notifications": "Notifications",
  "/api/v1/web-push": "Web Push",
  "/api/v1/contacts": "Contacts",
  "/api/v1/issue-reports": "Issue Reports",
  "/api/v1/email": "Email",
  "/api/v1/webhooks": "Webhooks",
  "/api/v1/stripe": "Stripe",
  "/api/v1/standalone": "Standalone",
  "/api/v1/fahrschule/files": "Files",
  "/api/v1/fahrschule/students": "Students",
  "/api/v1/fahrschule/instructors": "Instructors",
  "/api/v1/fahrschule/branches": "Branches",
  "/api/v1/fahrschule/classes": "Classes",
  "/api/v1/fahrschule/payment-methods": "Payment Methods",
  "/api/v1/fahrschule/payments": "Payments",
  "/api/v1/fahrschule/tuvs": "TUV",
  "/api/v1/fahrschule/invoices": "Invoices",
  "/api/v1/fahrschule/courses": "Courses",
  "/api/v1/fahrschule/lessons": "Lessons",
  "/api/v1/fahrschule/lesson-templates": "Lesson Templates",
  "/api/v1/fahrschule/benefactors": "Benefactors",
  "/api/v1/fahrschule/benefactor-configs": "Benefactors",
  "/api/v1/fahrschule/vehicles": "Vehicles",
  "/api/v1/fahrschule/test-plans": "Test Plans",
  "/api/v1/fahrschule/available-test-plans": "Test Plans",
  "/api/v1/fahrschule/appointments": "Appointments",
  "/api/v1/fahrschule/price-lists": "Price Lists",
  "/api/v1/fahrschule/price-list-items": "Price Lists",
  "/api/v1/fahrschule/price-list-products": "Price Lists",
  "/api/v1/fahrschule/price-list-entry-types": "Price Lists",
  "/api/v1/fahrschule/tax-rates": "Price Lists",
  "/api/v1/fahrschule/training-details": "Training Details",
  "/api/v1/fahrschule/featured-images": "Files",
  "/api/v1/fahrschule/credit-transactions": "Credit Transactions",
  "/api/v1/fahrschule/coupons": "Coupons",
  "/api/v1/fahrschule/license-rules": "License Rules",
  "/api/v1/fahrschule/booking-requests": "Booking Requests",
  "/api/v1/fahrschule/leave-requests": "Leave Requests",
  "/api/v1/fahrschule/lesson-offers": "Lesson Offers",
  "/api/v1/fahrschule/ratings": "Lesson Ratings",
  "/api/v1/fahrschule/company-settings": "Company Settings",
  "/api/v1/fahrschule/calendar": "Calendar",
  "/api/v1/fahrschule/analytics": "Analytics",
  "/api/v1/fahrschule/payment-collection": "Payment Collection",
  "/api/v1/fahrschule/reconciliation": "Reconciliation",
  "/api/v1/fahrschule/cost-estimates": "Cost Estimates",
};

// ============================================================================
// Extract routes from Express app
// ============================================================================

interface RouteInfo {
  method: string;
  path: string;
}

function extractRoutes(app: ReturnType<typeof createServer>): RouteInfo[] {
  const routes: RouteInfo[] = [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function walkStack(stack: any[], basePath: string) {
    for (const layer of stack) {
      if (layer.route) {
        // Direct route
        const methods = Object.keys(layer.route.methods);
        for (const method of methods) {
          const fullPath = basePath + layer.route.path;
          routes.push({ method: method.toUpperCase(), path: normalizePath(fullPath) });
        }
      } else if (layer.name === "router" && layer.handle?.stack) {
        // Sub-router
        const prefix = extractPrefix(layer);
        walkStack(layer.handle.stack, basePath + prefix);
      }
    }
  }

  function extractPrefix(layer: { regexp?: RegExp; keys?: { name: string }[] }): string {
    if (!layer.regexp) return "";
    const match = layer.regexp
      .toString()
      .replace("/^", "")
      .replace("\\/?(?=\\/|$)/i", "")
      .replace(/\\\//g, "/");
    // Clean up regex artifacts
    return match.replace(/[?+*()]/g, "").replace(/\/+/g, "/");
  }

  function normalizePath(p: string): string {
    return p
      .replace(/\/+/g, "/") // Remove double slashes
      .replace(/\/$/, "") // Remove trailing slash
      .replace(/:(\w+)/g, "{$1}"); // Express :param → OpenAPI {param}
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  walkStack((app as any)._router.stack, "");
  return routes;
}

// ============================================================================
// Resolve tag for a path
// ============================================================================

function resolveTag(routePath: string): string {
  // Convert {param} back to :param for matching
  const expressPath = routePath.replace(/\{(\w+)\}/g, ":$1");

  // Try longest prefix match
  const sortedPrefixes = Object.keys(TAG_MAP).sort((a, b) => b.length - a.length);
  for (const prefix of sortedPrefixes) {
    if (expressPath.startsWith(prefix)) {
      return TAG_MAP[prefix];
    }
  }

  // Fallback: lesson attendance and QR routes under /api/v1/fahrschule
  if (expressPath.includes("attendance")) return "Lesson Attendance";
  if (expressPath.includes("qr-attendance")) return "Lesson Attendance";

  return "Other";
}

// ============================================================================
// Build OpenAPI spec
// ============================================================================

function buildSpec(routes: RouteInfo[]) {
  const paths: Record<string, Record<string, object>> = {};
  const usedTags = new Set<string>();

  for (const route of routes) {
    const tag = resolveTag(route.path);
    usedTags.add(tag);

    if (!paths[route.path]) {
      paths[route.path] = {};
    }

    const method = route.method.toLowerCase();
    const operationId = `${method}_${route.path.replace(/[^a-zA-Z0-9]/g, "_").replace(/_+/g, "_")}`;

    // Extract path parameters
    const pathParams: object[] = [];
    const paramMatches = route.path.matchAll(/\{(\w+)\}/g);
    for (const m of paramMatches) {
      pathParams.push({
        name: m[1],
        in: "path",
        required: true,
        schema: { type: "string" },
      });
    }

    const operation: Record<string, unknown> = {
      tags: [tag],
      operationId,
      summary: `${route.method} ${route.path}`,
      parameters: [
        ...pathParams,
        ...(method === "get"
          ? [
              {
                name: "Accept-Language",
                in: "header",
                description: "Language for response messages (de, en)",
                required: false,
                schema: { type: "string", enum: ["de", "en"], default: "de" },
              },
            ]
          : []),
      ],
      responses: {
        "200": {
          description: "Successful operation",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SuccessResponse" },
            },
          },
        },
        "401": { description: "Unauthorized - Invalid or missing authentication" },
        "403": { description: "Forbidden - Insufficient permissions" },
        "404": { description: "Resource not found" },
        "500": { description: "Internal server error" },
      },
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
    };

    // Add request body for write methods
    if (["post", "put", "patch"].includes(method)) {
      operation.requestBody = {
        content: {
          "application/json": {
            schema: { type: "object" },
          },
        },
      };
      // Add Accept-Language header to write methods too
      (operation.parameters as object[]).push({
        name: "Accept-Language",
        in: "header",
        description: "Language for response messages (de, en)",
        required: false,
        schema: { type: "string", enum: ["de", "en"], default: "de" },
      });
    }

    paths[route.path][method] = operation;
  }

  // Build tags array (only used tags)
  const allTags = [
    { name: "Health", description: "Health check endpoints" },
    { name: "Auth", description: "Authentication & account management" },
    { name: "2FA", description: "Two-factor authentication" },
    { name: "Admin", description: "Admin management" },
    { name: "Roles", description: "Role & permission management" },
    { name: "Users", description: "User management" },
    { name: "Students", description: "Student management" },
    { name: "Instructors", description: "Instructor management" },
    { name: "Branches", description: "Branch management" },
    { name: "Classes", description: "Class management" },
    { name: "Courses", description: "Course management" },
    { name: "Lessons", description: "Lesson management" },
    { name: "Lesson Templates", description: "Lesson template management" },
    { name: "Lesson Attendance", description: "Lesson attendance tracking" },
    { name: "Lesson Offers", description: "Lesson offer management" },
    { name: "Lesson Ratings", description: "Lesson rating management" },
    { name: "Booking Requests", description: "Booking request management" },
    { name: "Leave Requests", description: "Leave request management" },
    { name: "Appointments", description: "Training appointment management" },
    { name: "Calendar", description: "Calendar & scheduling" },
    { name: "Vehicles", description: "Vehicle management" },
    { name: "Invoices", description: "Invoice management" },
    { name: "Payments", description: "Payment management" },
    { name: "Payment Methods", description: "Payment method management" },
    { name: "Payment Collection", description: "Payment collection" },
    { name: "Credit Transactions", description: "Credit transaction management" },
    { name: "Coupons", description: "Coupon management" },
    { name: "Cost Estimates", description: "Cost estimate management" },
    { name: "Benefactors", description: "Benefactor management" },
    { name: "Price Lists", description: "Price list management" },
    { name: "Documents", description: "Document management" },
    { name: "Document Signing", description: "Document signing sessions" },
    { name: "License Rules", description: "License rule management" },
    { name: "Training Details", description: "Training detail management" },
    { name: "Test Plans", description: "Test planner management" },
    { name: "TUV", description: "TUV inspection management" },
    { name: "Notifications", description: "Notification management" },
    { name: "Web Push", description: "Web push subscription management" },
    { name: "Email", description: "Email management" },
    { name: "Analytics", description: "Analytics & reporting" },
    { name: "Reconciliation", description: "Financial reconciliation" },
    { name: "Company Settings", description: "Company settings management" },
    { name: "Contacts", description: "Contact management" },
    { name: "Issue Reports", description: "Issue report management" },
    { name: "Audit", description: "Audit log management" },
    { name: "Data Retention", description: "Data retention management" },
    { name: "Files", description: "File upload management" },
    { name: "Stripe", description: "Stripe payment integration" },
    { name: "Webhooks", description: "Webhook endpoints" },
    { name: "Standalone", description: "Standalone invoice system" },
    { name: "Countries", description: "Country data" },
  ];

  return {
    openapi: "3.0.0",
    info: {
      title: "BA Business Manager API",
      description:
        "German driving school management system API. Handles students, instructors, lessons, payments, documents, and more.",
      version: "1.0.0",
      contact: { name: "BABM Development Team" },
    },
    servers: [
      { url: `http://localhost:${process.env.PORT || 8000}`, description: "Local development" },
      { url: "https://api.your-domain.com", description: "Production" },
    ],
    tags: allTags.filter(t => usedTags.has(t.name)),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "JWT access token",
        },
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "accessToken",
          description: "JWT access token stored in httpOnly cookie",
        },
      },
      schemas: {
        SuccessResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: true },
            message: { type: "string", example: "Operation completed successfully" },
            data: { type: "object" },
          },
        },
        ErrorResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string", example: "An error occurred" },
            errors: { type: "object" },
          },
        },
        PaginatedResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: true },
            message: { type: "string" },
            data: { type: "array", items: { type: "object" } },
            total: { type: "integer", example: 0 },
            page: { type: "integer", example: 1 },
            limit: { type: "integer", example: 20 },
          },
        },
      },
    },
  };
}

// ============================================================================
// Main
// ============================================================================

async function generate() {
  const app = createServer();
  const routes = extractRoutes(app);

  // Filter out swagger and root routes from the spec
  const apiRoutes = routes.filter(r => r.path.startsWith("/api/") && !r.path.includes("api-docs"));

  console.log(`Found ${apiRoutes.length} API endpoints`);

  const spec = buildSpec(apiRoutes);
  const outputPath = path.resolve(__dirname, "../../swagger-output.json");
  writeFileSync(outputPath, JSON.stringify(spec, null, 2));
  console.log(`OpenAPI spec written to: ${outputPath}`);

  // Print summary by tag
  const tagCounts: Record<string, number> = {};
  for (const route of apiRoutes) {
    const tag = resolveTag(route.path);
    tagCounts[tag] = (tagCounts[tag] || 0) + 1;
  }
  console.log("\nEndpoints by tag:");
  for (const [tag, count] of Object.entries(tagCounts).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${tag}: ${count}`);
  }

  process.exit(0);
}

generate();
