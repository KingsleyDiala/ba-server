import { PrismaClient } from "@prisma/client";
import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import { messages } from "../../../config/messages.js";
import { addMinutes, isAfter, isBefore, parseISO, format } from "date-fns";
import { de } from "date-fns/locale";
import { getFormattedDate } from "../auxFunctions.js";
const prisma = new PrismaClient();
// Return all instructors
async function getAllInstructors() {
    try {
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
    catch (error) {
        throw new Error("Prisma encountered a problem while getting records from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Return single drivingInstructor
async function getInstructor(props) {
    if (!props.id)
        throw new BadRequestError("Email or Id is required");
    const user = await checkInstructorExist({ email: props.id, id: props.id });
    if (!user)
        throw new NotFoundError(messages.notFound(props.id));
    const record = await prisma.drivingInstructor.findFirst({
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
async function updateInstructorService(props) {
    const recordExist = await checkInstructorExist({ id: props.id });
    // Trow error if instructor doesn't exist
    if (!recordExist) {
        throw new NotFoundError(messages.notFound(props.id));
    }
    // check that classes exists;
    const classes = props.payload.classes &&
        (await prisma.class.findMany({
            where: {
                id: { in: props.payload.classes },
            },
            select: { name: true },
        }));
    if (props.payload.classes && classes.length < props.payload.classes.length) {
        throw new Error("Provided classes are invalid");
    }
    const data = {
        ...props.payload,
        ...(props.payload.salutation && {
            gender: props.payload.salutation === "Herr" ||
                props.payload.salutation === "Mr."
                ? "Männlich"
                : "Weiblich",
        }),
        ...(props.payload.birthday && {
            birthday: getFormattedDate(props.payload.birthday),
        }),
    };
    const record = await prisma.drivingInstructor.update({
        where: { id: props.id },
        data: {
            ...data,
            ...(data.classes && {
                classes: {
                    connect: data.classes.map((x) => ({ id: x })),
                },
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
async function createInstructor(data) {
    try {
        const record = prisma.drivingInstructor.create({
            data: {
                ...data,
                ...{
                    ...(data.classes && {
                        classes: { connect: data.classes.map((x) => ({ id: x })) },
                    }),
                },
                ...(data.vehicles && {
                    vehicles: { connect: data.vehicles.map((x) => ({ id: x })) },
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
                            },
                            {
                                day: "Sonntag",
                                from_time: "08:00",
                                till_time: "16:30",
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
    catch (error) {
        throw new Error(error);
    }
    finally {
        await prisma.$disconnect();
    }
}
// Delete drivingInstructor
async function deleteInstructors(ids) {
    try {
        for (const id of ids) {
            await prisma.drivingInstructor.delete({
                where: { id: id },
            });
        }
        return true;
    }
    catch (error) {
        console.log(error);
        throw new Error(error.message || "Prisma encountered a problem deleting record!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Check drivingInstructor exist
async function checkInstructorExist({ id, email, }) {
    try {
        const record = await prisma.drivingInstructor.findMany({
            where: {
                OR: [{ id: id }, { email: email }],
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
async function getAvailableVehiclesService(props) {
    if (!props.instructor_id) {
        throw new BadRequestError(messages.idIsRequired);
    }
    if (!props.start_date && !props.end_date)
        throw new BadRequestError("start and end date is required");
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
                            OR: [
                                {
                                    start: {
                                        lte: props.end_date,
                                    },
                                    end: {
                                        gte: props.start_date,
                                    },
                                },
                                {
                                    start: {
                                        lte: props.start_date,
                                    },
                                    end: {
                                        gte: props.end_date,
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
export { getInstructorAvailabilityDaysService, getAvailableVehiclesService, getAllInstructors, getInstructor, createInstructor, updateInstructorService, deleteInstructors, checkInstructorExist, getAvailabilityService, };
//# sourceMappingURL=instructors.js.map