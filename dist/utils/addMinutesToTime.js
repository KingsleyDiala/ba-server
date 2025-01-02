export default function addMinutesToTime(time, minutesToAdd) {
    // Parse the time string (e.g., "10:00:30") into hours, minutes, and seconds
    const [hours, minutes, seconds] = time.split(":").map(Number);
    // Create a Date object and set the time
    const date = new Date();
    date.setHours(hours);
    date.setMinutes(minutes);
    date.setSeconds(seconds);
    // Add the minutes
    date.setMinutes(date.getMinutes() + minutesToAdd);
    // Format the result back to a time string with seconds
    const resultHours = date.getHours().toString().padStart(2, "0");
    const resultMinutes = date.getMinutes().toString().padStart(2, "0");
    const resultSeconds = date.getSeconds().toString().padStart(2, "0");
    return `${resultHours}:${resultMinutes}:${resultSeconds}`;
}
//# sourceMappingURL=addMinutesToTime.js.map