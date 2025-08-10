import { capitalize } from "../../../src/utils/capitalize";

describe("capitalize", () => {
  it("capitalizes the first letter and lowercases the rest", () => {
    expect(capitalize("hello")).toBe("Hello");
    expect(capitalize("hELLO")).toBe("Hello");
    expect(capitalize("HELLO")).toBe("Hello");
    expect(capitalize("h")).toBe("H");
  });

  it("returns empty string for empty input", () => {
    expect(capitalize("")).toBe("");
  });

  it("handles single character", () => {
    expect(capitalize("a")).toBe("A");
    expect(capitalize("A")).toBe("A");
  });

  it("handles non-alphabetic first character", () => {
    expect(capitalize("1hello")).toBe("1hello");
    expect(capitalize("!test")).toBe("!test");
  });
});
