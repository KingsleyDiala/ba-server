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
import testPlannerRoutes, { availableTestPlansRoutes, } from "./routes/fahrschule/testPlannerRoutes.js";
import trainingAppointmentsRoutes from "./routes/fahrschule/trainingAppointmentsRoutes.js";
import priceListRoutes, { priceListItemsRoutes, } from "./routes/fahrschule/priceListRoutes.js";
import taxRateRoutes from "./routes/fahrschule/static-data/taxRateRoutes.js";
import priceListEntryTypeRoutes from "./routes/fahrschule/static-data/priceListEntryTypesRoutes.js";
import uploadRoutes from "./routes/fahrschule/UploadRoutes.js";
import countriesRoute from "./routes/countries.js";
import trainingDetailRoutes from "./routes/fahrschule/trainingDetailsRoutes.js";
import creditTransactionRoutes from "./routes/fahrschule/creditTransactionRoutes.js";
import lessonRoutes from "./routes/fahrschule/lessonRoutes.js";
// Initialize module
dotenv.config();
const app = express();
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
app.use(helmet.hsts({
    maxAge: 31536000, // one year in seconds
    includeSubDomains: true,
    preload: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
const port = process.env.PORT || 8000;
// Authentication Routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/users", userRoutes);
// App Theme Routes
app.use("/api/v1/app-theme", appThemeRoutes);
// Fetch all countries
app.use("/api/v1/countries", countriesRoute);
// Fahrschule Routes
app.use("/api/v1/fahrschule/tickets", ticketRoutes);
app.use("/api/v1/fahrschule/students", studentRoutes);
app.use("/api/v1/fahrschule/instructors", instructorRoutes);
app.use("/api/v1/fahrschule/branches", branchRoutes);
app.use("/api/v1/fahrschule/classes", classRoutes);
app.use("/api/v1/fahrschule/payment-methods", studentPaymentMethodRoutes);
app.use("/api/v1/fahrschule/tuvs", tuvRoutes);
app.use("/api/v1/fahrschule/courses", courseRoutes);
app.use("/api/v1/fahrschule/lessons", lessonRoutes);
app.use("/api/v1/fahrschule/benefactors", benefactorRoutes);
app.use("/api/v1/fahrschule/vehicles", vehicleRoutes);
app.use("/api/v1/fahrschule/test-plans", testPlannerRoutes);
app.use("/api/v1/fahrschule/available-test-plans", availableTestPlansRoutes);
app.use("/api/v1/fahrschule/appointments", trainingAppointmentsRoutes);
app.use("/api/v1/fahrschule/price-lists", priceListRoutes);
app.use("/api/v1/fahrschule/price-list-items", priceListItemsRoutes);
app.use("/api/v1/fahrschule/tax-rates", taxRateRoutes);
app.use("/api/v1/fahrschule/price-list-entry-types", priceListEntryTypeRoutes);
app.use("/api/v1/fahrschule/upload/", uploadRoutes);
app.use("/api/v1/fahrschule/training-details", trainingDetailRoutes);
app.use("/api/v1/fahrschule/credit-transactions", creditTransactionRoutes);
app.get("/", protect, (_, res) => {
    res.status(200).json({ message: "BA Business Manger API" });
});
app.use(notFound);
app.use(errorHandler);
app.listen(port, () => console.log(`Server running and listening on port ${port}!`));
//# sourceMappingURL=server.js.map