import { cleanObject } from "../../../src/utils/cleanObjects";

describe("cleanObject", () => {
  it("removes keys with null values", () => {
    const obj = { a: 1, b: null, c: 2 };
    expect(cleanObject(obj)).toEqual({ a: 1, c: 2 });
  });

  it("removes keys with undefined values", () => {
    const obj = { a: undefined, b: 2 };
    expect(cleanObject(obj)).toEqual({ b: 2 });
  });

  it("removes keys with empty string values", () => {
    const obj = { a: "", b: "hello", c: 0 };
    expect(cleanObject(obj)).toEqual({ b: "hello", c: 0 });
  });

  it("keeps falsy but valid values (0, false)", () => {
    const obj = { a: 0, b: false, c: null, d: "" };
    expect(cleanObject(obj)).toEqual({ a: 0, b: false });
  });

  it("returns an empty object if all values are null, undefined, or empty string", () => {
    const obj = { a: null, b: undefined, c: "" };
    expect(cleanObject(obj)).toEqual({});
  });

  it("does not mutate the original object", () => {
    const obj = { a: 1, b: null };
    const result = cleanObject(obj);
    expect(obj).toEqual({ a: 1, b: null });
    expect(result).not.toBe(obj);
  });
});
