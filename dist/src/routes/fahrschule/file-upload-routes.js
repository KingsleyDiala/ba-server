import { Router } from "express";
import fileUpload from "express-fileupload";
import { uploadFileController, updateFileController, } from "../../controllers/fahrschule/file-upload-controller.js";
import { validateUpdateFile, validateUploadFile, } from "../../../src/middleware/validators/fahrschule/file-upload-validation-middleware.js";
import { protect } from "../../../src/middleware/authMiddleware.js";
const fileUploadRouter = Router();
// Enable file upload middleware
fileUploadRouter.use(fileUpload());
// POST /api/fahrschule/upload-file
fileUploadRouter.post("/", protect, validateUploadFile, uploadFileController);
// PUT /api/fahrschule/update-file/:id
fileUploadRouter.patch("/update-file/:id", protect, validateUpdateFile, updateFileController);
export default fileUploadRouter;
//# sourceMappingURL=file-upload-routes.js.map