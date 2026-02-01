import { describe, it, expect } from "@jest/globals";

import {
  localizeComplianceDocumentType,
  localizeComplianceDocumentTypes,
  localizeTrainingHoursType,
  localizeTrainingHoursTypes,
  localizeDocumentType,
  localizeDocumentTypes,
  normalizeLanguage,
} from "../../../src/utils/enum-localization.js";

describe("enum-localization", () => {
  // ==========================================================================
  // localizeComplianceDocumentType tests
  // ==========================================================================
  describe("localizeComplianceDocumentType", () => {
    describe("English translations", () => {
      it("should translate FIRST_AID to English", () => {
        expect(localizeComplianceDocumentType("FIRST_AID", "en")).toBe("First Aid Course");
      });

      it("should translate EYE_TEST_GROUP1 to English", () => {
        expect(localizeComplianceDocumentType("EYE_TEST_GROUP1", "en")).toBe("Eye Test (Group 1)");
      });

      it("should translate EYE_TEST_GROUP2 to English", () => {
        expect(localizeComplianceDocumentType("EYE_TEST_GROUP2", "en")).toBe("Eye Test (Group 2)");
      });

      it("should translate MEDICAL_EXAM to English", () => {
        expect(localizeComplianceDocumentType("MEDICAL_EXAM", "en")).toBe("Medical Examination");
      });

      it("should translate BIOMETRIC_PHOTO to English", () => {
        expect(localizeComplianceDocumentType("BIOMETRIC_PHOTO", "en")).toBe("Biometric Photo");
      });
    });

    describe("German translations", () => {
      it("should translate FIRST_AID to German", () => {
        expect(localizeComplianceDocumentType("FIRST_AID", "de")).toBe("Erste-Hilfe-Kurs");
      });

      it("should translate EYE_TEST_GROUP1 to German", () => {
        expect(localizeComplianceDocumentType("EYE_TEST_GROUP1", "de")).toBe("Sehtest (Gruppe 1)");
      });

      it("should translate EYE_TEST_GROUP2 to German", () => {
        expect(localizeComplianceDocumentType("EYE_TEST_GROUP2", "de")).toBe("Sehtest (Gruppe 2)");
      });

      it("should translate MEDICAL_EXAM to German", () => {
        expect(localizeComplianceDocumentType("MEDICAL_EXAM", "de")).toBe("Ärztliche Untersuchung");
      });

      it("should translate BIOMETRIC_PHOTO to German", () => {
        expect(localizeComplianceDocumentType("BIOMETRIC_PHOTO", "de")).toBe(
          "Biometrisches Passbild"
        );
      });
    });

    describe("default behavior", () => {
      it("should default to English when no language specified", () => {
        expect(localizeComplianceDocumentType("FIRST_AID")).toBe("First Aid Course");
      });
    });
  });

  // ==========================================================================
  // localizeComplianceDocumentTypes tests
  // ==========================================================================
  describe("localizeComplianceDocumentTypes", () => {
    it("should translate array of compliance document types to English", () => {
      const types = ["FIRST_AID", "MEDICAL_EXAM"] as const;
      const result = localizeComplianceDocumentTypes([...types], "en");

      expect(result).toEqual(["First Aid Course", "Medical Examination"]);
    });

    it("should translate array of compliance document types to German", () => {
      const types = ["FIRST_AID", "BIOMETRIC_PHOTO"] as const;
      const result = localizeComplianceDocumentTypes([...types], "de");

      expect(result).toEqual(["Erste-Hilfe-Kurs", "Biometrisches Passbild"]);
    });

    it("should handle empty array", () => {
      const result = localizeComplianceDocumentTypes([], "en");
      expect(result).toEqual([]);
    });

    it("should handle all compliance document types", () => {
      const types = [
        "FIRST_AID",
        "EYE_TEST_GROUP1",
        "EYE_TEST_GROUP2",
        "MEDICAL_EXAM",
        "BIOMETRIC_PHOTO",
      ] as const;
      const result = localizeComplianceDocumentTypes([...types], "en");

      expect(result).toHaveLength(5);
      expect(result).toContain("First Aid Course");
      expect(result).toContain("Eye Test (Group 1)");
      expect(result).toContain("Eye Test (Group 2)");
      expect(result).toContain("Medical Examination");
      expect(result).toContain("Biometric Photo");
    });
  });

  // ==========================================================================
  // localizeTrainingHoursType tests
  // ==========================================================================
  describe("localizeTrainingHoursType", () => {
    describe("English translations", () => {
      it("should translate THEORY to English", () => {
        expect(localizeTrainingHoursType("THEORY", "en")).toBe("Theory");
      });

      it("should translate PRACTICAL to English", () => {
        expect(localizeTrainingHoursType("PRACTICAL", "en")).toBe("Practical Driving");
      });

      it("should translate SIMULATOR to English", () => {
        expect(localizeTrainingHoursType("SIMULATOR", "en")).toBe("Simulator");
      });

      it("should translate SPECIAL_HIGHWAY to English", () => {
        expect(localizeTrainingHoursType("SPECIAL_HIGHWAY", "en")).toBe("Highway Special Drive");
      });

      it("should translate SPECIAL_RURAL to English", () => {
        expect(localizeTrainingHoursType("SPECIAL_RURAL", "en")).toBe("Cross-Country Special Drive");
      });

      it("should translate SPECIAL_NIGHT to English", () => {
        expect(localizeTrainingHoursType("SPECIAL_NIGHT", "en")).toBe("Night Special Drive");
      });

      it("should translate EXAM_DRIVE to English", () => {
        expect(localizeTrainingHoursType("EXAM_DRIVE", "en")).toBe("Exam Drive");
      });

      it("should translate MISSED_LESSON to English", () => {
        expect(localizeTrainingHoursType("MISSED_LESSON", "en")).toBe("Missed Lesson");
      });

      it("should translate OTHER to English", () => {
        expect(localizeTrainingHoursType("OTHER", "en")).toBe("Other");
      });
    });

    describe("German translations", () => {
      it("should translate THEORY to German", () => {
        expect(localizeTrainingHoursType("THEORY", "de")).toBe("Theorie");
      });

      it("should translate PRACTICAL to German", () => {
        expect(localizeTrainingHoursType("PRACTICAL", "de")).toBe("Übungsfahrt");
      });

      it("should translate SIMULATOR to German", () => {
        expect(localizeTrainingHoursType("SIMULATOR", "de")).toBe("Simulatorstunde");
      });

      it("should translate SPECIAL_HIGHWAY to German", () => {
        expect(localizeTrainingHoursType("SPECIAL_HIGHWAY", "de")).toBe("Autobahnfahrt");
      });

      it("should translate SPECIAL_RURAL to German", () => {
        expect(localizeTrainingHoursType("SPECIAL_RURAL", "de")).toBe("Überlandfahrt");
      });

      it("should translate SPECIAL_NIGHT to German", () => {
        expect(localizeTrainingHoursType("SPECIAL_NIGHT", "de")).toBe("Nachtfahrt");
      });

      it("should translate EXAM_DRIVE to German", () => {
        expect(localizeTrainingHoursType("EXAM_DRIVE", "de")).toBe("Prüfungsfahrt");
      });

      it("should translate MISSED_LESSON to German", () => {
        expect(localizeTrainingHoursType("MISSED_LESSON", "de")).toBe("Fehlstunde");
      });

      it("should translate OTHER to German", () => {
        expect(localizeTrainingHoursType("OTHER", "de")).toBe("Sonstige");
      });
    });

    describe("default behavior", () => {
      it("should default to English when no language specified", () => {
        expect(localizeTrainingHoursType("THEORY")).toBe("Theory");
      });
    });
  });

  // ==========================================================================
  // localizeTrainingHoursTypes tests
  // ==========================================================================
  describe("localizeTrainingHoursTypes", () => {
    it("should translate array of training hours types to English", () => {
      const types = ["THEORY", "PRACTICAL", "SIMULATOR"] as const;
      const result = localizeTrainingHoursTypes([...types], "en");

      expect(result).toEqual(["Theory", "Practical Driving", "Simulator"]);
    });

    it("should translate array of training hours types to German", () => {
      const types = ["THEORY", "SPECIAL_HIGHWAY", "SPECIAL_NIGHT"] as const;
      const result = localizeTrainingHoursTypes([...types], "de");

      expect(result).toEqual(["Theorie", "Autobahnfahrt", "Nachtfahrt"]);
    });

    it("should handle empty array", () => {
      const result = localizeTrainingHoursTypes([], "en");
      expect(result).toEqual([]);
    });
  });

  // ==========================================================================
  // localizeDocumentType tests
  // ==========================================================================
  describe("localizeDocumentType", () => {
    describe("English translations", () => {
      it("should translate TRAINING_CONTRACT to English", () => {
        expect(localizeDocumentType("TRAINING_CONTRACT", "en")).toBe("Training Contract");
      });

      it("should translate TERMS_AND_CONDITIONS to English", () => {
        expect(localizeDocumentType("TERMS_AND_CONDITIONS", "en")).toBe("Terms and Conditions");
      });

      it("should translate TRAINING_CERTIFICATE to English", () => {
        expect(localizeDocumentType("TRAINING_CERTIFICATE", "en")).toBe("Training Certificate");
      });

      it("should translate EXAM_APPLICATION to English", () => {
        expect(localizeDocumentType("EXAM_APPLICATION", "en")).toBe("Exam Application");
      });

      it("should translate DATA_PROTECTION to English", () => {
        expect(localizeDocumentType("DATA_PROTECTION", "en")).toBe("Data Protection");
      });

      it("should translate CONSENT_FORM to English", () => {
        expect(localizeDocumentType("CONSENT_FORM", "en")).toBe("Consent Form");
      });

      it("should translate COST_ESTIMATE to English", () => {
        expect(localizeDocumentType("COST_ESTIMATE", "en")).toBe("Cost Estimate");
      });

      it("should translate INVOICE to English", () => {
        expect(localizeDocumentType("INVOICE", "en")).toBe("Invoice");
      });

      it("should translate CERTIFICATE to English", () => {
        expect(localizeDocumentType("CERTIFICATE", "en")).toBe("Certificate");
      });

      it("should translate OTHER to English", () => {
        expect(localizeDocumentType("OTHER", "en")).toBe("Other");
      });
    });

    describe("German translations", () => {
      it("should translate TRAINING_CONTRACT to German", () => {
        expect(localizeDocumentType("TRAINING_CONTRACT", "de")).toBe("Ausbildungsvertrag");
      });

      it("should translate TERMS_AND_CONDITIONS to German", () => {
        expect(localizeDocumentType("TERMS_AND_CONDITIONS", "de")).toBe("AGB");
      });

      it("should translate TRAINING_CERTIFICATE to German", () => {
        expect(localizeDocumentType("TRAINING_CERTIFICATE", "de")).toBe("Ausbildungsbescheinigung");
      });

      it("should translate EXAM_APPLICATION to German", () => {
        expect(localizeDocumentType("EXAM_APPLICATION", "de")).toBe("Prüfungsantrag");
      });

      it("should translate DATA_PROTECTION to German", () => {
        expect(localizeDocumentType("DATA_PROTECTION", "de")).toBe("Datenschutzerklärung");
      });

      it("should translate COST_ESTIMATE to German", () => {
        expect(localizeDocumentType("COST_ESTIMATE", "de")).toBe("Kostenvoranschlag");
      });

      it("should translate INVOICE to German", () => {
        expect(localizeDocumentType("INVOICE", "de")).toBe("Rechnung");
      });

      it("should translate OTHER to German", () => {
        expect(localizeDocumentType("OTHER", "de")).toBe("Sonstige");
      });
    });

    describe("default behavior", () => {
      it("should default to English when no language specified", () => {
        expect(localizeDocumentType("INVOICE")).toBe("Invoice");
      });
    });
  });

  // ==========================================================================
  // localizeDocumentTypes tests
  // ==========================================================================
  describe("localizeDocumentTypes", () => {
    it("should translate array of document types to English", () => {
      const types = ["TRAINING_CONTRACT", "INVOICE", "CERTIFICATE"] as const;
      const result = localizeDocumentTypes([...types], "en");

      expect(result).toEqual(["Training Contract", "Invoice", "Certificate"]);
    });

    it("should translate array of document types to German", () => {
      const types = ["TRAINING_CONTRACT", "INVOICE"] as const;
      const result = localizeDocumentTypes([...types], "de");

      expect(result).toEqual(["Ausbildungsvertrag", "Rechnung"]);
    });

    it("should handle empty array", () => {
      const result = localizeDocumentTypes([], "en");
      expect(result).toEqual([]);
    });
  });

  // ==========================================================================
  // normalizeLanguage tests
  // ==========================================================================
  describe("normalizeLanguage", () => {
    it('should return "de" for German language codes', () => {
      expect(normalizeLanguage("de")).toBe("de");
      expect(normalizeLanguage("de-DE")).toBe("de");
      expect(normalizeLanguage("de-AT")).toBe("de");
      expect(normalizeLanguage("DE")).toBe("de");
    });

    it('should return "en" for English language codes', () => {
      expect(normalizeLanguage("en")).toBe("en");
      expect(normalizeLanguage("en-US")).toBe("en");
      expect(normalizeLanguage("en-GB")).toBe("en");
      expect(normalizeLanguage("EN")).toBe("en");
    });

    it('should return "en" for unsupported languages', () => {
      expect(normalizeLanguage("fr")).toBe("en");
      expect(normalizeLanguage("es")).toBe("en");
      expect(normalizeLanguage("it")).toBe("en");
      expect(normalizeLanguage("xx")).toBe("en");
    });

    it('should return "en" for undefined or empty input', () => {
      expect(normalizeLanguage(undefined)).toBe("en");
      expect(normalizeLanguage("")).toBe("en");
    });

    it("should handle region codes by extracting base language", () => {
      expect(normalizeLanguage("de-CH")).toBe("de");
      expect(normalizeLanguage("en-AU")).toBe("en");
      expect(normalizeLanguage("fr-FR")).toBe("en"); // French falls back to en
    });
  });
});
