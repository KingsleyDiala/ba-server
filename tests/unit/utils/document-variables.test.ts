import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import type { Student, Branch, Class } from "@prisma/client";

// Mock format-date module
jest.unstable_mockModule("../../../src/utils/format-date.js", () => ({
  __esModule: true,
  formatDate: jest.fn((date: Date) => {
    const day = date.getDate().toString().padStart(2, "0");
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const year = date.getFullYear();
    return `${day}.${month}.${year}`;
  }),
}));

// Mock prismaClient for Kostenvoranschlag tests
const mockPrisma = {
  priceList: {
    findUnique: jest.fn(),
  },
  trainingHours: {
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Document Variables", () => {
  let getDataProtectionVariables: typeof import("../../../src/utils/document-variables.js").getDataProtectionVariables;
  let getConsentDeclarationVariables: typeof import("../../../src/utils/document-variables.js").getConsentDeclarationVariables;
  let getKostenvoranschlagVariables: typeof import("../../../src/utils/document-variables.js").getKostenvoranschlagVariables;

  const createMockBranch = (overrides: Partial<Branch> = {}): Branch =>
    ({
      id: "branch-1",
      name: "Fahrschule Mustermann",
      address: "Musterstraße 123",
      city: "Berlin",
      postcode: "10115",
      country: "Deutschland",
      email: "info@fahrschule.de",
      phone: "+49 30 12345678",
      is_active: true,
      owner_name: "Max Mustermann",
      ...overrides,
    }) as Branch;

  const createMockStudent = (
    overrides: Partial<Student> = {},
    branch: Branch = createMockBranch()
  ): Student & { branch: Branch } =>
    ({
      id: "student-1",
      first_name: "John",
      last_name: "Doe",
      email: "john.doe@example.com",
      telephone: "+49 170 1234567",
      address: "Teststraße 45",
      city: "München",
      postcode: "80331",
      birthday: new Date("2000-05-15"),
      place_of_birth: "Hamburg",
      guardian_name: null,
      guardian_phone: null,
      guardian_email: null,
      guardian_relationship: null,
      second_guardian_name: null,
      second_guardian_phone: null,
      second_guardian_relationship: null,
      branch,
      ...overrides,
    }) as Student & { branch: Branch };

  const createMinorStudent = (branch: Branch = createMockBranch()): Student & { branch: Branch } =>
    createMockStudent(
      {
        birthday: new Date(
          new Date().getFullYear() - 17,
          new Date().getMonth(),
          new Date().getDate()
        ), // 17 years old
        guardian_name: "Maria Doe",
        guardian_phone: "+49 170 9876543",
        guardian_email: "maria.doe@example.com",
        guardian_relationship: "Mutter",
        second_guardian_name: "Peter Doe",
        second_guardian_phone: "+49 170 5555555",
        second_guardian_relationship: "Vater",
      },
      branch
    );

  beforeAll(async () => {
    const module = await import("../../../src/utils/document-variables.js");
    getDataProtectionVariables = module.getDataProtectionVariables;
    getConsentDeclarationVariables = module.getConsentDeclarationVariables;
    getKostenvoranschlagVariables = module.getKostenvoranschlagVariables;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getDataProtectionVariables", () => {
    it("should include company information from branch", () => {
      const branch = createMockBranch();
      const student = createMockStudent({}, branch);
      const result = getDataProtectionVariables(student, "doc-123");

      expect(result.company).toEqual({
        name: "Fahrschule Mustermann",
        address: "Musterstraße 123",
        city: "Berlin",
        postcode: "10115",
        country: "Deutschland",
        email: "info@fahrschule.de",
        phone: "+49 30 12345678",
        is_active: true,
      });
    });

    it("should include branch information for backward compatibility", () => {
      const branch = createMockBranch();
      const student = createMockStudent({}, branch);
      const result = getDataProtectionVariables(student, "doc-123");

      expect(result.branch).toEqual({
        name: "Fahrschule Mustermann",
        address: "Musterstraße 123",
        city: "Berlin",
        postcode: "10115",
        email: "info@fahrschule.de",
        phone: "+49 30 12345678",
        owner_name: "Max Mustermann",
        data_protection_officer: "Max Mustermann",
        privacy_email: "info@fahrschule.de",
      });
    });

    it("should include student information", () => {
      const student = createMockStudent();
      const result = getDataProtectionVariables(student, "doc-123");

      expect(result.student.first_name).toBe("John");
      expect(result.student.last_name).toBe("Doe");
      expect(result.student.email).toBe("john.doe@example.com");
      expect(result.student.phone).toBe("+49 170 1234567");
      expect(result.student.address).toBe("Teststraße 45");
      expect(result.student.city).toBe("München");
      expect(result.student.postcode).toBe("80331");
    });

    it("should calculate is_minor correctly for adults", () => {
      const student = createMockStudent({
        birthday: new Date("2000-05-15"),
      });
      const result = getDataProtectionVariables(student, "doc-123");

      expect(result.student.is_minor).toBe(false);
    });

    it("should calculate is_minor correctly for minors", () => {
      const student = createMinorStudent();
      const result = getDataProtectionVariables(student, "doc-123");

      expect(result.student.is_minor).toBe(true);
    });

    it("should include guardian information for minors", () => {
      const student = createMinorStudent();
      const result = getDataProtectionVariables(student, "doc-123");

      expect(result.student.guardian_name).toBe("Maria Doe");
      expect(result.student.guardian_phone).toBe("+49 170 9876543");
      expect(result.student.guardian_email).toBe("maria.doe@example.com");
      expect(result.student.guardian_relationship).toBe("Mutter");
      expect(result.student.has_second_guardian).toBe(true);
      expect(result.student.second_guardian_name).toBe("Peter Doe");
    });

    it("should include document metadata", () => {
      const student = createMockStudent();
      const result = getDataProtectionVariables(student, "doc-123");

      expect(result.document.id).toBe("doc-123");
      expect(result.document.generated_date).toBeDefined();
      expect(result.document.valid_until).toBeDefined();
    });

    it("should calculate valid_until as 1 year from now", () => {
      const student = createMockStudent();
      const result = getDataProtectionVariables(student, "doc-123");

      // valid_until should be formatted date 1 year from now
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);
      const expectedDate = `${nextYear.getDate().toString().padStart(2, "0")}.${(nextYear.getMonth() + 1).toString().padStart(2, "0")}.${nextYear.getFullYear()}`;
      expect(result.document.valid_until).toBe(expectedDate);
    });

    it("should include privacy authority information", () => {
      const student = createMockStudent();
      const result = getDataProtectionVariables(student, "doc-123");

      expect(result.privacy.authority_city).toBe("Berlin");
      expect(result.privacy.authority_website).toBe("https://www.baden-wuerttemberg.datenschutz.de");
      expect(result.privacy.supervisory_authority).toContain("Landesbeauftragte");
    });

    it("should handle empty branch values gracefully", () => {
      const branch = createMockBranch({
        name: undefined as any,
        address: undefined as any,
        email: undefined as any,
      });
      const student = createMockStudent({}, branch);
      const result = getDataProtectionVariables(student, "doc-123");

      expect(result.company.name).toBe("");
      expect(result.company.address).toBe("");
      expect(result.company.email).toBe("");
    });

    it("should handle empty student values gracefully", () => {
      const student = createMockStudent({
        first_name: undefined as any,
        telephone: undefined as any,
        place_of_birth: undefined as any,
      });
      const result = getDataProtectionVariables(student, "doc-123");

      expect(result.student.first_name).toBe("");
      expect(result.student.phone).toBe("");
      expect(result.student.birth_place).toBe("");
    });
  });

  describe("getConsentDeclarationVariables", () => {
    it("should include branch information", () => {
      const branch = createMockBranch();
      const student = createMockStudent({}, branch);
      const result = getConsentDeclarationVariables(student, "doc-123");

      expect(result.branch).toEqual({
        city: "Berlin",
        name: "Fahrschule Mustermann",
        email: "info@fahrschule.de",
        phone: "+49 30 12345678",
        address: "Musterstraße 123",
        postcode: "10115",
        owner_name: "Max Mustermann",
      });
    });

    it("should include consent defaults", () => {
      const student = createMockStudent();
      const result = getConsentDeclarationVariables(student, "doc-123");

      expect(result.consent.newsletter).toBe(false);
      expect(result.consent.medical_disclosure).toBe(true);
      expect(result.consent.medication_disclosure).toBe(true);
      expect(result.consent.special_agreements).toBe("Keine besonderen Vereinbarungen.");
      expect(result.consent.valid_until).toBeDefined();
    });

    it("should include student information", () => {
      const student = createMockStudent();
      const result = getConsentDeclarationVariables(student, "doc-123");

      expect(result.student.first_name).toBe("John");
      expect(result.student.last_name).toBe("Doe");
      expect(result.student.email).toBe("john.doe@example.com");
    });

    it("should calculate is_minor correctly", () => {
      const minorStudent = createMinorStudent();
      const result = getConsentDeclarationVariables(minorStudent, "doc-123");

      expect(result.student.is_minor).toBe(true);
    });

    it("should include guardian information", () => {
      const minorStudent = createMinorStudent();
      const result = getConsentDeclarationVariables(minorStudent, "doc-123");

      expect(result.student.guardian_name).toBe("Maria Doe");
      expect(result.student.guardian_phone).toBe("+49 170 9876543");
      expect(result.student.guardian_email).toBe("maria.doe@example.com");
      expect(result.student.guardian_relationship).toBe("Mutter");
    });

    it("should include emergency contact from guardian data", () => {
      const minorStudent = createMinorStudent();
      const result = getConsentDeclarationVariables(minorStudent, "doc-123");

      expect(result.emergency.contact_name).toBe("Maria Doe");
      expect(result.emergency.relationship).toBe("Mutter");
      expect(result.emergency.contact_phone).toBe("+49 170 9876543");
    });

    it("should use student phone for emergency if no guardian phone", () => {
      const student = createMockStudent({
        guardian_name: "Parent",
        guardian_phone: null,
      });
      const result = getConsentDeclarationVariables(student, "doc-123");

      expect(result.emergency.contact_phone).toBe("+49 170 1234567");
    });

    it("should include document metadata", () => {
      const student = createMockStudent();
      const result = getConsentDeclarationVariables(student, "doc-123");

      expect(result.document.id).toBe("doc-123");
      expect(result.document.generated_date).toBeDefined();
    });

    it("should use branch name as owner fallback", () => {
      const branch = createMockBranch({
        owner_name: undefined as any,
      });
      const student = createMockStudent({}, branch);
      const result = getConsentDeclarationVariables(student, "doc-123");

      expect(result.branch.owner_name).toBe("Fahrschule Mustermann");
    });
  });

  describe("getKostenvoranschlagVariables", () => {
    const createMockClass = (): Class =>
      ({
        id: "class-1",
        name: "B",
      }) as Class;

    it("should return error when student has no class", async () => {
      const student = createMockStudent();
      const studentWithClasses = {
        ...student,
        classes: [],
      };
      const result = await getKostenvoranschlagVariables(
        studentWithClasses as Student & { branch: Branch; classes?: Class[] },
        "doc-123",
        "pricelist-1"
      );

      expect(result.error).toBe("Student hat keine Führerscheinklasse zugewiesen");
      expect(result.has_any_items).toBe(false);
    });

    it("should return error when price list not found", async () => {
      const mockClass = createMockClass();
      const student = createMockStudent();
      const studentWithClasses = {
        ...student,
        classes: [mockClass],
      };

      mockPrisma.priceList.findUnique.mockResolvedValue(null);

      const result = await getKostenvoranschlagVariables(
        studentWithClasses as Student & { branch: Branch; classes?: Class[] },
        "doc-123",
        "pricelist-1"
      );

      expect(result.error).toBe("Preisliste nicht gefunden oder nicht aktiv");
    });

    it("should return error when no prices configured for class", async () => {
      const mockClass = createMockClass();
      const student = createMockStudent();
      const studentWithClasses = {
        ...student,
        classes: [mockClass],
      };

      mockPrisma.priceList.findUnique.mockResolvedValue({
        id: "pricelist-1",
        name: "Standard 2024",
        items: [],
      });

      const result = await getKostenvoranschlagVariables(
        studentWithClasses as Student & { branch: Branch; classes?: Class[] },
        "doc-123",
        "pricelist-1"
      );

      expect(result.error).toContain("Keine Preise für Klasse B");
    });

    it("should include branch information", async () => {
      const mockClass = createMockClass();
      const branch = createMockBranch();
      const student = createMockStudent({}, branch);
      const studentWithClasses = {
        ...student,
        classes: [mockClass],
      };

      mockPrisma.priceList.findUnique.mockResolvedValue({
        id: "pricelist-1",
        name: "Standard 2024",
        items: [
          {
            id: "item-1",
            description: "Grundgebühr",
            main_class_price: 300,
            class_id: "class-1",
            entry_type: { id: "type-1", name: "Grundgebühr", category: "FEE" },
            tax_rate: { rate: 19 },
            class: { name: "B" },
          },
        ],
      });

      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await getKostenvoranschlagVariables(
        studentWithClasses as Student & { branch: Branch; classes?: Class[] },
        "doc-123",
        "pricelist-1"
      );

      expect(result.branch.name).toBe("Fahrschule Mustermann");
      expect(result.branch.address).toBe("Musterstraße 123");
      expect(result.branch.city).toBe("Berlin");
    });

    it("should include student information with license class", async () => {
      const mockClass = createMockClass();
      const student = createMockStudent();
      const studentWithClasses = {
        ...student,
        classes: [mockClass],
      };

      mockPrisma.priceList.findUnique.mockResolvedValue({
        id: "pricelist-1",
        name: "Standard 2024",
        items: [
          {
            id: "item-1",
            description: "Grundgebühr",
            main_class_price: 300,
            class_id: "class-1",
            entry_type: { id: "type-1", name: "Grundgebühr", category: "FEE" },
            tax_rate: { rate: 19 },
            class: { name: "B" },
          },
        ],
      });

      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await getKostenvoranschlagVariables(
        studentWithClasses as Student & { branch: Branch; classes?: Class[] },
        "doc-123",
        "pricelist-1"
      );

      expect(result.student.first_name).toBe("John");
      expect(result.student.last_name).toBe("Doe");
      expect(result.student.license_class).toBe("B");
    });

    it("should calculate fee items correctly", async () => {
      const mockClass = createMockClass();
      const student = createMockStudent();
      const studentWithClasses = {
        ...student,
        classes: [mockClass],
      };

      mockPrisma.priceList.findUnique.mockResolvedValue({
        id: "pricelist-1",
        name: "Standard 2024",
        items: [
          {
            id: "item-1",
            description: "Grundgebühr",
            main_class_price: 300,
            class_id: "class-1",
            entry_type: { id: "type-1", name: "Grundgebühr", category: "FEE" },
            tax_rate: { rate: 19 },
            class: { name: "B" },
          },
        ],
      });

      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await getKostenvoranschlagVariables(
        studentWithClasses as Student & { branch: Branch; classes?: Class[] },
        "doc-123",
        "pricelist-1"
      );

      expect(result.fees.has_items).toBe(true);
      expect(result.fees.items.length).toBe(1);
      expect(result.fees.items[0].description).toBe("Grundgebühr");
      expect(result.fees.items[0].quantity).toBe(1);
    });

    it("should format prices in German locale", async () => {
      const mockClass = createMockClass();
      const student = createMockStudent();
      const studentWithClasses = {
        ...student,
        classes: [mockClass],
      };

      mockPrisma.priceList.findUnique.mockResolvedValue({
        id: "pricelist-1",
        name: "Standard 2024",
        items: [
          {
            id: "item-1",
            description: "Grundgebühr",
            main_class_price: 1500.5,
            class_id: "class-1",
            entry_type: { id: "type-1", name: "Grundgebühr", category: "FEE" },
            tax_rate: { rate: 19 },
            class: { name: "B" },
          },
        ],
      });

      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await getKostenvoranschlagVariables(
        studentWithClasses as Student & { branch: Branch; classes?: Class[] },
        "doc-123",
        "pricelist-1"
      );

      // German format uses comma as decimal separator
      expect(result.fees.items[0].total).toContain(",");
    });

    it("should calculate totals correctly", async () => {
      const mockClass = createMockClass();
      const student = createMockStudent();
      const studentWithClasses = {
        ...student,
        classes: [mockClass],
      };

      mockPrisma.priceList.findUnique.mockResolvedValue({
        id: "pricelist-1",
        name: "Standard 2024",
        items: [
          {
            id: "item-1",
            description: "Grundgebühr",
            main_class_price: 300,
            class_id: "class-1",
            entry_type: { id: "type-1", name: "Grundgebühr", category: "FEE" },
            tax_rate: { rate: 19 },
            class: { name: "B" },
          },
          {
            id: "item-2",
            description: "Theorieprüfung",
            main_class_price: 50,
            class_id: "class-1",
            entry_type: { id: "type-2", name: "Theorieprüfung", category: "EXAM" },
            tax_rate: { rate: 19 },
            class: { name: "B" },
          },
        ],
      });

      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await getKostenvoranschlagVariables(
        studentWithClasses as Student & { branch: Branch; classes?: Class[] },
        "doc-123",
        "pricelist-1"
      );

      expect(result.totals.raw_total_gross).toBe(350);
      expect(result.totals.vat_rate).toBe(19);
    });

    it("should include document metadata", async () => {
      const mockClass = createMockClass();
      const student = createMockStudent();
      const studentWithClasses = {
        ...student,
        classes: [mockClass],
      };

      mockPrisma.priceList.findUnique.mockResolvedValue({
        id: "pricelist-1",
        name: "Standard 2024",
        items: [
          {
            id: "item-1",
            description: "Grundgebühr",
            main_class_price: 300,
            class_id: "class-1",
            entry_type: { id: "type-1", name: "Grundgebühr", category: "FEE" },
            tax_rate: { rate: 19 },
            class: { name: "B" },
          },
        ],
      });

      mockPrisma.trainingHours.findMany.mockResolvedValue([]);

      const result = await getKostenvoranschlagVariables(
        studentWithClasses as Student & { branch: Branch; classes?: Class[] },
        "doc-123",
        "pricelist-1"
      );

      expect(result.document.id).toBe("doc-123");
      expect(result.document.generated_date).toBeDefined();
      expect(result.priceList.name).toBe("Standard 2024");
    });

    it("should handle training hours for theory", async () => {
      const mockClass = createMockClass();
      const student = createMockStudent();
      const studentWithClasses = {
        ...student,
        classes: [mockClass],
      };

      mockPrisma.priceList.findUnique.mockResolvedValue({
        id: "pricelist-1",
        name: "Standard 2024",
        items: [
          {
            id: "item-1",
            description: "Theorieunterricht",
            main_class_price: 30,
            class_id: "class-1",
            entry_type: { id: "type-1", name: "Theorie", category: "THEORY" },
            tax_rate: { rate: 19 },
            class: { name: "B" },
          },
        ],
      });

      mockPrisma.trainingHours.findMany.mockResolvedValue([
        {
          id: "hours-1",
          type: "THEORY",
          mandatory_hours: 14,
          class_id: "class-1",
        },
      ]);

      const result = await getKostenvoranschlagVariables(
        studentWithClasses as Student & { branch: Branch; classes?: Class[] },
        "doc-123",
        "pricelist-1"
      );

      expect(result.theory.total_hours).toBe(14);
      expect(result.theory.has_items).toBe(true);
    });
  });
});
