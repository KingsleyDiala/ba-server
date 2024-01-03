// import module
import express from 'express';
import * as dotenv from 'dotenv';
import userRoutes from './routes/userRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
import ticketRoutes from './routes/ticketRoutes.js';
import authRoutes from './routes/authRoutes.js';
import appThemeRoutes from './routes/appTheme.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';
import cookieParser from 'cookie-parser';
import { protect } from './middleware/authMiddleware.js';
// import helmet from 'helmet';
import cors from 'cors';
// Initialize module
dotenv.config();
const app = express();
const corsOptions = {
    origin: ["192.168.0.79:3000", "http://localhost:3000"],
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
    credentials: true,
    optionSuccessStatus: 200,
};
app.use(cors(corsOptions));
// Middleware
// app.use(helmet());
// app.use(helmet.referrerPolicy({ policy: "strict-origin-when-cross-origin" }));
// app.use(
//   helmet.hsts({
//     maxAge: 31536000, // one year in seconds
//     includeSubDomains: true,
//     preload: true,
//   })
// );
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
const port = process.env.PORT || 8000;
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/fahrschule/tickets', ticketRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/fahrschule/students', studentRoutes);
app.use('/api/v1/app-theme', appThemeRoutes);
app.get('/', protect, (req, res) => {
    res.status(200).json({ message: 'BA Bildungsakademie API Server' });
});
app.use(notFound);
app.use(errorHandler);
app.listen(port, () => console.log(`Server running and listening on port ${port}!`));
// Routes ** USERS **
// ** GET /api/users/profile ** - Get user profile
// ** POST /api/users ** - Register a user
// ** POST /api/users/auth ** - Authenticate a user and get token
// ** POST /api/users/logout ** - Log user out and clear cookie
// ** PUT /api/users/profile ** - Update user profile
// ** DELETE /api/users/profile ** - Delete User
// ROUTES ** TICKETS **
// ** GET /api/tickets ** - Get tickets
// ** GET /api/tickets/ticket ** - Get ticket details
// ** POST /api/tickets ** - Create new ticket
// ** PUT /api/tickets/ticket ** - Update ticket
// ** DELETE /api/tickets/ticket ** - Delete ticket
// ROUTES ** STUDENT **
// ** GET /api/students ** - Get students
// ** GET /api/students/student ** - Get student details
// ** POST /api/students ** - Create new student
// ** PUT /api/students/student ** - Update student
// ** DELETE /api/tickets/ticket ** - Delete student
//# sourceMappingURL=server.js.map