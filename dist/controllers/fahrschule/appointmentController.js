import asyncHandler from "express-async-handler";
import { getAllTrainingAppointments, getTrainingAppointment, createTrainingAppointment, updateTrainingAppointment, checkTrainingAppointmentExist, deleteTrainingAppointments, } from "../../services/db/fahrschule/trainingAppointment.js";
import { generateUniqueNumericalID } from "../../services/db/auxFunctions.js";
import { PrismaClient } from "@prisma/client";
import { DrivingAppointmentTypes, DrivingTestPlanStatus, TrainingTestAppointmentStatus, } from "../../services/Types/index.js";
import { checkTestPlanExist } from "../../services/db/fahrschule/testPlanner.js";
import { checkInstructorExist } from "../../services/db/fahrschule/instructors.js";
import { checkVehicleExist } from "../../services/db/fahrschule/vehicles.js";
import { checkStudentExist } from "../../services/db/fahrschule/students.js";
const prisma = new PrismaClient();
// @desc        Get appointments
// route        GET api/v1/test_plans
// @access      Private
const getAppointments = asyncHandler(async (_, res) => {
    const record = await getAllTrainingAppointments();
    res.status(200).json(record);
});
// @desc        Get appointment
// route        GET api/v1/test_plans/test_plan/id
// @access      Private
const getAppointment = asyncHandler(async (req, res) => {
    const { id } = req.query;
    const plan = await checkTrainingAppointmentExist(id);
    if (plan) {
        const record = await getTrainingAppointment(id);
        res.status(200).json(record[0]);
    }
    else {
        res.status(404).json({ message: "Record not found!" });
    }
});
const registerAppointment = asyncHandler(async (req, res) => {
    const result = prisma.$transaction(async (prisma) => {
        const payload = req.body;
        // Check if test plan has valid id
        if (payload.test_info && !checkTestPlanExist(payload.test_info)) {
            throw new Error("Invalid test ID! No test with that ID exists.");
        }
        // validate instructor
        if (payload.instructor &&
            !checkInstructorExist({ id: payload.instructor })) {
            throw new Error("Invalid instructor ID! No instructor with that ID exists.");
        }
        // Validate vehicle
        if (payload.vehicle && !checkVehicleExist({ id: payload.vehicle })) {
            throw new Error("Invalid vehicle ID! No vehicle with that ID exists.");
        }
        // Validate student
        if (!checkStudentExist({ id: payload.student })) {
            throw new Error("Invalid instructor ID! No instructor with that ID exists.");
        }
        // Check that appointment has not been booked and that there is open seat.
        if (payload.type === DrivingAppointmentTypes.exam) {
            const testPlan = await prisma.testPlanner.findUnique({
                where: { id: payload.test_info },
                include: { students: true },
            });
            // Check for open seat
            if (testPlan.seats_booked >= testPlan.seats_available ||
                testPlan.students.length >= testPlan.seats_available) {
                throw new Error("Test has been booked out.");
            }
            const studentExists = await prisma.testPlanner.findUnique({
                where: { id: payload.student },
            });
            if (studentExists)
                throw new Error("Student was booked already.");
        }
        // generate new id
        let planId;
        let planExists = true;
        // Generate new id.
        while (planExists) {
            planId = generateUniqueNumericalID(15);
            planExists = await checkTrainingAppointmentExist(planId);
        }
        const data = {
            ...payload,
            id: planId,
            status: payload.status ?? TrainingTestAppointmentStatus.Pending,
        };
        // Create plan with data
        const appointment = await createTrainingAppointment(data);
        // Update test plan with latest changes
        await prisma.testPlanner.update({
            where: { id: payload.test_info },
            data: {
                students: { connect: { id: appointment.student.id } },
                seats_booked: { increment: 1 },
            },
            select: { _count: true },
        });
        return appointment;
    });
    res.status(201).json(result);
});
// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
const updateAppointment = asyncHandler(async (req, res) => {
    try {
        const result = await prisma.$transaction(async (prisma) => {
            const payload = req.body;
            // Check if the test plan exists
            const recordExist = await checkTrainingAppointmentExist(payload.id);
            if (!recordExist) {
                throw new Error(`Record not found! Cannot update record with id ${payload.id}.`);
            }
            const appointment = await prisma.trainingAppointment.findUnique({
                where: { id: payload.id },
            });
            // Update the plan
            if (!payload.test_info) {
                const cancelledAppointment = await prisma.trainingAppointment.update({
                    where: { id: payload.id },
                    data: {
                        test_info: { disconnect: true },
                        status: DrivingTestPlanStatus.Cancelled,
                    },
                });
                await prisma.testPlanner.update({
                    where: { id: cancelledAppointment.test_info_id },
                    data: { seats_booked: { decrement: 1 } }, // Decrease the seats booked
                });
            }
            else {
                await updateTrainingAppointment(payload);
            }
            // Return the appointment as the result of the transaction
            return appointment;
        });
        // Send a success response with the transaction result
        res.status(200).json(result);
    }
    catch (error) {
        // Send the error message in the response
        res.status(400).json({ message: error.message });
    }
});
// @desc        Delete plan/s. Ids must be sent in array
// route        DELETE api/test_plans
// @access      Public
const deleteAppointment = asyncHandler(async (req, res) => {
    const idsArray = JSON.parse(req.body.ids);
    // Check if 'ids' is provided and is an array
    if (!idsArray || !Array.isArray(idsArray) || idsArray.length === 0) {
        res.status(400);
        throw new Error("Invalid or missing IDs.");
    }
    for (const id of idsArray) {
        const recordExist = await checkTrainingAppointmentExist(id);
        // Return error if id doesn't exist
        if (!recordExist) {
            res.status(404);
            throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
        }
    }
    // Delete Record
    const deletedRecord = await deleteTrainingAppointments(idsArray);
    res.status(200).json({
        deleted: deletedRecord,
        message: idsArray.length > 1
            ? "Records deleted successfully!"
            : "Record deleted successfully!",
    });
});
export { registerAppointment, updateAppointment, deleteAppointment, getAppointments, getAppointment, };
//# sourceMappingURL=appointmentController.js.map