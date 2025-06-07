// src/utils/createTestServer.ts
import express from "express";
import { protect } from "../../src/middleware/authMiddleware.js";
import uploadRoutes from "../../src/routes/fahrschule/UploadRoutes.js";
export function createTestServer() {
    const app = express();
    app.use("/api/v1/fahrschule/upload/", protect, uploadRoutes);
    return app;
}
//# sourceMappingURL=createTestServer.js.map