import { Prisma, } from "@prisma/client";
import { messages } from "../../../config/messages.js";
import { getVehicle } from "./vehicles.js";
import { getStudentService } from "./students.js";
import { checkClassExist, getClass } from "./classes.js";
import { ExamStatus, TrainingTestType, } from "../../Types/index.js";
import { cleanObject } from "../../../utils/cleanObjects.js";
import { BadRequestError, ConflictError, NotFoundError, } from "../../../middleware/appError.js";
import { addMinutes, areIntervalsOverlapping, differenceInMinutes, format, isFuture, parseISO, } from "date-fns";
import { de } from "date-fns/locale";
import prisma from "../../../prismaClient.js";
import { getInstructor } from "./instructors.js";
import { checkPaymentMethodExist } from "./paymentMethods.js";
import { priceListEntryTypeService } from "./priceLists.js";
// Return all training appointments
async function getAllTrainingAppointments() {
    const record = await prisma.trainingAppointment.findMany({
        where: { deleted_at: null },
        include: {
            test_info: true,
            payments: true,
            instructor: true,
            student: true,
            product: true,
            vehicle: true,
        },
    });
    return record;
}
// Return single training appointment
async function getTrainingAppointment(id) {
    validateTrainingAppointmentExist(id);
    const record = await prisma.trainingAppointment.findUnique({
        where: { id: id, deleted_at: null },
        include: {
            test_info: true,
            payments: true,
            instructor: true,
            product: true,
            student: true,
            vehicle: true,
        },
    });
    return record;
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
                product: true,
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
                classes: { where: { deleted_at: null }, orderBy: { name: "asc" } },
            },
        });
        const instructor = payload.instructor &&
            (await prisma.drivingInstructor.findUnique({
                where: { id: payload.instructor },
            }));
        const student = await prisma.student.findUnique({
            where: { id: payload.student },
            select: { tests: true },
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
        // Validate class if exist
        if (payload.class)
            await checkClassExist(payload.class);
        // Check that there's no unconcluded tests
        student.tests.forEach((test) => {
            if (test.type === payload.type) {
                if ((isFuture(test.date) && test.status === ExamStatus.SCHEDULED) ||
                    (isFuture(test.date) && test.status === ExamStatus.POSTPONED)) {
                    throw new ConflictError(`Ein neuer Termin kann erst gebucht werden, wenn der anstehende Termin geklärt ist. (${test.type}prüfung am ${format(test.date, "d. MMMM yyyy 'um' HH:mm 'Uhr'", {
                        locale: de,
                    })}).`, { upcomingAppointment: test });
                }
            }
        });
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
        const endTime = addMinutes(new Date(payload.start), 45).toISOString();
        payload = {
            ...payload,
            end: endTime,
        };
        // Prepare create data object
        const crateData = {
            start: payload.start,
            end: payload.end,
            type: payload.type,
            class_id: payload.class, // Assign the first class ID
            test_info_id: payload.test_info,
            instructor_id: payload.instructor,
            notes: payload.notes,
            student_id: payload.student,
        };
        if (payload.vehicle) {
            crateData.vehicle_id = payload.vehicle;
        }
        // Create plan with data
        const appointment = await prisma.trainingAppointment.create({
            data: crateData,
            include: {
                student: true,
                payments: true,
                product: true,
                test_info: true,
                instructor: true,
            },
        });
        // Update test plan with latest changes
        await prisma.testPlanner.update({
            where: { id: payload.test_info },
            data: {
                students: { connect: { id: appointment.student_id } },
                seats_booked: { increment: 1 },
            },
        });
        return appointment;
    });
    return result;
}
// Delete training appointment
async function deleteTrainingAppointments(ids) {
    validateTrainingAppointmentExist(ids);
    await prisma.trainingAppointment.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date().toISOString() },
    });
    return true;
}
// Check training appointment exist
async function checkTrainingAppointmentExist(id) {
    const record = await prisma.trainingAppointment.findMany({
        where: {
            OR: [{ id: id }],
        },
    });
    return record.length > 0 ? true : false;
}
// Validate Appointments
async function validateTrainingAppointmentExist(ids) {
    if (!ids)
        throw new BadRequestError("Provide an appointment id.");
    if (Array.isArray(ids)) {
        const records = await prisma.trainingAppointment.findMany({
            where: {
                id: { in: ids },
                deleted_at: null,
            },
            select: { id: true },
        });
        // Check that all ids are valid
        if (records.length < ids.length) {
            // Extract missing ids
            const appointments = records.map((x) => x.id);
            const invalidIds = ids.filter((id) => !appointments.includes(id));
            if (invalidIds.length > 0) {
                throw new NotFoundError(`Invalid appointment ids: ${invalidIds.join(", ")}`);
            }
        }
    }
    else {
        const record = await prisma.trainingAppointment.findUnique({
            where: { id: ids },
        });
        if (!record)
            throw new NotFoundError(`Invalid appointment id: ${record}`);
    }
}
async function createDriveAppointment(payload) {
    return await prisma.$transaction(async (tx) => {
        const instructor = await tx.drivingInstructor.findUnique({
            where: { id: payload.instructor, deleted_at: null },
            select: {
                training_appointments: {
                    where: { deleted_at: null },
                },
                lessons: { where: { deleted_at: null } },
                availability: true,
                first_name: true,
                last_name: true,
            },
        });
        const vehicle = await getVehicle({ id: payload.vehicle });
        const student = await getStudentService({ id: payload.student });
        const classData = await getClass(payload.class);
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
        // Validate product id
        if (!(await priceListEntryTypeService.exists(payload.type))) {
            throw new NotFoundError(messages.notFound("Price list product/appointment type"));
        }
        const product = await priceListEntryTypeService.getById(payload.type);
        // Payment booking
        // Get price list item by class and type/product id
        const priceListItem = await tx.priceListItem.findFirst({
            where: {
                class_id: payload.class,
                entry_type_id: payload.type,
            },
        });
        // Return 400 if no price list item has been set for the class of the type
        if (!priceListItem) {
            throw new BadRequestError(`Für die Ausbildungsklasse ${classData.name} wurde noch kein Preislisteneintrag 
        für den Produkttyp "${product.name}" (ID: ${payload.type}) erstellt. 
        Bitte lege zuerst einen Preislisteneintrag für diese Klasse und diesen Produkttyp an.`);
        }
        // Validate training hours is configured
        const trainingHour = await tx.trainingHours.findFirst({
            where: {
                class_id: payload.class,
                product_id: payload.type,
            },
        });
        if (!trainingHour) {
            throw new BadRequestError(`Für die Ausbildungsklasse ${classData.name} und den Produkttyp "${product.name}" (ID: ${payload.type}) wurden keine 
        Ausbildungsstunden angelegt. Bitte lege zuerst die Ausbildungsstunden für diese Klasse und diesen Produkttyp an.`);
        }
        // Ensure time interval is divisible by mins per hour without remainder
        const start = parseISO(payload.start);
        const end = parseISO(payload.end);
        const diffMin = differenceInMinutes(end, start);
        if (diffMin % trainingHour.mins_per_hour !== 0) {
            throw new BadRequestError(`Die gewählte Zeitspanne (${diffMin} Minuten) ist nicht durch die für diese Klasse und diesen 
        Produkttyp festgelegte Ausbildungsstundenlänge (${trainingHour.mins_per_hour} Minuten) teilbar.`);
        }
        // Check that the date doesn't fall on day of week where is_available is false
        const slotDay = format(parseISO(payload.start), "EEEE", {
            locale: de,
        });
        const isDayUnavailable = instructor.availability.some((e) => {
            return e.day === slotDay && e.is_available === false;
        });
        if (isDayUnavailable) {
            throw new ConflictError(`${instructor.first_name} ${instructor.last_name} ist am ${slotDay} nicht verfügbar`);
        }
        // Check that time slot is available to be booked
        // If unavailable return the overlapping appointment
        const overlappingAppointment = instructor.training_appointments.find((appointment) => {
            const appointmentStart = parseISO(appointment.start.toISOString());
            const appointmentEnd = parseISO(appointment.end.toISOString());
            const payloadStart = parseISO(payload.start);
            const payloadEnd = parseISO(payload.end);
            // Check for overlap
            return areIntervalsOverlapping({ start: payloadStart, end: payloadEnd }, { start: appointmentStart, end: appointmentEnd }, { inclusive: false });
        });
        // If unavailable return the overlapping lesson appointment
        const overlappingLessonAppointments = instructor.lessons.find((appointment) => {
            const appointmentStart = parseISO(appointment.start.toISOString());
            const appointmentEnd = parseISO(appointment.end.toISOString());
            const payloadStart = parseISO(payload.start);
            const payloadEnd = parseISO(payload.end);
            // Check for overlap
            return areIntervalsOverlapping({ start: payloadStart, end: payloadEnd }, { start: appointmentStart, end: appointmentEnd }, { inclusive: false });
        });
        // If there's an overlap, return the conflicting appointment; otherwise, return null
        const isAvailable = !overlappingAppointment && !overlappingLessonAppointments
            ? true
            : overlappingAppointment || overlappingLessonAppointments;
        if (isAvailable === true) {
            // Create plan with data
            const updatedStudent = await tx.student.update({
                where: { id: payload.student },
                data: {
                    appointments: {
                        create: {
                            product_id: payload.type,
                            type: product.name,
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
                select: {
                    appointments: {
                        where: {
                            start: payload.start,
                            end: payload.end,
                        },
                        take: 1,
                        include: {
                            test_info: true,
                            payments: true,
                            product: true,
                            instructor: true,
                            student: true,
                            vehicle: true,
                        },
                    },
                },
            });
            // Book the sum accordingly
            // Calculate how much to pay if balance is less than 0
            const studentRecord = await tx.student.findUnique({
                where: { id: payload.student },
                select: { balance: true },
            });
            const price = priceListItem.main_class_price;
            let toPayIncrement = new Prisma.Decimal(0.0);
            // Calculate the number of hours based on the time interval and mins_per_hour
            const hours = diffMin / trainingHour.mins_per_hour;
            if (!student.benefactors.length) {
                // Ensure accurate decimal calculations using Prisma.Decimal
                const balance = new Prisma.Decimal(studentRecord.balance);
                const priceValue = new Prisma.Decimal(price).mul(hours);
                const newBalance = balance.minus(priceValue);
                toPayIncrement = newBalance.isNegative()
                    ? newBalance.abs()
                    : new Prisma.Decimal(0.0);
                // Update student
                await tx.student.update({
                    where: { id: payload.student },
                    data: {
                        balance: {
                            decrement: priceValue,
                        },
                        to_pay: {
                            increment: toPayIncrement,
                        },
                    },
                });
            }
            else {
                const benefactor = student.benefactors[0];
                // Ensure accurate decimal calculations using Prisma.Decimal
                const balance = new Prisma.Decimal(benefactor.balance);
                const priceValue = new Prisma.Decimal(price).mul(hours);
                const newBalance = balance.minus(priceValue);
                toPayIncrement = newBalance.isNegative()
                    ? newBalance.abs()
                    : new Prisma.Decimal(0.0);
                // Update benefactor
                await tx.benefactor.update({
                    where: { id: benefactor.id },
                    data: {
                        balance: {
                            decrement: priceValue,
                        },
                        to_pay: {
                            increment: toPayIncrement,
                        },
                    },
                });
            }
            return { data: updatedStudent.appointments[0], isOverlapping: false };
        }
        else {
            // Return overlapping appointment
            return { data: overlappingAppointment, isOverlapping: true };
        }
    });
}
async function updateDriveAppointment(id, payload) {
    // Throw error if a either dependency records doesn't exist
    if (!payload.instructor) {
        throw new BadRequestError("Instructor ID is mandatory");
    }
    if (payload.vehicle) {
        await getVehicle({ id: payload.vehicle });
    }
    if (payload.student) {
        await getStudentService({ id: payload.student });
    }
    if (payload.class) {
        await getClass(payload.class);
    }
    if (payload.payments) {
        await checkPaymentMethodExist(payload.payments);
    }
    const instructor = await getInstructor({ id: payload.instructor });
    if (payload.start || payload.end) {
        if (!payload.start || !payload.end)
            throw new BadRequestError("Both start and end dates are synonyms! One cannot exist without the other.");
        // Check that the date doesn't fall on day of week where is_available is false
        const slotDay = format(parseISO(payload.start), "EEEE", {
            locale: de,
        });
        const isDayUnavailable = instructor.availability.some((e) => {
            return e.day === slotDay && e.is_available === false;
        });
        if (isDayUnavailable) {
            throw new ConflictError(`${instructor.first_name} ${instructor.last_name} ist am ${slotDay} nicht verfügbar`);
        }
        // Check that time slot is available to be booked
        // If unavailable return the overlapping appointment
        const overlappingAppointment = instructor.training_appointments.find((appointment) => {
            const appointmentStart = parseISO(appointment.start.toISOString());
            const appointmentEnd = parseISO(appointment.end.toISOString());
            const payloadStart = parseISO(payload.start);
            const payloadEnd = parseISO(payload.end);
            // Check for overlap
            return appointment.id === id
                ? false
                : areIntervalsOverlapping({ start: payloadStart, end: payloadEnd }, { start: appointmentStart, end: appointmentEnd }, { inclusive: false } // Ensures that touching intervals are not considered overlapping
                );
        });
        // If there's an overlap, return the conflicting appointment; otherwise, return null
        const isAvailable = !overlappingAppointment ? true : false;
        if (!isAvailable) {
            // Return overlapping appointment
            return { data: overlappingAppointment, isOverlapping: true };
        }
    }
    const updatedAppointment = await prisma.trainingAppointment.update({
        where: { id: id },
        data: {
            ...payload,
            ...(payload.instructor && {
                instructor: { connect: { id: payload.instructor } },
            }),
            ...(payload.class && { class: { connect: { id: payload.class } } }),
            ...(payload.student && { student: { connect: { id: payload.student } } }),
            ...(payload.vehicle && { vehicle: { connect: { id: payload.vehicle } } }),
            payments: { connect: payload.payments?.map((id) => ({ id: id })) },
        },
        include: {
            test_info: true,
            payments: true,
            product: true,
            instructor: true,
            student: true,
            vehicle: true,
        },
    });
    return { data: updatedAppointment, isOverlapping: false };
}
export { getAllTrainingAppointments, createDriveAppointment, getTrainingAppointment, createTestAppointment, updateDriveAppointment, updateTestAppointment, deleteTrainingAppointments, checkTrainingAppointmentExist, validateTrainingAppointmentExist, };
//# sourceMappingURL=trainingAppointment.js.map