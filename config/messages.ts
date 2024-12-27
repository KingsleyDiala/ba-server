export const messages = {
  alreadyBooked: "User already booked for this event.",
  fullyBooked: "Event has been booked out.",
  notFound: "Record not found!",
  recordToUpdateNotFound: (id: any) =>
    `Record not found! Cannot update record with id ${id}.`,
  invalidId: "Invalid or missing IDs.",
  deleted: (options?: { isMultiple: boolean }) =>
    options.isMultiple
      ? "Records deleted successfully!"
      : "Record deleted successfully!",
};
