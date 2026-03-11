/**
 * Feature tests for class inclusion logic per §6 FeV.
 * Validates that eingeschlossene Klassen (included classes) are
 * correctly resolved for all driving license classes.
 */

import {
  CLASS_INCLUSIONS,
  getDirectIncludedClasses,
  getAllIncludedClasses,
  getClassesIncluding,
} from "../../../src/utils/regulatory-helpers";

describe("Class Inclusions (§6 FeV)", () => {
  // ============================================================
  // §6 Abs. 3 FeV — Direct inclusions
  // ============================================================

  describe("direct inclusions per §6 Abs. 3 FeV", () => {
    const cases: [string, string[]][] = [
      ["B", ["AM", "L"]],
      ["A1", ["AM"]],
      ["A2", ["A1", "AM"]],
      ["A", ["A2", "A1", "AM"]],
      ["C", ["C1"]],
      ["CE", ["C1E", "BE", "T"]],
      ["D", ["D1"]],
      ["DE", ["D1E", "BE"]],
      ["T", ["AM", "L"]],
    ];

    it.each(cases)(
      "%s directly includes %j",
      (parentClass, expectedInclusions) => {
        const included = getDirectIncludedClasses(parentClass);
        expect(included).toEqual(expect.arrayContaining(expectedInclusions));
        expect(included).toHaveLength(expectedInclusions.length);
      }
    );
  });

  // ============================================================
  // Transitive inclusions
  // ============================================================

  describe("transitive inclusion resolution", () => {
    it("A transitively includes AM through A2→A1→AM chain", () => {
      const all = getAllIncludedClasses("A");
      expect(all).toContain("A2");
      expect(all).toContain("A1");
      expect(all).toContain("AM");
    });

    it("CE transitively includes AM and L through T→AM, T→L", () => {
      const all = getAllIncludedClasses("CE");
      // Direct: C1E, BE, T
      expect(all).toContain("C1E");
      expect(all).toContain("BE");
      expect(all).toContain("T");
      // Transitive through T: AM, L
      expect(all).toContain("AM");
      expect(all).toContain("L");
    });

    it("DE transitively does not include T (DE→D1E, DE→BE, not T)", () => {
      const all = getAllIncludedClasses("DE");
      expect(all).toContain("D1E");
      expect(all).toContain("BE");
      expect(all).not.toContain("T");
    });

    it("B does not transitively gain additional classes (AM and L include nothing)", () => {
      const all = getAllIncludedClasses("B");
      expect(all).toHaveLength(2);
      expect(all).toContain("AM");
      expect(all).toContain("L");
    });
  });

  // ============================================================
  // Reverse lookups
  // ============================================================

  describe("reverse inclusion lookups", () => {
    it("AM is directly included by 5 parent classes", () => {
      const parents = getClassesIncluding("AM");
      expect(parents).toContain("B");
      expect(parents).toContain("A1");
      expect(parents).toContain("A2");
      expect(parents).toContain("A");
      expect(parents).toContain("T");
      expect(parents).toHaveLength(5);
    });

    it("BE is directly included by CE and DE", () => {
      const parents = getClassesIncluding("BE");
      expect(parents).toContain("CE");
      expect(parents).toContain("DE");
      expect(parents).toHaveLength(2);
    });

    it("B is not directly included by any class", () => {
      expect(getClassesIncluding("B")).toEqual([]);
    });

    it("A is not directly included by any class", () => {
      expect(getClassesIncluding("A")).toEqual([]);
    });
  });

  // ============================================================
  // Edge cases and integrity
  // ============================================================

  describe("integrity checks", () => {
    it("no class includes itself", () => {
      for (const [parent, included] of Object.entries(CLASS_INCLUSIONS)) {
        expect(included).not.toContain(parent);
      }
    });

    it("no circular inclusions exist", () => {
      // For each class, verify resolving all inclusions terminates
      for (const cls of Object.keys(CLASS_INCLUSIONS)) {
        const result = getAllIncludedClasses(cls);
        expect(result).not.toContain(cls);
      }
    });

    it("all included classes are valid class names", () => {
      const allClassNames = new Set([
        "B", "BF17", "BA", "B197", "B96", "BE", "B196",
        "A", "A1", "A2", "AM", "MO",
        "C", "C1", "CE", "C1E",
        "D", "D1", "DE", "D1E",
        "L", "T",
      ]);

      for (const [, included] of Object.entries(CLASS_INCLUSIONS)) {
        for (const cls of included) {
          expect(allClassNames.has(cls)).toBe(true);
        }
      }
    });
  });
});
