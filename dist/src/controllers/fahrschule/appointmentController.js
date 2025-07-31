import asyncHandler from "express-async-handler";
import { getAllTrainingAppointments, getTrainingAppointment, createTestAppointment, deleteTrainingAppointments, createDriveAppointment, updateTestAppointment, updateDriveAppointment, } from "../../services/db/fahrschule/trainingAppointment.js";
import { messages } from "../../config/messages.js";
import { uploadWithCleanup } from "../../services/files/robustFileOps.js";
// @desc        Get appointments
// route        GET api/v1/test_plans
// @access      Private
const getAppointments = asyncHandler(async (_, res, next) => {
    try {
        const record = await getAllTrainingAppointments();
        res.status(200).json(record);
    }
    catch (error) {
        next(error);
    }
});
// @desc        Get appointment
// route        GET api/v1/test_plans/test_plan/id
// @access      Private
const getAppointment = asyncHandler(async (req, res, next) => {
    try {
        const { id } = req.params;
        const appointmentId = id;
        const record = await getTrainingAppointment(appointmentId);
        res.status(200).json(record);
    }
    catch (error) {
        next(error);
    }
});
const createTestAppointmentController = asyncHandler(async (req, res, next) => {
    try {
        const payload = req.body;
        const result = await createTestAppointment(payload);
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
});
const createDriveAppointmentController = asyncHandler(async (req, res, next) => {
    try {
        const payload = req.body;
        // Create appointment
        const appointment = await createDriveAppointment(payload);
        if (appointment.isOverlapping) {
            res.status(409).json(appointment.data);
        }
        else {
            res.status(201).json(appointment.data);
        }
    }
    catch (error) {
        next(error);
    }
});
// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
const updateTestAppointmentController = asyncHandler(async (req, res, next) => {
    try {
        const payload = req.body;
        const id = req.params.id;
        const updatedAppointment = await updateTestAppointment(id, payload);
        // Send a success response with the transaction result
        res.status(200).json(updatedAppointment);
    }
    catch (error) {
        // Send the error message in the response
        next(error);
    }
});
// @desc        Delete plan/s. Ids must be sent in array
// route        DELETE api/test_plans
// @access      Public
const deleteAppointmentController = asyncHandler(async (req, res, next) => {
    try {
        const idsArray = req.body.ids;
        // Delete Record
        await deleteTrainingAppointments(idsArray);
        res.status(200).json({
            deleted: idsArray,
            message: idsArray.length > 1
                ? messages.deleted({ isMultiple: true })
                : messages.deleted(),
        });
    }
    catch (error) {
        next(error);
    }
});
// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
const updateDriveAppointmentController = asyncHandler(async (req, res, next) => {
    const id = req.params.id;
    let signature;
    if (req.files && req.files.signature) {
        signature = Array.isArray(req.files.signature)
            ? req.files.signature[0]
            : req.files.signature;
    }
    try {
        let signatureId;
        let payload = { ...req.body };
        if (signature) {
            // Use modular uploadWithCleanup for robust file upload and cleanup
            await uploadWithCleanup(signature, async (fileId) => {
                signatureId = fileId;
                payload = { ...payload, signatureId };
                // Call the DB update with the fileId
                const updatedAppointment = await updateDriveAppointment(id, payload);
                if (updatedAppointment.isOverlapping) {
                    res.status(409).json(updatedAppointment.data);
                }
                else {
                    res.status(200).json(updatedAppointment.data);
                }
                return updatedAppointment;
            });
        }
        else {
            // No signature, just update
            const updatedAppointment = await updateDriveAppointment(id, payload);
            if (updatedAppointment.isOverlapping) {
                res.status(409).json(updatedAppointment.data);
            }
            else {
                res.status(200).json(updatedAppointment.data);
            }
        }
    }
    catch (error) {
        next(error);
    }
});
export { createTestAppointmentController, updateTestAppointmentController, deleteAppointmentController, getAppointments, createDriveAppointmentController, getAppointment, updateDriveAppointmentController, };
//# sourceMappingURL=appointmentController.js.map