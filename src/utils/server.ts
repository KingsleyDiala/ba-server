import express from "express";
import cors from "cors";
import { protect } from "../../src/middleware/authMiddleware.js";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import {
  authLimiter,
  customLimiter,
  globalLimiter,
} from "../../src/middleware/rateLimiterMiddlware.js";
import authRoutes from "../../src/routes/authRoutes.js";
import userRoutes from "../../src/routes/userRoutes.js";
import appThemeRoutes from "../../src/routes/appTheme.js";
import countriesRoute from "../../src/routes/countries.js";
import ticketRoutes from "../../src/routes/fahrschule/ticketRoutes.js";
import studentRoutes from "../../src/routes/fahrschule/studentRoutes.js";
import instructorRoutes from "../../src/routes/fahrschule/instructorRoutes.js";
import branchRoutes from "../../src/routes/fahrschule/branchRoutes.js";
import classRoutes from "../../src/routes/fahrschule/classRoutes.js";
import studentPaymentMethodRoutes from "../../src/routes/fahrschule/paymentMethodRoutes.js";
import tuvRoutes from "../../src/routes/fahrschule/tuvRoutes.js";
import courseRoutes from "../../src/routes/fahrschule/courseRoutes.js";
import lessonRoutes from "../../src/routes/fahrschule/lessonRoutes.js";
import benefactorRoutes from "../../src/routes/fahrschule/benefactorRoutes.js";
import vehicleRoutes from "../../src/routes/fahrschule/vehicleRoutes.js";
import testPlannerRoutes, {
  availableTestPlansRoutes,
} from "../../src/routes/fahrschule/testPlannerRoutes.js";
import trainingAppointmentsRoutes from "../../src/routes/fahrschule/trainingAppointmentsRoutes.js";
import priceListRoutes, {
  priceListEntryProductsRoutes,
  priceListItemsRoutes,
} from "../../src/routes/fahrschule/priceListRoutes.js";
import taxRateRoutes from "../../src/routes/fahrschule/static-data/taxRateRoutes.js";
import priceListEntryTypeRoutes from "../../src/routes/fahrschule/static-data/priceListEntryTypesRoutes.js";
import trainingDetailRoutes from "../../src/routes/fahrschule/trainingDetailsRoutes.js";
import creditTransactionRoutes from "../../src/routes/fahrschule/creditTransactionRoutes.js";
import {
  errorHandler,
  notFound,
} from "../../src/middleware/errorMiddleware.js";
import * as dotenv from "dotenv";
import invoiceRoutes from "../../src/routes/fahrschule/invoice-routes.js";
import fileUploadRouter from "../../src/routes/fahrschule/file-upload-routes.js";
import featuredImageRouter from "../../src/routes/fahrschule/featured-image-routes.js";

export function createServer() {
  dotenv.config();
  const app = express();

  // Trust Render's proxy (specific IPs or 'loopback' for safety)
  app.set("trust proxy", ["loopback", "linklocal", "uniquelocal"]);

  const corsOptions = {
    origin: process.env.CORS_ORIGINS.split(","),
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
    credentials: true,
    optionSuccessStatus: 200,
  };

  app.use(cors(corsOptions));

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

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.use(cookieParser());

  app.use(globalLimiter);

  // Apply middleware
  app.use(express.json());
  // ...other middleware

  // Authentication Routes
  app.use("/api/v1/auth", authLimiter, authRoutes);
  app.use("/api/v1/users", customLimiter, userRoutes);

  // App Theme Routes
  app.use("/api/v1/app-theme", appThemeRoutes);

  // Fetch all countries
  app.use("/api/v1/countries", countriesRoute);

  // Fahrschule Routes
  app.use("/api/v1/fahrschule/tickets", customLimiter, ticketRoutes);
  app.use("/api/v1/fahrschule/students", customLimiter, studentRoutes);
  app.use("/api/v1/fahrschule/instructors", customLimiter, instructorRoutes);
  app.use("/api/v1/fahrschule/branches", customLimiter, branchRoutes);
  app.use("/api/v1/fahrschule/classes", customLimiter, classRoutes);
  app.use(
    "/api/v1/fahrschule/payment-methods",
    customLimiter,
    studentPaymentMethodRoutes
  );
  app.use("/api/v1/fahrschule/file-upload", customLimiter, fileUploadRouter);
  app.use("/api/v1/fahrschule/tuvs", customLimiter, tuvRoutes);
  app.use("/api/v1/fahrschule/invoices", customLimiter, invoiceRoutes);
  app.use("/api/v1/fahrschule/courses", customLimiter, courseRoutes);
  app.use("/api/v1/fahrschule/lessons", customLimiter, lessonRoutes);
  app.use("/api/v1/fahrschule/benefactors", customLimiter, benefactorRoutes);
  app.use("/api/v1/fahrschule/vehicles", customLimiter, vehicleRoutes);
  app.use("/api/v1/fahrschule/test-plans", customLimiter, testPlannerRoutes);
  app.use(
    "/api/v1/fahrschule/available-test-plans",
    customLimiter,
    availableTestPlansRoutes
  );
  app.use(
    "/api/v1/fahrschule/appointments",
    customLimiter,
    trainingAppointmentsRoutes
  );
  app.use("/api/v1/fahrschule/price-lists", customLimiter, priceListRoutes);
  app.use(
    "/api/v1/fahrschule/price-list-items",
    customLimiter,
    priceListItemsRoutes
  );
  app.use("/api/v1/fahrschule/tax-rates", customLimiter, taxRateRoutes);
  app.use(
    "/api/v1/fahrschule/price-list-entry-types",
    customLimiter,
    priceListEntryTypeRoutes
  );
  app.use(
    "/api/v1/fahrschule/price-list-products",
    customLimiter,
    priceListEntryProductsRoutes
  );
  app.use(
    "/api/v1/fahrschule/training-details",
    customLimiter,
    trainingDetailRoutes
  );
  app.use(
    "/api/v1/fahrschule/featured-images",
    customLimiter,
    featuredImageRouter
  );
  app.use(
    "/api/v1/fahrschule/credit-transactions",
    customLimiter,
    creditTransactionRoutes
  );

  app.get("/", protect, (_, res) => {
    res.status(200).json({ message: "BA Business Manger API" });
  });

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
