import { convertKeysToCamelCase } from "../../../src/utils/convertKeysToCamelCase";
import { Decimal } from "@prisma/client/runtime/library.js";

describe("convertKeysToCamelCase", () => {
  it("converts snake_case keys to camelCase", () => {
    const input = { first_name: "Alice", last_name: "Smith" };
    const result = convertKeysToCamelCase(input);
    expect(result).toEqual({ firstName: "Alice", lastName: "Smith" });
  });

  it("handles nested objects", () => {
    const input = {
      user_id: 1,
      user_info: { first_name: "Bob", last_name: "Brown" },
    };
    const result = convertKeysToCamelCase(input);
    expect(result).toEqual({
      userId: 1,
      userInfo: { firstName: "Bob", lastName: "Brown" },
    });
  });

  it("handles arrays of objects", () => {
    const input = [
      { user_id: 1, first_name: "Alice" },
      { user_id: 2, first_name: "Bob" },
    ];
    const result = convertKeysToCamelCase(input);
    expect(result).toEqual([
      { userId: 1, firstName: "Alice" },
      { userId: 2, firstName: "Bob" },
    ]);
  });

  it("returns non-object values as-is", () => {
    expect(convertKeysToCamelCase(null)).toBeNull();
    expect(convertKeysToCamelCase(42)).toBe(42);
    expect(convertKeysToCamelCase("test")).toBe("test");
    expect(convertKeysToCamelCase(true)).toBe(true);
  });

  it("returns Date and Decimal instances as-is", () => {
    const date = new Date();
    const decimal = new Decimal(5.5);
    expect(convertKeysToCamelCase(date)).toBe(date);
    expect(convertKeysToCamelCase(decimal)).toBe(decimal);
  });

  it("handles deeply nested structures", () => {
    const input = {
      outer_key: {
        inner_key: [{ nested_key: "value" }, { another_key: 123 }],
      },
    };
    const result = convertKeysToCamelCase(input);
    expect(result).toEqual({
      outerKey: {
        innerKey: [{ nestedKey: "value" }, { anotherKey: 123 }],
      },
    });
  });
});
