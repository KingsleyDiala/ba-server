import { cleanArray } from "../../../src/utils/cleanArray";

describe("cleanArray", () => {
  it("should remove empty strings from array", () => {
    const input = ["hello", "", "world", " ", "test"];
    const expected = ["hello", "world", "test"];
    expect(cleanArray(input)).toEqual(expected);
  });

  it("should remove strings with only whitespace", () => {
    const input = ["hello", "   ", "world", "\t", "\n", "test"];
    const expected = ["hello", "world", "test"];
    expect(cleanArray(input)).toEqual(expected);
  });

  it("should return empty array when all strings are empty or whitespace", () => {
    const input = ["", "   ", "\t", "\n"];
    const expected: string[] = [];
    expect(cleanArray(input)).toEqual(expected);
  });

  it("should return the same array when no empty strings", () => {
    const input = ["hello", "world", "test"];
    const expected = ["hello", "world", "test"];
    expect(cleanArray(input)).toEqual(expected);
  });

  it("should handle empty array", () => {
    const input: string[] = [];
    const expected: string[] = [];
    expect(cleanArray(input)).toEqual(expected);
  });
});
