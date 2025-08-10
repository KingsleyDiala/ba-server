import toISODateFormat from "../../../src/utils/toIsoDateFormat";

describe("toISODateFormat", () => {
  it("formats a Date object to ISO format", () => {
    const date = new Date(Date.UTC(2023, 4, 15, 10, 30, 0)); // May 15, 2023, 10:30:00 UTC
    expect(toISODateFormat(date)).toBe("2023-05-15T10:30:00.000Z");
  });

  it("formats an ISO date string to ISO format", () => {
    expect(toISODateFormat("2023-05-15T10:30:00Z")).toBe("2023-05-15T10:30:00.000Z");
  });

  it("throws if input is missing", () => {
    // @ts-expect-error
    expect(() => toISODateFormat()).toThrow("Input date is required");
  });

  it("throws if input is not a valid date string", () => {
    expect(() => toISODateFormat("not-a-date")).toThrow("Invalid date value");
  });

  it("throws if input is not a Date or string", () => {
    // @ts-expect-error
    expect(() => toISODateFormat(12345)).toThrow(
      "Invalid date input. Must be a Date object or ISO date string."
    );
  });

  it("formats a string with only date (no time)", () => {
    expect(toISODateFormat("2023-05-15")).toBe("2023-05-15T00:00:00.000Z");
  });
});
