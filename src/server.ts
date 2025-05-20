// import module
import express from "express";
import * as dotenv from "dotenv";
import userRoutes from "./routes/userRoutes.js";
import studentRoutes from "./routes/fahrschule/studentRoutes.js";
import ticketRoutes from "./routes/fahrschule/ticketRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import instructorRoutes from "./routes/fahrschule/instructorRoutes.js";
import classRoutes from "./routes/fahrschule/classRoutes.js";
import branchRoutes from "./routes/fahrschule/branchRoutes.js";
import courseRoutes from "./routes/fahrschule/courseRoutes.js";
import studentPaymentMethodRoutes from "./routes/fahrschule/paymentMethodRoutes.js";
import benefactorRoutes from "./routes/fahrschule/benefactorRoutes.js";
import vehicleRoutes from "./routes/fahrschule/vehicleRoutes.js";
import tuvRoutes from "./routes/fahrschule/tuvRoutes.js";
import appThemeRoutes from "./routes/appTheme.js";
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";
import cookieParser from "cookie-parser";
import { protect } from "./middleware/authMiddleware.js";
import helmet from "helmet";
import cors from "cors";
import "./services/updateCourseStatus.js";
import testPlannerRoutes, {
  availableTestPlansRoutes,
} from "./routes/fahrschule/testPlannerRoutes.js";
import trainingAppointmentsRoutes from "./routes/fahrschule/trainingAppointmentsRoutes.js";
import priceListRoutes, {
  priceListItemsRoutes,
} from "./routes/fahrschule/priceListRoutes.js";
import taxRateRoutes from "./routes/fahrschule/static-data/taxRateRoutes.js";
import priceListEntryTypeRoutes from "./routes/fahrschule/static-data/priceListEntryTypesRoutes.js";
import uploadRoutes from "./routes/fahrschule/UploadRoutes.js";
import countriesRoute from "./routes/countries.js";
import trainingDetailRoutes from "./routes/fahrschule/trainingDetailsRoutes.js";
import creditTransactionRoutes from "./routes/fahrschule/creditTransactionRoutes.js";
import lessonRoutes from "./routes/fahrschule/lessonRoutes.js";
import {
  globalLimiter,
  authLimiter,
  customLimiter,
} from "./middleware/rateLimiterMiddlware.js";

// Initialize module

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

const port = process.env.PORT || 8000;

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
app.use("/api/v1/fahrschule/tuvs", customLimiter, tuvRoutes);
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
app.use("/api/v1/fahrschule/upload/", customLimiter, uploadRoutes);
app.use(
  "/api/v1/fahrschule/training-details",
  customLimiter,
  trainingDetailRoutes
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

app.listen(port, () =>
  console.log(`Server running and listening on port ${port}!`)
);
