export default function addMinutesToTime(time, minutesToAdd) {
    let date;
    if (typeof time === "string") {
        // Parse the time string (e.g., "23:00") into hours and minutes
        const [hours, minutes] = time.split(":").map(Number);
        // Create a Date object and set the time
        date = new Date();
        date.setHours(hours);
        date.setMinutes(minutes);
        date.setSeconds(0);
        date.setMilliseconds(0);
    }
    else {
        // If time is already a Date object, use it directly
        date = new Date(time);
    }
    // Add the minutes
    date.setMinutes(date.getMinutes() + minutesToAdd);
    // Format the result back to a time string with hours and minutes
    const resultHours = date.getHours().toString().padStart(2, "0");
    const resultMinutes = date.getMinutes().toString().padStart(2, "0");
    const timeString = `${resultHours}:${resultMinutes}`;
    return { timeString, date };
}
//# sourceMappingURL=addMinutesToTime.js.map