import { PrismaClient, } from "@prisma/client";
import { messages } from "../../../config/messages.js";
import addMinutesToTime from "../../../utils/addMinutesToTime.js";
import { getVehicle } from "./vehicles.js";
import { getStudent } from "./students.js";
import { getClass } from "./classes.js";
import { TrainingTestType } from "../../Types/index.js";
import { cleanObject } from "../../../utils/cleanObjects.js";
import { ConflictError, NotFoundError } from "../../../middleware/appError.js";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import toISODateFormat from "../../../utils/toIsoDateFormat.js";
const prisma = new PrismaClient();
// Return all training appointments
async function getAllTrainingAppointments() {
    try {
        const record = await prisma.trainingAppointment.findMany({
            where: { deleted_at: null },
            include: {
                test_info: true,
                payments: true,
                instructor: true,
                student: true,
                vehicle: true,
            },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting records from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Return single training appointment
async function getTrainingAppointment(id) {
    try {
        const record = await prisma.trainingAppointment.findMany({
            where: { OR: [{ id: id }], deleted_at: null },
            include: {
                test_info: true,
                payments: true,
                instructor: true,
                student: true,
                vehicle: true,
            },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting record from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Update training appointment
async function updateTestAppointment(id, payload) {
    const result = await prisma.$transaction(async (prisma) => {
        // Check if the test plan exists
        const appointment = await prisma.trainingAppointment.findUnique({
            where: { id: id },
        });
        if (!appointment) {
            throw new NotFoundError(messages.notFound("id"));
        }
        const data = {
            start: payload.start,
            end: payload.end,
            class_id: payload.class,
            instructor_id: payload.instructor,
            vehicle_id: payload.vehicle,
            status: payload.status,
            type: payload.type,
            test_info_id: payload.test_info,
        };
        // Update appointment
        const updatedAppointment = await prisma.trainingAppointment.update({
            where: { id: id },
            data: cleanObject(data),
            include: {
                student: true,
                payments: true,
                instructor: true,
                test_info: true,
            },
        });
        return updatedAppointment;
    });
    return result;
}
// Create new training appointment
async function createTestAppointment(payload) {
    const result = await prisma.$transaction(async (prisma) => {
        const test = await prisma.testPlanner.findUnique({
            where: { id: payload.test_info },
            select: {
                students: true,
                seats_available: true,
                seats_booked: true,
                class_id: true,
            },
        });
        const instructor = payload.instructor &&
            (await prisma.drivingInstructor.findUnique({
                where: { id: payload.instructor },
            }));
        const student = await prisma.student.findUnique({
            where: { id: payload.student },
        });
        // Check if test plan has valid id
        if (!test) {
            throw new NotFoundError(messages.notFound("Prüfung"));
        }
        // validate instructor
        if (payload.instructor && !instructor) {
            throw new NotFoundError(messages.notFound("Fahrlehrer"));
        }
        // Validate student
        if (!student) {
            throw new NotFoundError(messages.notFound("Schüler"));
        }
        // Check that appointment has not been booked and that there is open seat.
        if (payload.type.toLocaleLowerCase() ===
            TrainingTestType.Practical.toLocaleLowerCase() ||
            payload.type.toLocaleLowerCase() ===
                TrainingTestType.Theory.toLocaleLowerCase()) {
            // Check for open seat
            if (test.seats_booked >= test.seats_available ||
                test.students.length >= test.seats_available) {
                throw new ConflictError(messages.fullyBooked);
            }
            const studentExists = test.students.some((s) => s.id === payload.student);
            if (studentExists) {
                throw new ConflictError(messages.alreadyBooked);
            }
        }
        // Set default end time.
        const endTime = addMinutesToTime(new Date(payload.start), 45).date;
        payload = { ...payload, end: endTime, class: test.class_id };
        // Create plan with data
        const appointment = await prisma.trainingAppointment.create({
            data: {
                start: payload.start,
                end: payload.end,
                type: payload.type,
                class_id: payload.class,
                test_info_id: payload.test_info,
                instructor_id: payload.instructor,
                notes: payload.notes,
                student_id: payload.student,
            },
            include: {
                student: true,
                payments: true,
                test_info: true,
                instructor: true,
            },
        });
        // Update test plan with latest changes
        await prisma.testPlanner.update({
            where: { id: payload.test_info },
            data: {
                seats_booked: { increment: 1 },
            },
        });
        return appointment;
    });
    return result;
}
// Delete training appointment
async function deleteTrainingAppointments(ids) {
    try {
        await prisma.trainingAppointment.deleteMany({
            where: { id: { in: ids } },
        });
        return true;
    }
    catch (error) {
        throw new Error(error.message || "Prisma encountered a problem deleting record!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Check training appointment exist
async function checkTrainingAppointmentExist(id) {
    try {
        const record = await prisma.trainingAppointment.findMany({
            where: {
                OR: [{ id: id }],
            },
        });
        return record.length > 0 ? true : false;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem checking if user exists!");
    }
    finally {
        await prisma.$disconnect();
    }
}
async function createDriveAppointment(payload) {
    const instructor = await prisma.drivingInstructor.findUnique({
        where: { id: payload.instructor },
        select: {
            training_appointments: true,
            availability: true,
            first_name: true,
            last_name: true,
        },
    });
    const vehicle = await getVehicle({ id: payload.vehicle });
    const student = await getStudent({ id: payload.student });
    const classData = await getClass({ id: payload.class });
    // Throw error if a either dependency records doesn't exist
    if (!instructor) {
        throw new NotFoundError(messages.notFound("Fahrlehrer"));
    }
    if (!vehicle) {
        throw new NotFoundError(messages.notFound("Fahrzeug"));
    }
    if (!student) {
        throw new NotFoundError(messages.notFound("Schüler"));
    }
    if (!classData) {
        throw new NotFoundError(messages.notFound("Klasse"));
    }
    // Append end_time to payload
    const endTime = addMinutesToTime(new Date(payload.start), payload.units * 45).date;
    payload = { ...payload, end: toISODateFormat(endTime) };
    // Check that the date doesn't fall on day of week where is_available is false
    const slotDay = format(parseISO(payload.start), "EEEE", {
        locale: de,
    });
    const isDayUnavailable = instructor.availability.some((e) => {
        return e.day === slotDay && e.is_available === false;
    });
    if (isDayUnavailable) {
        throw new ConflictError(`${instructor.first_name} ${instructor.last_name} ist nicht verfügbar`);
    }
    // Check that time slot is available to be booked
    const isAvailable = instructor.training_appointments.every((appointment) => {
        const appointmentDate = toISODateFormat(appointment.start).split("T")[0];
        const payloadDate = toISODateFormat(payload.start).split("T")[0];
        if (appointmentDate !== payloadDate) {
            return true;
        }
        const appointmentStartTime = new Date(`${appointment.start}`).getTime();
        const appointmentEndTime = new Date(`${appointment.end}`).getTime();
        const payloadStartTime = new Date(`${payload.start}`).getTime();
        const payloadEndTime = new Date(`${payload.end}`).getTime();
        return (payloadEndTime <= appointmentStartTime ||
            payloadStartTime >= appointmentEndTime);
    });
    if (!isAvailable)
        throw new ConflictError(messages.timeBooked);
    // Create plan with data
    const updatedStudent = await prisma.student.update({
        where: { id: payload.student },
        data: {
            appointments: {
                create: {
                    type: payload.type,
                    end: payload.end,
                    start: payload.start,
                    class_id: payload.class,
                    instructor_id: payload.instructor,
                    units: payload.units,
                    vehicle_id: payload.vehicle,
                    notes: payload.notes,
                },
            },
        },
        include: {
            tuvs: true,
            payment_methods: true,
            benefactors: true,
            driving_instructors: true,
            classes: true,
            courses: true,
            tickets: true,
            orders: true,
            invoices: true,
            trainings: true,
            appointments: true,
            payments: true,
            branch: true,
            image: true,
        },
    });
    return updatedStudent;
}
export { getAllTrainingAppointments, createDriveAppointment, getTrainingAppointment, createTestAppointment, updateTestAppointment, deleteTrainingAppointments, checkTrainingAppointmentExist, };
//# sourceMappingURL=trainingAppointment.js.map