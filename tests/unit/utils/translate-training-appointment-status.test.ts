import { describe, it, expect } from "@jest/globals";

import { translateTrainingAppointmentStatus } from "../../../src/utils/translate-training-appointment-status.js";

describe("translate-training-appointment-status", () => {
  describe("translateTrainingAppointmentStatus", () => {
    // ==========================================================================
    // German translations (default)
    // ==========================================================================
    describe("German translations", () => {
      it("should translate PLANNED to German", () => {
        expect(translateTrainingAppointmentStatus("PLANNED", "de")).toBe("Geplant");
      });

      it("should translate IN_PROGRESS to German", () => {
        expect(translateTrainingAppointmentStatus("IN_PROGRESS", "de")).toBe("Läuft");
      });

      it("should translate COMPLETED to German", () => {
        expect(translateTrainingAppointmentStatus("COMPLETED", "de")).toBe("Abgeschlossen");
      });

      it("should translate CANCELLED to German", () => {
        expect(translateTrainingAppointmentStatus("CANCELLED", "de")).toBe("Abgesagt");
      });

      it("should translate NO_SHOW to German", () => {
        expect(translateTrainingAppointmentStatus("NO_SHOW", "de")).toBe("Nicht erschienen");
      });

      it("should translate PENDING to German", () => {
        expect(translateTrainingAppointmentStatus("PENDING", "de")).toBe("Ausstehend");
      });

      it("should translate PASSED to German", () => {
        expect(translateTrainingAppointmentStatus("PASSED", "de")).toBe("Bestanden");
      });

      it("should translate FAILED to German", () => {
        expect(translateTrainingAppointmentStatus("FAILED", "de")).toBe("Nicht bestanden");
      });
    });

    // ==========================================================================
    // English translations
    // ==========================================================================
    describe("English translations", () => {
      it("should translate PLANNED to English", () => {
        expect(translateTrainingAppointmentStatus("PLANNED", "en")).toBe("Planned");
      });

      it("should translate IN_PROGRESS to English", () => {
        expect(translateTrainingAppointmentStatus("IN_PROGRESS", "en")).toBe("In Progress");
      });

      it("should translate COMPLETED to English", () => {
        expect(translateTrainingAppointmentStatus("COMPLETED", "en")).toBe("Completed");
      });

      it("should translate CANCELLED to English", () => {
        expect(translateTrainingAppointmentStatus("CANCELLED", "en")).toBe("Cancelled");
      });

      it("should translate NO_SHOW to English", () => {
        expect(translateTrainingAppointmentStatus("NO_SHOW", "en")).toBe("No Show");
      });

      it("should translate PENDING to English", () => {
        expect(translateTrainingAppointmentStatus("PENDING", "en")).toBe("Pending");
      });

      it("should translate PASSED to English", () => {
        expect(translateTrainingAppointmentStatus("PASSED", "en")).toBe("Passed");
      });

      it("should translate FAILED to English", () => {
        expect(translateTrainingAppointmentStatus("FAILED", "en")).toBe("Failed");
      });
    });

    // ==========================================================================
    // Default behavior
    // ==========================================================================
    describe("default behavior", () => {
      it("should default to German when no language specified", () => {
        expect(translateTrainingAppointmentStatus("PLANNED")).toBe("Geplant");
        expect(translateTrainingAppointmentStatus("COMPLETED")).toBe("Abgeschlossen");
        expect(translateTrainingAppointmentStatus("CANCELLED")).toBe("Abgesagt");
      });
    });

    // ==========================================================================
    // All statuses coverage
    // ==========================================================================
    describe("all statuses", () => {
      const allStatuses = [
        "PLANNED",
        "IN_PROGRESS",
        "COMPLETED",
        "CANCELLED",
        "NO_SHOW",
        "PENDING",
        "PASSED",
        "FAILED",
      ] as const;

      it("should have German translations for all statuses", () => {
        allStatuses.forEach(status => {
          const translation = translateTrainingAppointmentStatus(status, "de");
          expect(translation).toBeTruthy();
          expect(translation).not.toBe(status); // Should not return the raw enum value
        });
      });

      it("should have English translations for all statuses", () => {
        allStatuses.forEach(status => {
          const translation = translateTrainingAppointmentStatus(status, "en");
          expect(translation).toBeTruthy();
          expect(translation).not.toBe(status); // Should not return the raw enum value
        });
      });
    });
  });
});
