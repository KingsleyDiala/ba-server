import { BadRequestError, ConflictError, NotFoundError, } from "../../../middleware/appError.js";
import { messages } from "../../../config/messages.js";
import { addMinutes, isAfter, isBefore, parseISO, format } from "date-fns";
import { de } from "date-fns/locale";
import { generateUniqueNumericalID, getFormattedDate, } from "../auxFunctions.js";
import prisma from "../../../prismaClient.js";
import { uploadFileService } from "./file-upload-service.js";
// Return all instructors
async function getAllInstructors() {
    const record = await prisma.drivingInstructor.findMany({
        where: { deleted_at: null },
        include: {
            classes: { where: { deleted_at: null } },
            vehicles: { where: { deleted_at: null } },
            image: true,
            availability: { where: { deleted_at: null }, orderBy: { day: "asc" } },
            students: { where: { deleted_at: null }, include: { image: true } },
            training_appointments: {
                where: { deleted_at: null },
                include: { class: true },
            },
        },
    });
    return record;
}
// Return single drivingInstructor
async function getInstructor(props, tx) {
    if (!props.id)
        throw new BadRequestError("Email or Id is required");
    const client = tx || prisma;
    const user = await checkInstructorExist({ email: props.id, id: props.id }, client);
    if (!user)
        throw new NotFoundError(messages.notFound(props.id));
    const record = await client.drivingInstructor.findFirst({
        where: { OR: [{ id: props.id }, { email: props.id }], deleted_at: null },
        include: {
            classes: { where: { deleted_at: null } },
            vehicles: { where: { deleted_at: null } },
            image: true,
            availability: { where: { deleted_at: null }, orderBy: { day: "asc" } },
            students: { where: { deleted_at: null }, include: { image: true } },
            training_appointments: {
                where: { deleted_at: null },
                include: { class: true },
            },
        },
    });
    return record;
}
// Update drivingInstructor
async function updateInstructorService(id, { new_image, ...payload }) {
    const recordExist = await checkInstructorExist({ id });
    // Trow error if instructor doesn't exist
    if (!recordExist) {
        throw new NotFoundError(messages.notFound(id));
    }
    // Check that classes exist
    const classes = payload.classes &&
        (await prisma.class.findMany({
            where: {
                id: { in: payload.classes },
                deleted_at: null,
            },
            select: { id: true, name: true },
        }));
    if (payload.classes && classes) {
        // Extract ids
        const classIds = classes.map((x) => x.id);
        // Identify missing ids
        const unavailableClasses = payload.classes.filter((x) => !classIds.includes(x));
        // Throw error if a class is found unavailable
        if (unavailableClasses.length) {
            throw new BadRequestError(`Bereitgestellte Klassen: ${unavailableClasses.join(", ")} sind ungültig oder gelöscht`);
        }
    }
    // Validate vehicles
    if (payload.vehicles && payload.vehicles.length > 0) {
        const vehicles = await prisma.vehicle.findMany({
            where: {
                id: { in: payload.vehicles },
                deleted_at: null,
            },
            select: { id: true },
        });
        // Extract vehicles
        const vehicleIds = vehicles.map((x) => x.id);
        // Identify false ids
        const unavailableVehicles = payload.vehicles.filter((x) => !vehicleIds.includes(x));
        // throw error if an id is false
        if (unavailableVehicles.length) {
            throw new BadRequestError(`Bereitgestellte Fahrzeuge: ${unavailableVehicles.join(", ")} sind ungültig oder gelöscht`);
        }
    }
    const data = {
        ...payload,
        ...(payload.salutation && {
            gender: payload.salutation === "Herr" || payload.salutation === "Mr."
                ? "Männlich"
                : "Weiblich",
        }),
        ...(payload.birthday && {
            birthday: getFormattedDate(payload.birthday),
        }),
    };
    // Handle new_image upload
    if (new_image) {
        const { fileRecord } = await uploadFileService({
            file: {
                name: new_image.name,
                data: new_image.data,
                mimetype: new_image.mimetype,
                size: new_image.size,
            },
        });
        data.image_id = fileRecord.id;
    }
    const record = await prisma.drivingInstructor.update({
        where: { id },
        data: {
            ...data,
            ...(data.classes && {
                classes: {
                    connect: data.classes.map((x) => ({ id: x })),
                },
            }),
            ...(data.classes && {
                training_classes: classes.map((x) => x.name),
            }),
            ...(data.vehicles && {
                vehicles: {
                    connect: data.vehicles.map((x) => ({ id: x })),
                },
            }),
            ...(data.availability && {
                availability: {
                    updateMany: data.availability.map((availabilityUpdate) => ({
                        where: { id: availabilityUpdate.id },
                        data: {
                            is_available: availabilityUpdate.is_available,
                            from_time: availabilityUpdate.from_time,
                            till_time: availabilityUpdate.till_time,
                        },
                    })),
                },
            }),
        },
        include: {
            classes: { where: { deleted_at: null } },
            vehicles: { where: { deleted_at: null } },
            image: true,
            availability: { where: { deleted_at: null }, orderBy: { day: "asc" } },
            students: { where: { deleted_at: null }, include: { image: true } },
            training_appointments: {
                where: { deleted_at: null },
                include: { class: true },
            },
        },
    });
    return record;
}
// Create new drivingInstructor
async function createInstructor({ new_image, ...data }) {
    // check that user doesn't exist in database
    if (await checkInstructorExist({ email: data.email })) {
        throw new ConflictError("Ein Dozent mit dieser E-Mail-Adresse ist bereits in der Datenbank vorhanden.");
    }
    // Check that classes exist
    const classes = await prisma.class.findMany({
        where: {
            id: { in: data.classes },
            deleted_at: null,
        },
        select: { id: true, name: true },
    });
    // Extract ids
    const classIds = classes.map((x) => x.id);
    // Identify missing ids
    const unavailableClasses = data.classes.filter((x) => !classIds.includes(x));
    // Throw error if a class is found unavailable
    if (unavailableClasses.length) {
        throw new BadRequestError(`Bereitgestellte Klassen: ${unavailableClasses.join(", ")} sind ungültig oder gelöscht`);
    }
    // Validate vehicles
    if (data.vehicles && data.vehicles.length > 0) {
        const vehicles = await prisma.vehicle.findMany({
            where: {
                id: { in: data.vehicles },
                deleted_at: null,
            },
            select: { id: true },
        });
        // Extract vehicles
        const vehicleIds = vehicles.map((x) => x.id);
        // Identify false ids
        const unavailableVehicles = data.vehicles.filter((x) => !vehicleIds.includes(x));
        // throw error if an id is false
        if (unavailableVehicles.length) {
            throw new BadRequestError(`Bereitgestellte Fahrzeuge: ${unavailableVehicles.join(", ")} sind ungültig oder gelöscht`);
        }
    }
    // generate new id
    let userID;
    let userExist = true;
    // Generate new id if id already assigned to a user.
    while (userExist) {
        userID = generateUniqueNumericalID(10);
        userExist = await checkInstructorExist({ id: userID });
    }
    const updatedData = {
        ...data,
        id: userID,
        gender: data.salutation === "Herr" || "Mr." ? "Männlich" : "Weiblich",
        birthday: getFormattedDate(data.birthday),
        status: "Aktiv",
    };
    // Handle new_image upload
    if (new_image) {
        const { fileRecord } = await uploadFileService({
            file: {
                name: new_image.name,
                data: new_image.data,
                mimetype: new_image.mimetype,
                size: new_image.size,
            },
        });
        updatedData.image_id = fileRecord.id;
    }
    const record = await prisma.drivingInstructor.create({
        data: {
            ...updatedData,
            ...(updatedData.classes && {
                classes: {
                    connect: updatedData.classes.map((x) => ({ id: x })),
                },
                training_classes: classes.map((x) => x.name),
            }),
            ...(updatedData.vehicles && {
                vehicles: { connect: updatedData.vehicles.map((x) => ({ id: x })) },
            }),
            availability: {
                createMany: {
                    data: [
                        {
                            day: "Montag",
                            from_time: "08:00",
                            till_time: "16:30",
                        },
                        {
                            day: "Dienstag",
                            from_time: "08:00",
                            till_time: "16:30",
                        },
                        {
                            day: "Mittwoch",
                            from_time: "08:00",
                            till_time: "16:30",
                        },
                        {
                            day: "Donnerstag",
                            from_time: "08:00",
                            till_time: "16:30",
                        },
                        {
                            day: "Freitag",
                            from_time: "08:00",
                            till_time: "16:30",
                        },
                        {
                            day: "Samstag",
                            from_time: "08:00",
                            till_time: "16:30",
                            is_available: false,
                        },
                        {
                            day: "Sonntag",
                            from_time: "08:00",
                            till_time: "16:30",
                            is_available: false,
                        },
                    ],
                },
            },
        },
        include: {
            classes: { where: { deleted_at: null } },
            vehicles: { where: { deleted_at: null } },
            image: true,
            availability: { where: { deleted_at: null } },
            students: { where: { deleted_at: null }, include: { image: true } },
            training_appointments: {
                where: { deleted_at: null },
                include: { class: true },
            },
        },
    });
    return record;
}
// Delete drivingInstructor
async function deleteInstructors(ids) {
    // Check if 'ids' is provided and is an array
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        throw new BadRequestError("Invalid or missing instructor IDs.");
    }
    // Fetch all instructors with the provided IDs
    const existingInstructors = await prisma.drivingInstructor.findMany({
        where: { id: { in: ids } },
        select: { id: true },
    });
    // Extract the IDs of the existing instructors
    const existingIds = existingInstructors.map((instructor) => instructor.id);
    // Identify any missing IDs
    const missingIds = ids.filter((id) => !existingIds.includes(id));
    // Throw an error if any IDs are missing
    if (missingIds.length > 0) {
        throw new NotFoundError(`Record not found! Cannot delete record with IDs: ${missingIds.join(", ")}.`);
    }
    await prisma.drivingInstructor.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date() },
    });
    return true;
}
// Check drivingInstructor exist
async function checkInstructorExist({ id, email, }, tx) {
    try {
        const client = tx || prisma;
        const record = await client.drivingInstructor.findMany({
            where: {
                OR: [{ id: id }, { email: email }],
            },
        });
        return record.length > 0 ? true : false;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem checking if user exists!");
    }
}
async function getAvailableVehiclesService(props) {
    if (!props.instructor_id) {
        throw new BadRequestError(messages.idIsRequired);
    }
    if (!props.start_date || !props.end_date)
        throw new BadRequestError("start and end date are required");
    // Convert string inputs to proper Date objects
    const startDate = new Date(props.start_date);
    const endDate = new Date(props.end_date);
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
        throw new BadRequestError("Invalid date format. Must be ISO 8601.");
    }
    const recordExist = await checkInstructorExist({ id: props.instructor_id });
    if (!recordExist)
        throw new NotFoundError(messages.notFound(props.instructor_id));
    const vehicles = await prisma.drivingInstructor.findUnique({
        where: {
            id: props.instructor_id,
            status: { equals: "Aktiv" },
            deleted_at: null,
            archived_at: null,
        },
        select: {
            vehicles: {
                where: {
                    appointments: {
                        none: {
                            deleted_at: null,
                            OR: [
                                {
                                    start: {
                                        lt: endDate,
                                    },
                                    end: {
                                        gt: startDate,
                                    },
                                },
                                {
                                    start: {
                                        lt: startDate,
                                    },
                                    end: {
                                        gt: endDate,
                                    },
                                },
                            ],
                        },
                    },
                },
            },
        },
    });
    return vehicles?.vehicles;
}
async function getAvailabilityService(props) {
    if (!props.instructor_id) {
        throw new BadRequestError("Instructor ID is required");
    }
    if (!props.date) {
        throw new BadRequestError("Date is required");
    }
    const recordExist = await prisma.drivingInstructor.findUnique({
        where: { id: props.instructor_id },
        include: {
            availability: true,
            training_appointments: {
                where: {
                    archived_at: null,
                    deleted_at: null,
                    start: {
                        gte: new Date(props.date),
                        lt: addMinutes(new Date(props.date), 24 * 60), // End of the day
                    },
                },
            },
        },
    });
    if (!recordExist) {
        throw new NotFoundError(`Instructor with ID ${props.instructor_id} not found`);
    }
    const { availability, training_appointments } = recordExist;
    // Filter availability for the specific day
    const dayAvailability = availability.filter((slot) => {
        const slotDay = format(parseISO(props.date), "EEEE", {
            locale: de,
        });
        return slot.day === slotDay;
    });
    if (dayAvailability.length === 0) {
        return [];
    }
    const availableTimes = [];
    dayAvailability.forEach((slot) => {
        const datePart = props.date.split("T")[0];
        let currentTime = parseISO(`${datePart}T${slot.from_time}`);
        const endTime = parseISO(`${datePart}T${slot.till_time}`);
        while (isBefore(currentTime, endTime)) {
            const nextTime = addMinutes(currentTime, 15);
            const currentTimePlus45 = addMinutes(currentTime, 45);
            const isBooked = training_appointments.some((appointment) => {
                const appointmentStart = new Date(appointment.start);
                const appointmentEnd = new Date(appointment.end);
                return ((currentTime < appointmentEnd && nextTime > appointmentStart) ||
                    (nextTime < appointmentEnd && currentTime > appointmentStart));
            });
            if (!isBooked && !isAfter(currentTimePlus45, endTime)) {
                availableTimes.push(format(currentTime, "HH:mm"));
            }
            currentTime = nextTime;
        }
    });
    return availableTimes;
}
async function getInstructorAvailabilityDaysService(instructor_id) {
    if (!instructor_id) {
        throw new BadRequestError("Instructor ID is required");
    }
    const recordExist = await prisma.drivingInstructor.findUnique({
        where: { id: instructor_id },
        select: {
            availability: {
                select: {
                    day: true,
                    from_time: true,
                    till_time: true,
                    is_available: true,
                },
            },
        },
    });
    if (!recordExist) {
        throw new NotFoundError(`Instructor with ID ${instructor_id} not found`);
    }
    return recordExist.availability;
}
async function getInstructorAppointmentsService(instructor_id, query) {
    if (!instructor_id) {
        throw new BadRequestError("Instructor ID is required");
    }
    const instructorExists = await checkInstructorExist({ id: instructor_id });
    if (!instructorExists) {
        throw new NotFoundError(`Instructor with ID ${instructor_id} not found`);
    }
    // Build dynamic where clause for appointments
    const appointmentWhere = {
        deleted_at: null,
        archived_at: null,
    };
    if (query?.start) {
        appointmentWhere.start = { gte: query.start };
    }
    if (query?.end) {
        appointmentWhere.end = { lte: query.end };
    }
    if (query?.vehicle_id) {
        appointmentWhere.vehicle_id = query.vehicle_id;
    }
    if (query?.student_id) {
        appointmentWhere.student_id = query.student_id;
    }
    if (query?.class_id) {
        appointmentWhere.class_id = query.class_id;
    }
    const limit = query?.limit && Number.isInteger(query.limit) ? query.limit : undefined;
    const appointments = await prisma.drivingInstructor.findUnique({
        where: { id: instructor_id },
        select: {
            training_appointments: {
                where: appointmentWhere,
                orderBy: { start: "asc" },
                ...(limit ? { take: limit } : {}),
                include: {
                    class: true,
                    test_info: true,
                    product: true,
                    student: true,
                    vehicle: true,
                    instructor: true,
                },
            },
        },
    });
    return appointments?.training_appointments ?? [];
}
// Validate Instructor
async function validateTrainingInstructors(ids) {
    if (!ids)
        throw new BadRequestError("Provide an instructor's id.");
    if (Array.isArray(ids)) {
        const records = await prisma.drivingInstructor.findMany({
            where: {
                id: { in: ids },
                deleted_at: null,
            },
            select: { id: true },
        });
        // Check that all ids are valid
        if (records.length < ids.length) {
            // Extract missing ids
            const instructor = records.map((x) => x.id);
            const invalidIds = ids.filter((id) => !instructor.includes(id));
            if (invalidIds.length > 0) {
                throw new NotFoundError(`Invalid instructor ids: ${invalidIds.join(", ")}`);
            }
        }
    }
    else {
        const record = await prisma.drivingInstructor.findUnique({
            where: { id: ids },
        });
        if (!record)
            throw new NotFoundError(`Invalid instructor id: ${record}`);
    }
}
export { getInstructorAvailabilityDaysService, getAvailableVehiclesService, getAllInstructors, getInstructor, createInstructor, updateInstructorService, deleteInstructors, checkInstructorExist, getAvailabilityService, getInstructorAppointmentsService, validateTrainingInstructors, };
//# sourceMappingURL=instructors.js.map