import addMinutesToTime from "../../../src/utils/addMinutesToTime";

describe("addMinutesToTime", () => {
  it("adds minutes to a string time", () => {
    const result = addMinutesToTime("10:30", 45);
    expect(result.timeString).toBe("11:15");
    expect(result.date.getHours()).toBe(11);
    expect(result.date.getMinutes()).toBe(15);
  });

  it("handles overflow to next hour", () => {
    const result = addMinutesToTime("09:50", 20);
    expect(result.timeString).toBe("10:10");
  });

  it("handles overflow to next day", () => {
    const result = addMinutesToTime("23:50", 20);
    expect(result.timeString).toBe("00:10");
    expect(result.date.getHours()).toBe(0);
    expect(result.date.getMinutes()).toBe(10);
  });

  it("works with a Date object", () => {
    const date = new Date();
    date.setHours(8, 0, 0, 0);
    const result = addMinutesToTime(date, 30);
    expect(result.timeString).toBe("08:30");
    expect(result.date.getHours()).toBe(8);
    expect(result.date.getMinutes()).toBe(30);
  });

  it("pads single digit hours and minutes", () => {
    const result = addMinutesToTime("1:5", 0);
    expect(result.timeString).toBe("01:05");
  });
});
