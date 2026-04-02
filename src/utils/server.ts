// IMPORTANT: env must be imported FIRST to load environment variables (including DB_ENV overlays)
// before any route/service modules that instantiate PrismaClient at module scope
import { env } from "@/config/env.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { customLimiter, globalLimiter, authLimiter } from "@/middleware/rateLimiterMiddlware.js";
import { setupI18n } from "@/middleware/i18n-middleware.js";
import swaggerUi from "swagger-ui-express";
import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import path from "path";
import accountRoutes from "@/routes/account-routes.js";
import twoFactorRoutes from "@/routes/two-factor-routes.js";
import adminRoutes from "@/routes/admin-routes.js";
import retentionRoutes from "@/routes/retention-routes.js";
import userRoutes from "@/routes/userRoutes.js";
import roleRoutes from "@/routes/role-routes.js";
import countriesRoute from "@/routes/countries.js";
import healthRoutes from "@/routes/health-routes.js";
import studentRoutes from "@/routes/fahrschule/studentRoutes.js";
import instructorRoutes from "@/routes/fahrschule/instructorRoutes.js";
import branchRoutes from "@/routes/fahrschule/branchRoutes.js";
import classRoutes from "@/routes/fahrschule/classRoutes.js";
import studentPaymentMethodRoutes from "@/routes/fahrschule/paymentMethodRoutes.js";
import tuvRoutes from "@/routes/fahrschule/tuvRoutes.js";
import courseRoutes from "@/routes/fahrschule/courseRoutes.js";
import lessonRoutes from "@/routes/fahrschule/lessonRoutes.js";
import lessonAttendanceRoutes from "@/routes/fahrschule/lessonAttendanceRoutes.js";
import lessonTemplateRoutes from "@/routes/fahrschule/lessonTemplateRoutes.js";
import benefactorRoutes from "@/routes/fahrschule/benefactorRoutes.js";
import vehicleRoutes from "@/routes/fahrschule/vehicleRoutes.js";
import testPlannerRoutes, {
  availableTestPlansRoutes,
} from "@/routes/fahrschule/testPlannerRoutes.js";
import trainingAppointmentsRoutes from "@/routes/fahrschule/trainingAppointmentsRoutes.js";
import priceListRoutes, {
  priceListEntryProductsRoutes,
  priceListItemsRoutes,
} from "@/routes/fahrschule/priceListRoutes.js";
import taxRateRoutes from "@/routes/fahrschule/static-data/taxRateRoutes.js";
import priceListEntryTypeRoutes from "@/routes/fahrschule/static-data/priceListEntryTypesRoutes.js";
import trainingDetailRoutes from "@/routes/fahrschule/trainingDetailsRoutes.js";
import creditTransactionRoutes from "@/routes/fahrschule/creditTransactionRoutes.js";
import couponRoutes from "@/routes/fahrschule/coupon-routes.js";
import studentLicenseRoutes from "@/routes/fahrschule/studentLicenseRoutes.js";
import licenseRulesRoutes from "@/routes/fahrschule/licenseRulesRoutes.js";
import paymentRoutes from "@/routes/fahrschule/payment-routes.js";
import {
  studentBenefactorConfigRoutes,
  benefactorConfigRoutes,
} from "@/routes/fahrschule/benefactor-config-routes.js";
import { errorHandler, notFound } from "@/middleware/errorMiddleware.js";
import invoiceRoutes from "@/routes/fahrschule/invoice-routes.js";
import fileUploadRouter from "@/routes/fahrschule/files-routes.js";
import featuredImageRouter from "@/routes/fahrschule/featured-image-routes.js";
import documentRoutes from "@/routes/document-routes.js";
import documentSignSessionRoutes from "@/routes/document-sign-session-routes.js";
import auditRoutes from "@/routes/audit-routes.js";
import notificationRoutes from "@/routes/notification-routes.js";
import bookingRequestRoutes from "@/routes/fahrschule/bookingRequestRoutes.js";
import leaveRequestRoutes from "@/routes/fahrschule/leaveRequestRoutes.js";
import lessonOfferRoutes from "@/routes/fahrschule/lessonOfferRoutes.js";
import studentLessonsRoutes from "@/routes/fahrschule/studentLessonsRoutes.js";
import lessonRatingRoutes from "@/routes/fahrschule/lessonRatingRoutes.js";
import companySettingsRoutes from "@/routes/fahrschule/companySettingsRoutes.js";
import websiteRoutes from "@/routes/fahrschule/website-routes.js";
import calendarRoutes from "@/routes/fahrschule/calendarRoutes.js";
import analyticsRoutes from "@/routes/fahrschule/analyticsRoutes.js";
import paymentCollectionRoutes from "@/routes/fahrschule/paymentCollectionRoutes.js";
import reconciliationRoutes from "@/routes/fahrschule/reconciliationRoutes.js";
import contactRoutes from "@/routes/contact-routes.js";
import costEstimateRoutes from "@/routes/cost-estimate-routes.js";
import stripeRoutes from "@/routes/stripe-routes.js";
import issueReportRoutes from "@/routes/issue-report-routes.js";
import webhookRoutes from "@/routes/webhook-routes.js";
import { handleWebhook } from "@/controllers/stripe-controller.js";
import { handleStandaloneWebhook } from "@/controllers/standalone/standalone-webhook-controller.js";
import standaloneRoutes from "@/routes/standalone/index.js";
import emailRoutes from "@/routes/email-routes.js";
import qrAttendanceRoutes from "@/routes/fahrschule/qrAttendanceRoutes.js";
import regulatoryRoutes from "@/routes/fahrschule/regulatoryRoutes.js";
import adkRoutes from "@/routes/fahrschule/adkRoutes.js";
import webPushRoutes from "@/routes/web-push-routes.js";

export function createServer() {
  // Environment variables are loaded by @/config/env.ts (imported at top of file)
  // including DB_ENV overlays for database switching
  const app = express();

  // Trust proxy configuration for cloud deployments (Render, AWS, nginx, etc.)
  // Use number 1 to trust the first proxy hop, or configure via environment variable
  // This ensures correct client IP extraction from X-Forwarded-For header
  const trustProxyEnv = process.env.TRUST_PROXY;
  const trustProxyConfig =
    trustProxyEnv === "true" ? 1 : trustProxyEnv ? Number(trustProxyEnv) || 1 : 1;
  app.set("trust proxy", trustProxyConfig);

  // CORS configuration for production cross-origin requests
  const corsOptions = {
    origin: env.CORS_ORIGINS.split(","),
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
    credentials: true, // Required for cookies in cross-origin requests
    optionsSuccessStatus: 200,
    // Expose Set-Cookie header to allow cookies to be set cross-origin
    exposedHeaders: ["Set-Cookie", "set-cookie"],
    // Allow credentials-related headers
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Accept",
      "Accept-Language",
      "X-Device-Id",
      "X-Client-Type", // For mobile client detection
    ],
  };

  app.use(cors(corsOptions));

  // Stripe webhook routes - must come BEFORE express.json() middleware
  // Stripe requires raw body for signature verification
  app.post("/api/v1/stripe/webhooks", express.raw({ type: "application/json" }), handleWebhook);
  app.post(
    "/api/v1/standalone/stripe/webhooks",
    express.raw({ type: "application/json" }),
    handleStandaloneWebhook
  );

  // Middleware
  app.use(helmet());
  app.use(helmet.referrerPolicy({ policy: "strict-origin-when-cross-origin" }));
  app.use(
    helmet.hsts({
      maxAge: 31536000, // one year in seconds
      includeSubDomains: true,
      preload: true,
    })
  );

  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  app.use(cookieParser());

  // Setup i18n middleware for internationalization
  app.use(setupI18n);

  app.use(globalLimiter);

  // Apply middleware
  app.use(express.json({ limit: "10mb" }));
  // ...other middleware

  // Swagger API Documentation (disabled in production for security)
  if (process.env.NODE_ENV !== "production") {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const swaggerPath = path.resolve(__dirname, "../../swagger-output.json");

    if (existsSync(swaggerPath)) {
      const swaggerDocument = JSON.parse(readFileSync(swaggerPath, "utf-8"));
      app.use(
        "/api-docs",
        swaggerUi.serve,
        swaggerUi.setup(swaggerDocument, {
          customCss: ".swagger-ui .topbar { display: none }",
          customSiteTitle: "BABM API Documentation",
          swaggerOptions: {
            persistAuthorization: true,
            docExpansion: "none",
            filter: true,
            tagsSorter: "alpha",
            operationsSorter: "alpha",
          },
        })
      );
      // Serve raw spec for programmatic access
      app.get("/api-docs.json", (_req, res) => {
        res.json(swaggerDocument);
      });
    }
  }

  // Authentication Routes (Account-based only) - Apply auth limiter for security
  app.use("/api/v1/accounts", authLimiter, accountRoutes);
  app.use("/api/v1/2fa", twoFactorRoutes);
  // IMPORTANT: More specific routes must come BEFORE less specific ones
  // /api/v1/admin/retention must be before /api/v1/admin to avoid middleware conflicts
  app.use("/api/v1/admin/retention", customLimiter, retentionRoutes);
  app.use("/api/v1/admin", customLimiter, adminRoutes);
  app.use("/api/v1/users", customLimiter, userRoutes);
  app.use("/api/v1/roles", customLimiter, roleRoutes);

  // Fetch all countries
  app.use("/api/v1/countries", countriesRoute);

  // Health check route
  app.use("/api/v1/health", healthRoutes);

  app.use("/api/v1/fahrschule/files", customLimiter, fileUploadRouter);
  app.use("/api/v1/documents", customLimiter, documentRoutes);
  app.use("/api/v1/document-sign-sessions", customLimiter, documentSignSessionRoutes);
  app.use("/api/v1/audit", customLimiter, auditRoutes);
  app.use("/api/v1/notifications", customLimiter, notificationRoutes);
  app.use("/api/v1/web-push", customLimiter, webPushRoutes);

  // Fahrschule Routes
  app.use("/api/v1/fahrschule/students", customLimiter, studentRoutes);
  app.use("/api/v1/fahrschule/instructors", customLimiter, instructorRoutes);
  app.use("/api/v1/fahrschule/branches", customLimiter, branchRoutes);
  app.use("/api/v1/fahrschule/classes", customLimiter, classRoutes);
  app.use("/api/v1/fahrschule/payment-methods", customLimiter, studentPaymentMethodRoutes);
  app.use("/api/v1/fahrschule/payments", customLimiter, paymentRoutes);
  app.use("/api/v1/fahrschule/tuvs", customLimiter, tuvRoutes);
  app.use("/api/v1/fahrschule/invoices", customLimiter, invoiceRoutes);
  app.use("/api/v1/fahrschule/courses", customLimiter, courseRoutes);
  app.use("/api/v1/fahrschule/lessons", customLimiter, lessonRoutes);
  app.use("/api/v1/fahrschule", customLimiter, lessonAttendanceRoutes);
  app.use("/api/v1/fahrschule", customLimiter, qrAttendanceRoutes);
  app.use("/api/v1/fahrschule/lesson-templates", customLimiter, lessonTemplateRoutes);
  app.use("/api/v1/fahrschule/benefactors", customLimiter, benefactorRoutes);
  app.use("/api/v1/fahrschule/students/:studentId", customLimiter, studentBenefactorConfigRoutes);
  app.use("/api/v1/fahrschule/benefactor-configs", customLimiter, benefactorConfigRoutes);
  app.use("/api/v1/fahrschule/vehicles", customLimiter, vehicleRoutes);
  app.use("/api/v1/fahrschule/test-plans", customLimiter, testPlannerRoutes);
  app.use("/api/v1/fahrschule/available-test-plans", customLimiter, availableTestPlansRoutes);
  app.use("/api/v1/fahrschule/appointments", customLimiter, trainingAppointmentsRoutes);
  app.use("/api/v1/fahrschule/price-lists", customLimiter, priceListRoutes);
  app.use("/api/v1/fahrschule/price-list-items", customLimiter, priceListItemsRoutes);
  app.use("/api/v1/fahrschule/tax-rates", customLimiter, taxRateRoutes);
  app.use("/api/v1/fahrschule/price-list-entry-types", customLimiter, priceListEntryTypeRoutes);
  app.use("/api/v1/fahrschule/price-list-products", customLimiter, priceListEntryProductsRoutes);
  app.use("/api/v1/fahrschule/training-details", customLimiter, trainingDetailRoutes);
  app.use("/api/v1/fahrschule/featured-images", customLimiter, featuredImageRouter);
  app.use("/api/v1/fahrschule/credit-transactions", customLimiter, creditTransactionRoutes);
  app.use("/api/v1/fahrschule/coupons", customLimiter, couponRoutes);
  app.use("/api/v1/fahrschule/students", customLimiter, studentLicenseRoutes);
  app.use("/api/v1/fahrschule/license-rules", customLimiter, licenseRulesRoutes);
  app.use("/api/v1/fahrschule/booking-requests", customLimiter, bookingRequestRoutes);
  app.use("/api/v1/fahrschule/leave-requests", customLimiter, leaveRequestRoutes);
  app.use("/api/v1/fahrschule/lesson-offers", customLimiter, lessonOfferRoutes);
  app.use("/api/v1/fahrschule/students/:studentId/lessons", customLimiter, studentLessonsRoutes);
  app.use("/api/v1/fahrschule/ratings", customLimiter, lessonRatingRoutes);
  app.use("/api/v1/fahrschule/company-settings", customLimiter, companySettingsRoutes);
  app.use("/api/v1/website", customLimiter, websiteRoutes);
  app.use("/api/v1/fahrschule/calendar", customLimiter, calendarRoutes);
  app.use("/api/v1/fahrschule/analytics", customLimiter, analyticsRoutes);
  app.use("/api/v1/fahrschule/payment-collection", customLimiter, paymentCollectionRoutes);
  app.use("/api/v1/fahrschule/reconciliation", customLimiter, reconciliationRoutes);
  app.use("/api/v1/fahrschule/regulatory", customLimiter, regulatoryRoutes);
  app.use("/api/v1/fahrschule/adk", customLimiter, adkRoutes);
  app.use("/api/v1/fahrschule/cost-estimates", customLimiter, costEstimateRoutes);
  app.use("/api/v1/contacts", customLimiter, contactRoutes);
  app.use("/api/v1/issue-reports", customLimiter, issueReportRoutes);
  app.use("/api/v1/email", customLimiter, emailRoutes);

  // Webhook Routes (external services like Jira)
  // Note: Webhooks use their own authentication (secrets) instead of user auth
  app.use("/api/v1/webhooks", webhookRoutes);

  // Stripe Payment Integration Routes
  // Note: The /api/v1/stripe/webhooks endpoint is handled separately above with raw body parsing
  app.use("/api/v1/stripe", customLimiter, stripeRoutes);

  // Standalone Invoice System Routes
  app.use("/api/v1/standalone", customLimiter, standaloneRoutes);

  app.get("/", (_, res) => {
    res.status(200).json({ message: "BA Business Manger API" });
  });

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
