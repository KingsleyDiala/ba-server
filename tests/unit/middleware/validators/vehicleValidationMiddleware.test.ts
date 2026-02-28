import { describe, it, expect } from "@jest/globals";
import { z } from "zod";

// Re-create the schemas locally for testing since the middleware doesn't export them directly
// This mirrors the vehicleValidationMiddleware.ts implementation

const vehicleSchema = z.object({
  name: z.string().min(1, "Name is required").max(50, "Name cannot exceed 50 characters"),
  license_plate: z
    .string()
    .min(1, "License plate is required")
    .max(30, "License plate cannot exceed 30 characters"),
  status: z.string().max(50, "Status cannot exceed 50 characters").optional(),
  transmission: z.string().max(50, "Transmission cannot exceed 50 characters").optional(),
  current_millage: z.string().max(10, "Current mileage cannot exceed 10 characters").optional(),

  // Essential fields
  brand: z.string().max(50, "Brand cannot exceed 50 characters").optional(),
  model: z.string().max(50, "Model cannot exceed 50 characters").optional(),
  vehicle_type: z.string().max(30, "Vehicle type cannot exceed 30 characters").optional(),
  year: z
    .string()
    .max(4, "Year cannot exceed 4 characters")
    .regex(/^\d{4}$/, "Year must be a 4-digit number")
    .optional()
    .or(z.literal("")),
  color: z.string().max(30, "Color cannot exceed 30 characters").optional(),
  vin: z
    .string()
    .max(17, "VIN cannot exceed 17 characters")
    .regex(/^[A-HJ-NPR-Z0-9]{17}$/, "Invalid VIN format")
    .optional()
    .or(z.literal("")),

  // Optional fields
  fuel_type: z.string().max(20, "Fuel type cannot exceed 20 characters").optional(),
  seats: z
    .union([
      z.number().int().positive(),
      z.string().regex(/^\d+$/, "Seats must be a valid number"),
      z.literal(""),
    ])
    .optional(),
  registration_date: z.string().datetime("Invalid date format").optional().or(z.literal("")),
  next_inspection_date: z.string().datetime("Invalid date format").optional().or(z.literal("")),

  // Additional fields
  purchase_date: z.string().datetime("Invalid date format").optional().or(z.literal("")),
  purchase_price: z
    .union([
      z.number().positive(),
      z.string().regex(/^\d+(\.\d{1,2})?$/, "Purchase price must be a valid number"),
      z.literal(""),
    ])
    .optional(),
  insurance_expiry: z.string().datetime("Invalid date format").optional().or(z.literal("")),
  maintenance_notes: z
    .string()
    .max(5000, "Maintenance notes cannot exceed 5000 characters")
    .optional(),
  image_id: z.string().max(36, "Image ID cannot exceed 36 characters").optional(),

  // Relations
  classes: z.array(z.string()).optional(),
  driving_instructors: z.array(z.string()).optional(),
  appointments: z.array(z.string()).optional(),
});

// Update vehicle schema (all fields optional, soft-delete fields excluded)
const updateVehicleSchema = vehicleSchema.partial().extend({
  id: z.string().min(1, "ID is required"),
});

// Delete vehicle schema
const deleteVehicleSchema = z.object({
  id: z.array(z.string().min(1, "ID is required")).min(1, "At least one ID is required"),
});

describe("Vehicle Validation Middleware Schemas", () => {
  describe("vehicleSchema (Create Vehicle)", () => {
    // Base valid vehicle data for reuse
    const baseValidVehicle = {
      name: "Fahrschulwagen 1",
      license_plate: "B-FS 1234",
    };

    describe("Valid Input", () => {
      it("should validate a complete valid vehicle with all fields", () => {
        const validData = {
          ...baseValidVehicle,
          status: "aktiv",
          transmission: "Schaltgetriebe",
          current_millage: "50000",
          brand: "Volkswagen",
          model: "Golf 8",
          vehicle_type: "PKW",
          year: "2022",
          color: "Weiß",
          vin: "WVWZZZ1JZWW000001",
          fuel_type: "Diesel",
          seats: 5,
          registration_date: "2022-01-15T00:00:00.000Z",
          next_inspection_date: "2024-01-15T00:00:00.000Z",
          purchase_date: "2022-01-01T00:00:00.000Z",
          purchase_price: 25000.0,
          insurance_expiry: "2025-01-01T00:00:00.000Z",
          maintenance_notes: "Regelmäßige Wartung alle 15.000 km",
          image_id: "image-uuid-123456789012345678901234",
          classes: ["class-B", "class-B96"],
          driving_instructors: ["instructor-1", "instructor-2"],
          appointments: ["appointment-1"],
        };

        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should validate with minimum required fields", () => {
        expect(() => vehicleSchema.parse(baseValidVehicle)).not.toThrow();
      });

      it("should accept different license plate formats", () => {
        const licensePlates = [
          "B-FS 1234",
          "M AB 1234",
          "HH XY 9999",
          "K-A 1",
          "B-AB 1234 E", // Electric vehicle
        ];

        for (const license_plate of licensePlates) {
          const validData = { ...baseValidVehicle, license_plate };
          expect(() => vehicleSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept various transmission types", () => {
        const transmissions = ["Schaltgetriebe", "Automatik", "DSG", "Manual", "Automatic"];

        for (const transmission of transmissions) {
          const validData = { ...baseValidVehicle, transmission };
          expect(() => vehicleSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept valid 4-digit year", () => {
        const years = ["2020", "2021", "2022", "2023", "2024", "2025"];

        for (const year of years) {
          const validData = { ...baseValidVehicle, year };
          expect(() => vehicleSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept empty string for year", () => {
        const validData = { ...baseValidVehicle, year: "" };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept valid VIN format", () => {
        const validVINs = [
          "WVWZZZ1JZWW000001",
          "1HGBH41JXMN109186",
          "5YJSA1E26HF000316",
          "WDB1234567N123456",
        ];

        for (const vin of validVINs) {
          const validData = { ...baseValidVehicle, vin };
          expect(() => vehicleSchema.parse(validData)).not.toThrow();
        }
      });

      it("should accept empty string for VIN", () => {
        const validData = { ...baseValidVehicle, vin: "" };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept seats as number", () => {
        const validData = { ...baseValidVehicle, seats: 5 };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept seats as numeric string", () => {
        const validData = { ...baseValidVehicle, seats: "5" };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty string for seats", () => {
        const validData = { ...baseValidVehicle, seats: "" };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept purchase_price as number", () => {
        const validData = { ...baseValidVehicle, purchase_price: 25000.5 };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept purchase_price as numeric string", () => {
        const validData = { ...baseValidVehicle, purchase_price: "25000.50" };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty string for purchase_price", () => {
        const validData = { ...baseValidVehicle, purchase_price: "" };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept valid ISO datetime for registration_date", () => {
        const validData = { ...baseValidVehicle, registration_date: "2022-01-15T00:00:00.000Z" };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty string for registration_date", () => {
        const validData = { ...baseValidVehicle, registration_date: "" };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept empty arrays for relations", () => {
        const validData = {
          ...baseValidVehicle,
          classes: [],
          driving_instructors: [],
          appointments: [],
        };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept multiple classes", () => {
        const validData = {
          ...baseValidVehicle,
          classes: ["class-A", "class-A1", "class-A2", "class-B", "class-BE"],
        };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept multiple driving instructors", () => {
        const validData = {
          ...baseValidVehicle,
          driving_instructors: ["instructor-1", "instructor-2", "instructor-3"],
        };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length name (50 chars)", () => {
        const validData = { ...baseValidVehicle, name: "V".repeat(50) };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length license_plate (30 chars)", () => {
        const validData = { ...baseValidVehicle, license_plate: "L".repeat(30) };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });

      it("should accept maximum length maintenance_notes (5000 chars)", () => {
        const validData = { ...baseValidVehicle, maintenance_notes: "M".repeat(5000) };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input - Missing Required Fields", () => {
      it("should reject missing name", () => {
        const { name, ...invalidData } = baseValidVehicle;
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject missing license_plate", () => {
        const { license_plate, ...invalidData } = baseValidVehicle;
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty name", () => {
        const invalidData = { ...baseValidVehicle, name: "" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty license_plate", () => {
        const invalidData = { ...baseValidVehicle, license_plate: "" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Invalid Input - Field Length Validation", () => {
      it("should reject name exceeding 50 characters", () => {
        const invalidData = { ...baseValidVehicle, name: "N".repeat(51) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject license_plate exceeding 30 characters", () => {
        const invalidData = { ...baseValidVehicle, license_plate: "L".repeat(31) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject status exceeding 50 characters", () => {
        const invalidData = { ...baseValidVehicle, status: "S".repeat(51) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject transmission exceeding 50 characters", () => {
        const invalidData = { ...baseValidVehicle, transmission: "T".repeat(51) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject current_millage exceeding 10 characters", () => {
        const invalidData = { ...baseValidVehicle, current_millage: "1".repeat(11) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/10/);
      });

      it("should reject brand exceeding 50 characters", () => {
        const invalidData = { ...baseValidVehicle, brand: "B".repeat(51) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject model exceeding 50 characters", () => {
        const invalidData = { ...baseValidVehicle, model: "M".repeat(51) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/50/);
      });

      it("should reject vehicle_type exceeding 30 characters", () => {
        const invalidData = { ...baseValidVehicle, vehicle_type: "V".repeat(31) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject year exceeding 4 characters", () => {
        const invalidData = { ...baseValidVehicle, year: "20222" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject color exceeding 30 characters", () => {
        const invalidData = { ...baseValidVehicle, color: "C".repeat(31) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/30/);
      });

      it("should reject vin exceeding 17 characters", () => {
        const invalidData = { ...baseValidVehicle, vin: "W".repeat(18) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/17/);
      });

      it("should reject fuel_type exceeding 20 characters", () => {
        const invalidData = { ...baseValidVehicle, fuel_type: "F".repeat(21) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/20/);
      });

      it("should reject maintenance_notes exceeding 5000 characters", () => {
        const invalidData = { ...baseValidVehicle, maintenance_notes: "M".repeat(5001) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/5000/);
      });

      it("should reject image_id exceeding 36 characters", () => {
        const invalidData = { ...baseValidVehicle, image_id: "I".repeat(37) };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/36/);
      });
    });

    describe("Invalid Input - Format Validation", () => {
      it("should reject invalid year format (non-4-digit)", () => {
        const invalidData = { ...baseValidVehicle, year: "22" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/4-digit/);
      });

      it("should reject year with non-numeric characters", () => {
        const invalidData = { ...baseValidVehicle, year: "202A" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/4-digit/);
      });

      it("should reject invalid VIN format (wrong characters)", () => {
        const invalidData = { ...baseValidVehicle, vin: "WVWZZZ1JZWW00000I" }; // I is invalid in VIN
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/VIN/);
      });

      it("should reject invalid VIN format (wrong length)", () => {
        const invalidData = { ...baseValidVehicle, vin: "WVWZZZ1JZWW0000" }; // 15 chars
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/VIN/);
      });

      it("should reject VIN with lowercase letters", () => {
        const invalidData = { ...baseValidVehicle, vin: "wvwzzz1jzww000001" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow(/VIN/);
      });

      it("should reject invalid seats format", () => {
        const invalidData = { ...baseValidVehicle, seats: "five" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject negative seats number", () => {
        const invalidData = { ...baseValidVehicle, seats: -1 };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject zero seats", () => {
        const invalidData = { ...baseValidVehicle, seats: 0 };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject invalid purchase_price format", () => {
        const invalidData = { ...baseValidVehicle, purchase_price: "25000.999" }; // 3 decimal places
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject negative purchase_price", () => {
        const invalidData = { ...baseValidVehicle, purchase_price: -1000 };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject invalid datetime format for registration_date", () => {
        const invalidData = { ...baseValidVehicle, registration_date: "2022-01-15" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject invalid datetime format for next_inspection_date", () => {
        const invalidData = { ...baseValidVehicle, next_inspection_date: "15/01/2024" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });
    });

    describe("Edge Cases", () => {
      it("should handle empty object", () => {
        expect(() => vehicleSchema.parse({})).toThrow();
      });

      it("should handle null input", () => {
        expect(() => vehicleSchema.parse(null)).toThrow();
      });

      it("should handle undefined input", () => {
        expect(() => vehicleSchema.parse(undefined)).toThrow();
      });

      it("should reject non-array classes", () => {
        const invalidData = { ...baseValidVehicle, classes: "class-B" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-array driving_instructors", () => {
        const invalidData = { ...baseValidVehicle, driving_instructors: "instructor-1" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-array appointments", () => {
        const invalidData = { ...baseValidVehicle, appointments: "appointment-1" };
        expect(() => vehicleSchema.parse(invalidData)).toThrow();
      });

      it("should accept whitespace-only name (schema does not trim)", () => {
        const validData = { ...baseValidVehicle, name: "   " };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      });
    });
  });

  describe("updateVehicleSchema", () => {
    describe("Valid Input", () => {
      it("should validate update with id only", () => {
        const validData = { id: "vehicle-uuid-123" };
        expect(() => updateVehicleSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with name", () => {
        const validData = { id: "vehicle-uuid-123", name: "Updated Vehicle Name" };
        expect(() => updateVehicleSchema.parse(validData)).not.toThrow();
      });

      it("should validate partial update with license_plate", () => {
        const validData = { id: "vehicle-uuid-123", license_plate: "B-NEW 1234" };
        expect(() => updateVehicleSchema.parse(validData)).not.toThrow();
      });

      it("should strip deleted_at from update payload (soft-delete fields not in schema)", () => {
        const data = { id: "vehicle-uuid-123", deleted_at: "2025-02-15T10:00:00.000Z" };
        const result = updateVehicleSchema.parse(data);
        expect(result).not.toHaveProperty("deleted_at");
      });

      it("should strip archived_at from update payload (soft-delete fields not in schema)", () => {
        const data = { id: "vehicle-uuid-123", archived_at: "2025-02-15T10:00:00.000Z" };
        const result = updateVehicleSchema.parse(data);
        expect(result).not.toHaveProperty("archived_at");
      });

      it("should validate update with new mileage", () => {
        const validData = { id: "vehicle-uuid-123", current_millage: "55000" };
        expect(() => updateVehicleSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with new status", () => {
        const validData = { id: "vehicle-uuid-123", status: "in_wartung" };
        expect(() => updateVehicleSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with maintenance notes", () => {
        const validData = {
          id: "vehicle-uuid-123",
          maintenance_notes: "Ölwechsel durchgeführt am 15.01.2025",
        };
        expect(() => updateVehicleSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with new inspection date", () => {
        const validData = {
          id: "vehicle-uuid-123",
          next_inspection_date: "2026-01-15T00:00:00.000Z",
        };
        expect(() => updateVehicleSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with classes reassignment", () => {
        const validData = { id: "vehicle-uuid-123", classes: ["class-B", "class-BE", "class-B96"] };
        expect(() => updateVehicleSchema.parse(validData)).not.toThrow();
      });

      it("should validate update with instructors reassignment", () => {
        const validData = {
          id: "vehicle-uuid-123",
          driving_instructors: ["instructor-new-1", "instructor-new-2"],
        };
        expect(() => updateVehicleSchema.parse(validData)).not.toThrow();
      });

      it("should validate comprehensive update", () => {
        const validData = {
          id: "vehicle-uuid-123",
          name: "Updated Fahrschulwagen",
          status: "aktiv",
          current_millage: "60000",
          next_inspection_date: "2026-06-15T00:00:00.000Z",
          maintenance_notes: "Alle Wartungen durchgeführt",
          classes: ["class-B"],
          driving_instructors: ["instructor-1"],
        };
        expect(() => updateVehicleSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing id", () => {
        const invalidData = { name: "Updated Name" };
        expect(() => updateVehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty id", () => {
        const invalidData = { id: "", name: "Updated Name" };
        expect(() => updateVehicleSchema.parse(invalidData)).toThrow();
      });

      it("should strip invalid deleted_at from update payload", () => {
        const data = { id: "vehicle-uuid-123", deleted_at: "2025-02-15" };
        const result = updateVehicleSchema.parse(data);
        expect(result).not.toHaveProperty("deleted_at");
      });

      it("should strip invalid archived_at from update payload", () => {
        const data = { id: "vehicle-uuid-123", archived_at: "not-a-date" };
        const result = updateVehicleSchema.parse(data);
        expect(result).not.toHaveProperty("archived_at");
      });

      it("should reject name exceeding 50 characters in update", () => {
        const invalidData = { id: "vehicle-uuid-123", name: "N".repeat(51) };
        expect(() => updateVehicleSchema.parse(invalidData)).toThrow(/50/);
      });
    });
  });

  describe("deleteVehicleSchema", () => {
    describe("Valid Input", () => {
      it("should validate single id in array", () => {
        const validData = { id: ["vehicle-uuid-123"] };
        expect(() => deleteVehicleSchema.parse(validData)).not.toThrow();
      });

      it("should validate multiple ids in array", () => {
        const validData = { id: ["vehicle-uuid-1", "vehicle-uuid-2", "vehicle-uuid-3"] };
        expect(() => deleteVehicleSchema.parse(validData)).not.toThrow();
      });
    });

    describe("Invalid Input", () => {
      it("should reject missing id array", () => {
        const invalidData = {};
        expect(() => deleteVehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject empty id array", () => {
        const invalidData = { id: [] };
        expect(() => deleteVehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject non-array id", () => {
        const invalidData = { id: "vehicle-uuid-123" };
        expect(() => deleteVehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject array with empty string id", () => {
        const invalidData = { id: [""] };
        expect(() => deleteVehicleSchema.parse(invalidData)).toThrow();
      });

      it("should reject array with mixed valid and empty ids", () => {
        const invalidData = { id: ["vehicle-uuid-1", ""] };
        expect(() => deleteVehicleSchema.parse(invalidData)).toThrow();
      });
    });
  });

  describe("German Driving School Vehicle Scenarios", () => {
    const baseVehicle = {
      name: "Fahrschulwagen",
      license_plate: "B-FS 1234",
    };

    it("should validate a motorcycle (Motorrad)", () => {
      const validData = {
        ...baseVehicle,
        name: "Kawasaki Z900",
        license_plate: "B-FS 900",
        brand: "Kawasaki",
        model: "Z900",
        vehicle_type: "Motorrad",
        year: "2023",
        color: "Grün",
        transmission: "Schaltgetriebe",
        seats: 2,
        classes: ["class-A", "class-A2"],
      };
      expect(() => vehicleSchema.parse(validData)).not.toThrow();
    });

    it("should validate a car with automatic transmission (Automatik)", () => {
      const validData = {
        ...baseVehicle,
        name: "VW Golf Automatik",
        license_plate: "B-FS 197",
        brand: "Volkswagen",
        model: "Golf 8",
        vehicle_type: "PKW",
        year: "2022",
        color: "Silber",
        transmission: "Automatik",
        fuel_type: "Benzin",
        seats: 5,
        classes: ["class-B197"],
      };
      expect(() => vehicleSchema.parse(validData)).not.toThrow();
    });

    it("should validate a car with manual transmission (Schaltgetriebe)", () => {
      const validData = {
        ...baseVehicle,
        name: "VW Polo Schalter",
        license_plate: "B-FS 100",
        brand: "Volkswagen",
        model: "Polo",
        vehicle_type: "PKW",
        year: "2021",
        color: "Weiß",
        transmission: "Schaltgetriebe",
        fuel_type: "Diesel",
        seats: 5,
        classes: ["class-B"],
      };
      expect(() => vehicleSchema.parse(validData)).not.toThrow();
    });

    it("should validate an electric vehicle", () => {
      const validData = {
        ...baseVehicle,
        name: "Tesla Model 3",
        license_plate: "B-FS 1234 E",
        brand: "Tesla",
        model: "Model 3",
        vehicle_type: "PKW",
        year: "2024",
        color: "Schwarz",
        transmission: "Automatik",
        fuel_type: "Elektro",
        seats: 5,
        classes: ["class-B197"],
      };
      expect(() => vehicleSchema.parse(validData)).not.toThrow();
    });

    it("should validate a truck (LKW)", () => {
      const validData = {
        ...baseVehicle,
        name: "MAN TGX Fahrschul-LKW",
        license_plate: "B-FS 4040",
        brand: "MAN",
        model: "TGX 18.440",
        vehicle_type: "LKW",
        year: "2020",
        color: "Blau",
        transmission: "Schaltgetriebe",
        fuel_type: "Diesel",
        seats: 2,
        classes: ["class-C", "class-CE"],
      };
      expect(() => vehicleSchema.parse(validData)).not.toThrow();
    });

    it("should validate a bus (Bus)", () => {
      const validData = {
        ...baseVehicle,
        name: "Mercedes Sprinter Bus",
        license_plate: "B-FS 8080",
        brand: "Mercedes-Benz",
        model: "Sprinter 516",
        vehicle_type: "Bus",
        year: "2021",
        color: "Weiß",
        transmission: "Automatik",
        fuel_type: "Diesel",
        seats: 16,
        classes: ["class-D1"],
      };
      expect(() => vehicleSchema.parse(validData)).not.toThrow();
    });

    it("should accept German license plate formats from different regions", () => {
      const licensePlates = [
        "B-FS 1234", // Berlin
        "M-FS 5678", // München
        "HH-AB 1234", // Hamburg
        "K-XY 999", // Köln
        "F-AB 123", // Frankfurt
        "S-CD 4567", // Stuttgart
        "DD-EF 8901", // Dresden
      ];

      for (const license_plate of licensePlates) {
        const validData = { ...baseVehicle, license_plate };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      }
    });

    it("should accept German vehicle colors", () => {
      const colors = [
        "Weiß",
        "Schwarz",
        "Silber",
        "Grau",
        "Blau",
        "Rot",
        "Grün",
        "Gelb",
        "Braun",
        "Orange",
      ];

      for (const color of colors) {
        const validData = { ...baseVehicle, color };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      }
    });

    it("should accept German fuel types", () => {
      const fuelTypes = ["Benzin", "Diesel", "Elektro", "Hybrid", "LPG", "CNG"];

      for (const fuel_type of fuelTypes) {
        const validData = { ...baseVehicle, fuel_type };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      }
    });

    it("should accept German vehicle statuses", () => {
      const statuses = ["aktiv", "in_wartung", "außer_betrieb", "verkauft", "reserviert"];

      for (const status of statuses) {
        const validData = { ...baseVehicle, status };
        expect(() => vehicleSchema.parse(validData)).not.toThrow();
      }
    });
  });
});
