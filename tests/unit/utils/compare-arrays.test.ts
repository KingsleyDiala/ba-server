import { compareArrays } from "../../../src/utils/compareArrays";

describe("compareArrays", () => {
  it("returns added, removed, and unchanged items for string arrays", () => {
    const original = ["a", "b", "c"];
    const updated = ["b", "c", "d"];
    const result = compareArrays(original, updated);
    expect(result.added).toEqual(["d"]);
    expect(result.removed).toEqual(["a"]);
    expect(result.unchanged.sort()).toEqual(["b", "c"]);
  });

  it("returns added, removed, and unchanged items for number arrays", () => {
    const original = [1, 2, 3];
    const updated = [2, 3, 4];
    const result = compareArrays(original, updated);
    expect(result.added).toEqual([4]);
    expect(result.removed).toEqual([1]);
    expect(result.unchanged.sort()).toEqual([2, 3]);
  });

  it("handles empty original array", () => {
    const original: number[] = [];
    const updated = [1, 2];
    const result = compareArrays(original, updated);
    expect(result.added).toEqual([1, 2]);
    expect(result.removed).toEqual([]);
    expect(result.unchanged).toEqual([]);
  });

  it("handles empty new array", () => {
    const original = [1, 2];
    const updated: number[] = [];
    const result = compareArrays(original, updated);
    expect(result.added).toEqual([]);
    expect(result.removed).toEqual([1, 2]);
    expect(result.unchanged).toEqual([]);
  });

  it("handles identical arrays", () => {
    const original = [1, 2, 3];
    const updated = [1, 2, 3];
    const result = compareArrays(original, updated);
    expect(result.added).toEqual([]);
    expect(result.removed).toEqual([]);
    expect(result.unchanged.sort()).toEqual([1, 2, 3]);
  });

  it("handles arrays with different order", () => {
    const original = [1, 2, 3];
    const updated = [3, 2, 1];
    const result = compareArrays(original, updated);
    expect(result.added).toEqual([]);
    expect(result.removed).toEqual([]);
    expect(result.unchanged.sort()).toEqual([1, 2, 3]);
  });

  it("handles arrays with mixed types", () => {
    const original = [1, "a", 2];
    const updated = ["a", 3, 2];
    const result = compareArrays(original, updated);
    expect(result.added).toEqual([3]);
    expect(result.removed).toEqual([1]);
    expect(result.unchanged).toEqual(["a", 2]);
  });
});
