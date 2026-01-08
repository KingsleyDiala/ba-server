import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them directly
// This mirrors the classMiddleware.ts implementation

const classSchema = z.object({
  name: z.string().min(1, "Name is required").max(25, "Name cannot exceed 25 characters"),
  description: z.string().max(100, "Description cannot exceed 100 characters").optional().nullable(),
  category: z.string().min(1, "Category is required").max(25, "Category cannot exceed 25 characters"),
  is_active: z.boolean().optional(),
});

// Update class schema (all fields optional)
const updateClassSchema = classSchema.partial().extend({
  deleted_at: z.string().datetime("Invalid date format").optional().nullable(),
  archived_at: z.string().datetime("Invalid date format").optional().nullable(),
});

// Delete class schema
const deleteClassSchema = z.object({
  ids: z.array(z.string().min(1, "ID is required")).min(1, "At least one ID is required"),
});

describe("Class Validation Middleware Schemas", () => {
  describe("classSchema (Create Class)", () => {
    // Base valid class data for reuse
    const baseValidClass = {
      name: "B",
      category: "PKW",
    };

    describe("Valid Input", () => {
      it("should validate a complete valid class with all fields", () => {
        const validData = {
          ...baseValidClass,
          description: "Führerschein Klasse B für PKW",
          is_active: true,
        };

        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields", () => {
        expect(() => classSchema.parse(baseValidClass)).not.toThrow();
      });

      it("should accept description as optional", () => {
        const validData = { ...baseValidClass };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should accept null description", () => {
        const validData = { ...baseValidClass, description: null };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty string description", () => {
        const validData = { ...baseValidClass, description: "" };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should accept is_active as true", () => {
        const validData = { ...baseValidClass, is_active: true };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should accept is_active as false", () => {
        const validData = { ...baseValidClass, is_active: false };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should accept is_active as optional (omitted)", () => {
        const validData = { ...baseValidClass };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length name (25 chars)", () => {
        const validData = { ...baseValidClass, name: "N".repeat(25) };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length description (100 chars)", () => {
        const validData = { ...baseValidClass, description: "D".repeat(100) };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length category (25 chars)", () => {
        const validData = { ...baseValidClass, category: "C".repeat(25) };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      // German driving license classes
      it("should validate class A (Motorcycles)", () => {
        const validData = {
          name: "A",
          category: "Motorrad",
          description: "Krafträder (auch mit Beiwagen)",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class A1 (Light motorcycles)", () => {
        const validData = {
          name: "A1",
          category: "Motorrad",
          description: "Leichtkrafträder bis 125 ccm",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class A2 (Medium motorcycles)", () => {
        const validData = {
          name: "A2",
          category: "Motorrad",
          description: "Krafträder bis 35 kW",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class AM (Mopeds)", () => {
        const validData = {
          name: "AM",
          category: "Kleinkraftrad",
          description: "Kleinkrafträder und Fahrräder mit Hilfsmotor",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class B (Cars)", () => {
        const validData = {
          name: "B",
          category: "PKW",
          description: "Kraftfahrzeuge bis 3,5 t zGG",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class B96 (Car with trailer)", () => {
        const validData = {
          name: "B96",
          category: "PKW",
          description: "B mit Anhänger über 750 kg",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class BE (Car with heavy trailer)", () => {
        const validData = {
          name: "BE",
          category: "PKW",
          description: "B mit Anhänger über 3,5 t",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class B197 (Automatic car)", () => {
        const validData = {
          name: "B197",
          category: "PKW",
          description: "B mit Automatikgetriebe",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class C (Trucks)", () => {
        const validData = {
          name: "C",
          category: "LKW",
          description: "Kraftfahrzeuge über 3,5 t zGG",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class CE (Truck with trailer)", () => {
        const validData = {
          name: "CE",
          category: "LKW",
          description: "C mit Anhänger über 750 kg",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class C1 (Light trucks)", () => {
        const validData = {
          name: "C1",
          category: "LKW",
          description: "Kraftfahrzeuge bis 7,5 t zGG",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class D (Buses)", () => {
        const validData = {
          name: "D",
          category: "Bus",
          description: "Kraftomnibusse",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class D1 (Minibuses)", () => {
        const validData = {
          name: "D1",
          category: "Bus",
          description: "Kleinbusse bis 16 Fahrgäste",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class L (Agricultural vehicles)", () => {
        const validData = {
          name: "L",
          category: "Sonderfahrzeuge",
          description: "Land- und forstwirtschaftliche Zugmaschinen",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should validate class T (Agricultural tractors)", () => {
        const validData = {
          name: "T",
          category: "Sonderfahrzeuge",
          description: "Zugmaschinen mit einer bbH von max. 60 km/h",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input - Missing Required Fields", () => {
      it("should reject missing name", () => {
        const { name, ...invalidData } = baseValidClass;
        expect(() => classSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing category", () => {
        const { category, ...invalidData } = baseValidClass;
        expect(() => classSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty name", () => {
        const invalidData = { ...baseValidClass, name: "" };
        expect(() => classSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty category", () => {
        const invalidData = { ...baseValidClass, category: "" };
        expect(() => classSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Invalid Input - Field Length Validation", () => {
      it("should reject name exceeding 25 characters", () => {
        const invalidData = { ...baseValidClass, name: "N".repeat(26) };
        expect(() => classSchema.parse(invalidData)).toThrow(/25/);
      });

      it("should reject description exceeding 100 characters", () => {
        const invalidData = { ...baseValidClass, description: "D".repeat(101) };
        expect(() => classSchema.parse(invalidData)).toThrow(/100/);
      });

      it("should reject category exceeding 25 characters", () => {
        const invalidData = { ...baseValidClass, category: "C".repeat(26) };
        expect(() => classSchema.parse(invalidData)).toThrow(/25/);
      });
    });

    describe("Invalid Input - Boolean Validation", () => {
      it("should reject string 'true' for is_active", () => {
        const invalidData = { ...baseValidClass, is_active: "true" };
        expect(() => classSchema.parse(invalidData)).toThrow();
      });

      it("should reject string 'false' for is_active", () => {
        const invalidData = { ...baseValidClass, is_active: "false" };
        expect(() => classSchema.parse(invalidData)).toThrow();
      });

      it("should reject number 1 for is_active", () => {
        const invalidData = { ...baseValidClass, is_active: 1 };
        expect(() => classSchema.parse(invalidData)).toThrow();
      });

      it("should reject number 0 for is_active", () => {
        const invalidData = { ...baseValidClass, is_active: 0 };
        expect(() => classSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", () => {
        expect(() => classSchema.parse({})).toThrow();
      });

      it("should handle null input", () => {
        expect(() => classSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => classSchema.parse(undefined)).toThrow();
      });

      it("should accept whitespace-only name (schema does not trim)", () => {
        const validData = { ...baseValidClass, name: "   " };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });

      it("should accept whitespace-only category (schema does not trim)", () => {
        const validData = { ...baseValidClass, category: "   " };
        expect(() => classSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("updateClassSchema", () => {
    describe("Valid Input", () => {
      it("should validate empty update (all fields optional)", () => {
        const validData = {};
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only name", () => {
        const validData = { name: "B197" };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only description", () => {
        const validData = { description: "Aktualisierte Beschreibung" };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only category", () => {
        const validData = { category: "PKW" };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with only is_active", () => {
        const validData = { is_active: false };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with deleted_at for soft delete", () => {
        const validData = { deleted_at: "2025-02-15T10:00:00.000Z" };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with null deleted_at", () => {
        const validData = { deleted_at: null };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with archived_at", () => {
        const validData = { archived_at: "2025-02-15T10:00:00.000Z" };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with null archived_at", () => {
        const validData = { archived_at: null };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with both deleted_at and archived_at", () => {
        const validData = {
          deleted_at: "2025-02-15T10:00:00.000Z",
          archived_at: "2025-02-15T10:00:00.000Z",
        };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate comprehensive update", () => {
        const validData = {
          name: "B-Automatik",
          description: "Führerschein Klasse B mit Automatikgetriebe",
          category: "PKW",
          is_active: true,
        };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate update clearing description with null", () => {
        const validData = { description: null };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate update clearing description with empty string", () => {
        const validData = { description: "" };
        expect(() => updateClassSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject name exceeding 25 characters in update", () => {
        const invalidData = { name: "N".repeat(26) };
        expect(() => updateClassSchema.parse(invalidData)).toThrow(/25/);
      });

      it("should reject description exceeding 100 characters in update", () => {
        const invalidData = { description: "D".repeat(101) };
        expect(() => updateClassSchema.parse(invalidData)).toThrow(/100/);
      });

      it("should reject category exceeding 25 characters in update", () => {
        const invalidData = { category: "C".repeat(26) };
        expect(() => updateClassSchema.parse(invalidData)).toThrow(/25/);
      });

      it("should reject invalid datetime for deleted_at", () => {
        const invalidData = { deleted_at: "2025-02-15" };
        expect(() => updateClassSchema.parse(invalidData)).toThrow();
      });

      it("should reject invalid datetime for archived_at", () => {
        const invalidData = { archived_at: "not-a-date" };
        expect(() => updateClassSchema.parse(invalidData)).toThrow();
      });

      it("should reject string 'true' for is_active in update", () => {
        const invalidData = { is_active: "true" };
        expect(() => updateClassSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty name in update", () => {
        const invalidData = { name: "" };
        expect(() => updateClassSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty category in update", () => {
        const invalidData = { category: "" };
        expect(() => updateClassSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("deleteClassSchema", () => {
    describe("Valid Input", () => {
      it("should validate single id in array", () => {
        const validData = { ids: ["class-uuid-123"] };
        expect(() => deleteClassSchema.parse(validData)).not.toThrow();
      });

      it("should validate multiple ids in array", () => {
        const validData = { ids: ["class-uuid-1", "class-uuid-2", "class-uuid-3"] };
        expect(() => deleteClassSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing ids array", () => {
        const invalidData = {};
        expect(() => deleteClassSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty ids array", () => {
        const invalidData = { ids: [] };
        expect(() => deleteClassSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-array ids", () => {
        const invalidData = { ids: "class-uuid-123" };
        expect(() => deleteClassSchema.parse(invalidData)).toThrow();
      });

      it("should reject array with empty string id", () => {
        const invalidData = { ids: [""] };
        expect(() => deleteClassSchema.parse(invalidData)).toThrow();
      });

      it("should reject array with mixed valid and empty ids", () => {
        const invalidData = { ids: ["class-uuid-1", ""] };
        expect(() => deleteClassSchema.parse(invalidData)).toThrow();
      });

      it("should reject null ids", () => {
        const invalidData = { ids: null };
        expect(() => deleteClassSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("German Driving License Class Categories", () => {
    describe("Motorcycle Classes (Motorrad)", () => {
      it("should validate all motorcycle classes", () => {
        const motorcycleClasses = [
          { name: "AM", description: "Kleinkrafträder bis 45 km/h" },
          { name: "A1", description: "Leichtkrafträder bis 125 ccm, 11 kW" },
          { name: "A2", description: "Krafträder bis 35 kW" },
          { name: "A", description: "Krafträder ohne Leistungsbegrenzung" },
        ];

        for (const cls of motorcycleClasses) {
          const validData = {
            name: cls.name,
            category: "Motorrad",
            description: cls.description,
            is_active: true,
          };
          expect(() => classSchema.parse(validData)).not.toThrow();
        }
      });
    });

    describe("Car Classes (PKW)", () => {
      it("should validate all car classes", () => {
        const carClasses = [
          { name: "B", description: "PKW bis 3,5 t" },
          { name: "B96", description: "B mit Anhänger über 750 kg" },
          { name: "B196", description: "B mit Leichtkrafträdern" },
          { name: "B197", description: "B mit Automatik" },
          { name: "BE", description: "B mit Anhänger über 3,5 t" },
        ];

        for (const cls of carClasses) {
          const validData = {
            name: cls.name,
            category: "PKW",
            description: cls.description,
            is_active: true,
          };
          expect(() => classSchema.parse(validData)).not.toThrow();
        }
      });
    });

    describe("Truck Classes (LKW)", () => {
      it("should validate all truck classes", () => {
        const truckClasses = [
          { name: "C1", description: "LKW 3,5 - 7,5 t" },
          { name: "C1E", description: "C1 mit Anhänger" },
          { name: "C", description: "LKW über 3,5 t" },
          { name: "CE", description: "C mit Anhänger" },
        ];

        for (const cls of truckClasses) {
          const validData = {
            name: cls.name,
            category: "LKW",
            description: cls.description,
            is_active: true,
          };
          expect(() => classSchema.parse(validData)).not.toThrow();
        }
      });
    });

    describe("Bus Classes (Bus)", () => {
      it("should validate all bus classes", () => {
        const busClasses = [
          { name: "D1", description: "Kleinbusse bis 16 Fahrgäste" },
          { name: "D1E", description: "D1 mit Anhänger" },
          { name: "D", description: "Kraftomnibusse" },
          { name: "DE", description: "D mit Anhänger" },
        ];

        for (const cls of busClasses) {
          const validData = {
            name: cls.name,
            category: "Bus",
            description: cls.description,
            is_active: true,
          };
          expect(() => classSchema.parse(validData)).not.toThrow();
        }
      });
    });

    describe("Special Vehicle Classes (Sonderfahrzeuge)", () => {
      it("should validate all special vehicle classes", () => {
        const specialClasses = [
          { name: "L", description: "Land- und forstwirtschaftliche Zugmaschinen bis 40 km/h" },
          { name: "T", description: "Zugmaschinen bis 60 km/h" },
        ];

        for (const cls of specialClasses) {
          const validData = {
            name: cls.name,
            category: "Sonderfahrzeuge",
            description: cls.description,
            is_active: true,
          };
          expect(() => classSchema.parse(validData)).not.toThrow();
        }
      });
    });
  });

  describe("Edge Cases for German License Classes", () => {
    it("should accept class names with special characters from German naming", () => {
      const validData = {
        name: "Mofa-Prüfbescheinigung",
        category: "Sonderfahrzeuge",
        description: "Prüfbescheinigung für Mofa",
        is_active: true,
      };
      expect(() => classSchema.parse(validData)).not.toThrow();
    });

    it("should accept description with German umlauts", () => {
      const validData = {
        name: "B",
        category: "PKW",
        description: "Führerschein für PKW und Kraftfahrzeuge",
        is_active: true,
      };
      expect(() => classSchema.parse(validData)).not.toThrow();
    });

    it("should accept category with German text", () => {
      const validData = {
        name: "BF17",
        category: "Begleitetes Fahren",
        description: "Führerschein ab 17 mit Begleitung",
        is_active: true,
      };
      expect(() => classSchema.parse(validData)).not.toThrow();
    });

    it("should validate inactive (deprecated) classes", () => {
      const validData = {
        name: "Alt-3",
        category: "Historisch",
        description: "Alte Führerscheinklasse 3 (vor 1999)",
        is_active: false,
      };
      expect(() => classSchema.parse(validData)).not.toThrow();
    });

    it("should validate combined class names", () => {
      const combinedClasses = ["A+B", "B/BE", "C-CE", "D_DE"];

      for (const name of combinedClasses) {
        const validData = {
          name: name.substring(0, 25), // Ensure within limit
          category: "Kombination",
          is_active: true,
        };
        expect(() => classSchema.parse(validData)).not.toThrow();
      }
    });
  });
});
