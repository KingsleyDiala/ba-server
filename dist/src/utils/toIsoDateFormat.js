import { parseISO, isValid } from "date-fns";
function toISODateFormat(input) {
    if (!input) {
        throw new Error("Input date is required");
    }
    let date;
    if (input instanceof Date) {
        date = input;
    }
    else if (typeof input === "string") {
        // If input is date-only, treat as UTC midnight
        if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
            date = new Date(input + "T00:00:00.000Z");
        }
        else {
            date = parseISO(input);
        }
    }
    else {
        throw new Error("Invalid date input. Must be a Date object or ISO date string.");
    }
    if (!isValid(date)) {
        throw new Error("Invalid date value");
    }
    return date.toISOString();
}
export default toISODateFormat;
//# sourceMappingURL=toIsoDateFormat.js.map