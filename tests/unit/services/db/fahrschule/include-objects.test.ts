import { describe, it, expect } from "@jest/globals";

import {
  studentInclude,
  benefactorInclude,
  trainingAppointmentInclude,
  contactInclude,
  contactListInclude,
  contactTagInclude,
} from "../../../../../src/services/db/fahrschule/include-objects.js";

describe("include-objects", () => {
  // ==========================================================================
  // studentInclude tests
  // ==========================================================================
  describe("studentInclude", () => {
    it("should include tuvs", () => {
      expect(studentInclude.tuvs).toBe(true);
    });

    it("should include payment_methods", () => {
      expect(studentInclude.payment_methods).toBe(true);
    });

    it("should include benefactors with correct structure", () => {
      expect(studentInclude.benefactors).toBeDefined();
      expect(studentInclude.benefactors).toHaveProperty("where");
      expect(studentInclude.benefactors).toHaveProperty("include");
      expect((studentInclude.benefactors as { where: { deleted_at: null } }).where.deleted_at).toBeNull();
    });

    it("should include benefactors with nested includes", () => {
      const benefactorsInclude = studentInclude.benefactors as {
        include: { branches: boolean; payment_methods: boolean; credit_transactions: boolean };
      };
      expect(benefactorsInclude.include.branches).toBe(true);
      expect(benefactorsInclude.include.payment_methods).toBe(true);
      expect(benefactorsInclude.include.credit_transactions).toBe(true);
    });

    it("should include driving_instructors with image and ordering", () => {
      expect(studentInclude.driving_instructors).toBeDefined();
      const instructorsInclude = studentInclude.driving_instructors as {
        include: { image: boolean };
        orderBy: { first_name: string };
      };
      expect(instructorsInclude.include.image).toBe(true);
      expect(instructorsInclude.orderBy.first_name).toBe("asc");
    });

    it("should include classes", () => {
      expect(studentInclude.classes).toBe(true);
    });

    it("should include courses with soft delete filter and ordering", () => {
      expect(studentInclude.courses).toBeDefined();
      const coursesInclude = studentInclude.courses as {
        where: { deleted_at: null };
        orderBy: { start_date: string };
      };
      expect(coursesInclude.where.deleted_at).toBeNull();
      expect(coursesInclude.orderBy.start_date).toBe("desc");
    });

    it("should include invoices with soft delete filter and ordering", () => {
      expect(studentInclude.invoices).toBeDefined();
      const invoicesInclude = studentInclude.invoices as {
        where: { deleted_at: null };
        orderBy: { created_at: string };
      };
      expect(invoicesInclude.where.deleted_at).toBeNull();
      expect(invoicesInclude.orderBy.created_at).toBe("desc");
    });

    it("should include tests with soft delete filter and ordering", () => {
      expect(studentInclude.tests).toBeDefined();
      const testsInclude = studentInclude.tests as {
        where: { deleted_at: null };
        orderBy: { date: string };
      };
      expect(testsInclude.where.deleted_at).toBeNull();
      expect(testsInclude.orderBy.date).toBe("desc");
    });

    it("should include credit_transactions with related entities", () => {
      expect(studentInclude.credit_transactions).toBeDefined();
      const creditTxInclude = studentInclude.credit_transactions as {
        where: { deleted_at: null };
        include: object;
        orderBy: { created_at: string };
      };
      expect(creditTxInclude.where.deleted_at).toBeNull();
      expect(creditTxInclude.include).toHaveProperty("student");
      expect(creditTxInclude.include).toHaveProperty("invoice");
      expect(creditTxInclude.include).toHaveProperty("other_CreditTransaction");
      expect(creditTxInclude.include).toHaveProperty("CreditTransaction");
      expect(creditTxInclude.orderBy.created_at).toBe("desc");
    });

    it("should include trainings_progress with soft delete filter", () => {
      expect(studentInclude.trainings_progress).toBeDefined();
      const progressInclude = studentInclude.trainings_progress as {
        where: { deleted_at: null };
        orderBy: { created_at: string };
      };
      expect(progressInclude.where.deleted_at).toBeNull();
      expect(progressInclude.orderBy.created_at).toBe("desc");
    });

    it("should include appointments with full relations", () => {
      expect(studentInclude.appointments).toBeDefined();
      const appointmentsInclude = studentInclude.appointments as {
        where: { deleted_at: null };
        include: object;
        orderBy: { start: string };
      };
      expect(appointmentsInclude.where.deleted_at).toBeNull();
      expect(appointmentsInclude.include).toHaveProperty("student");
      expect(appointmentsInclude.include).toHaveProperty("product");
      expect(appointmentsInclude.include).toHaveProperty("test_info");
      expect(appointmentsInclude.include).toHaveProperty("instructor");
      expect(appointmentsInclude.include).toHaveProperty("class");
      expect(appointmentsInclude.include).toHaveProperty("vehicle");
      expect(appointmentsInclude.orderBy.start).toBe("desc");
    });

    it("should include compliance_documents with file and verifier", () => {
      expect(studentInclude.compliance_documents).toBeDefined();
      const complianceInclude = studentInclude.compliance_documents as {
        where: { deleted_at: null };
        include: { file: boolean; verifier: { select: object } };
        orderBy: { created_at: string };
      };
      expect(complianceInclude.where.deleted_at).toBeNull();
      expect(complianceInclude.include.file).toBe(true);
      expect(complianceInclude.include.verifier.select).toHaveProperty("id");
      expect(complianceInclude.include.verifier.select).toHaveProperty("email");
      expect(complianceInclude.orderBy.created_at).toBe("desc");
    });

    it("should include branch", () => {
      expect(studentInclude.branch).toBe(true);
    });

    it("should include image", () => {
      expect(studentInclude.image).toBe(true);
    });
  });

  // ==========================================================================
  // benefactorInclude tests
  // ==========================================================================
  describe("benefactorInclude", () => {
    it("should include branches", () => {
      expect(benefactorInclude.branches).toBe(true);
    });

    it("should include students with studentInclude", () => {
      expect(benefactorInclude.students).toBeDefined();
      const studentsInclude = benefactorInclude.students as {
        where: { deleted_at: null };
        include: typeof studentInclude;
      };
      expect(studentsInclude.where.deleted_at).toBeNull();
      expect(studentsInclude.include).toBe(studentInclude);
    });

    it("should include payment_methods", () => {
      expect(benefactorInclude.payment_methods).toBe(true);
    });

    it("should include credit_transactions with invoice and student", () => {
      expect(benefactorInclude.credit_transactions).toBeDefined();
      const creditTxInclude = benefactorInclude.credit_transactions as {
        where: { deleted_at: null };
        include: { invoice: boolean; student: boolean };
        orderBy: { created_at: string };
      };
      expect(creditTxInclude.where.deleted_at).toBeNull();
      expect(creditTxInclude.include.invoice).toBe(true);
      expect(creditTxInclude.include.student).toBe(true);
      expect(creditTxInclude.orderBy.created_at).toBe("desc");
    });
  });

  // ==========================================================================
  // trainingAppointmentInclude tests
  // ==========================================================================
  describe("trainingAppointmentInclude", () => {
    it("should include test_info", () => {
      expect(trainingAppointmentInclude.test_info).toBe(true);
    });

    it("should include instructor", () => {
      expect(trainingAppointmentInclude.instructor).toBe(true);
    });

    it("should include student", () => {
      expect(trainingAppointmentInclude.student).toBe(true);
    });

    it("should include class", () => {
      expect(trainingAppointmentInclude.class).toBe(true);
    });

    it("should include product", () => {
      expect(trainingAppointmentInclude.product).toBe(true);
    });

    it("should include vehicle", () => {
      expect(trainingAppointmentInclude.vehicle).toBe(true);
    });
  });

  // ==========================================================================
  // contactInclude tests
  // ==========================================================================
  describe("contactInclude", () => {
    it("should include branch", () => {
      expect(contactInclude.branch).toBe(true);
    });

    it("should include emails with soft delete filter and ordering", () => {
      expect(contactInclude.emails).toBeDefined();
      const emailsInclude = contactInclude.emails as {
        where: { deleted_at: null };
        orderBy: { is_primary: string; created_at: string }[];
      };
      expect(emailsInclude.where.deleted_at).toBeNull();
      expect(emailsInclude.orderBy).toEqual([{ is_primary: "desc" }, { created_at: "asc" }]);
    });

    it("should include phones with soft delete filter and ordering", () => {
      expect(contactInclude.phones).toBeDefined();
      const phonesInclude = contactInclude.phones as {
        where: { deleted_at: null };
        orderBy: { is_primary: string; created_at: string }[];
      };
      expect(phonesInclude.where.deleted_at).toBeNull();
      expect(phonesInclude.orderBy).toEqual([{ is_primary: "desc" }, { created_at: "asc" }]);
    });

    it("should include tags with nested tag", () => {
      expect(contactInclude.tags).toBeDefined();
      const tagsInclude = contactInclude.tags as { include: { tag: boolean } };
      expect(tagsInclude.include.tag).toBe(true);
    });

    it("should include entity_links with soft delete filter", () => {
      expect(contactInclude.entity_links).toBeDefined();
      const entityLinksInclude = contactInclude.entity_links as {
        where: { deleted_at: null };
      };
      expect(entityLinksInclude.where.deleted_at).toBeNull();
    });

    it("should include guardian_of", () => {
      expect(contactInclude.guardian_of).toBe(true);
    });
  });

  // ==========================================================================
  // contactListInclude tests
  // ==========================================================================
  describe("contactListInclude", () => {
    it("should include only primary email with limit 1", () => {
      expect(contactListInclude.emails).toBeDefined();
      const emailsInclude = contactListInclude.emails as {
        where: { deleted_at: null; is_primary: boolean };
        take: number;
      };
      expect(emailsInclude.where.deleted_at).toBeNull();
      expect(emailsInclude.where.is_primary).toBe(true);
      expect(emailsInclude.take).toBe(1);
    });

    it("should include only primary phone with limit 1", () => {
      expect(contactListInclude.phones).toBeDefined();
      const phonesInclude = contactListInclude.phones as {
        where: { deleted_at: null; is_primary: boolean };
        take: number;
      };
      expect(phonesInclude.where.deleted_at).toBeNull();
      expect(phonesInclude.where.is_primary).toBe(true);
      expect(phonesInclude.take).toBe(1);
    });

    it("should include tags with nested tag", () => {
      expect(contactListInclude.tags).toBeDefined();
      const tagsInclude = contactListInclude.tags as { include: { tag: boolean } };
      expect(tagsInclude.include.tag).toBe(true);
    });
  });

  // ==========================================================================
  // contactTagInclude tests
  // ==========================================================================
  describe("contactTagInclude", () => {
    it("should include branch", () => {
      expect(contactTagInclude.branch).toBe(true);
    });

    it("should include contacts with contact select", () => {
      expect(contactTagInclude.contacts).toBeDefined();
      const contactsInclude = contactTagInclude.contacts as {
        include: {
          contact: {
            select: {
              id: boolean;
              first_name: boolean;
              last_name: boolean;
              avatar_url: boolean;
            };
          };
        };
      };
      expect(contactsInclude.include.contact.select.id).toBe(true);
      expect(contactsInclude.include.contact.select.first_name).toBe(true);
      expect(contactsInclude.include.contact.select.last_name).toBe(true);
      expect(contactsInclude.include.contact.select.avatar_url).toBe(true);
    });
  });

  // ==========================================================================
  // General structure tests
  // ==========================================================================
  describe("general structure", () => {
    it("all includes should be valid Prisma include objects", () => {
      // Type check - these should be valid Prisma include objects
      expect(typeof studentInclude).toBe("object");
      expect(typeof benefactorInclude).toBe("object");
      expect(typeof trainingAppointmentInclude).toBe("object");
      expect(typeof contactInclude).toBe("object");
      expect(typeof contactListInclude).toBe("object");
      expect(typeof contactTagInclude).toBe("object");
    });

    it("all soft delete filters should use deleted_at: null", () => {
      // Check common pattern for soft delete filtering
      const checkDeletedAtFilter = (obj: unknown): boolean => {
        if (obj === null || typeof obj !== "object") return true;

        for (const [key, value] of Object.entries(obj)) {
          if (key === "where" && value !== null && typeof value === "object") {
            const whereClause = value as Record<string, unknown>;
            if ("deleted_at" in whereClause && whereClause.deleted_at !== null) {
              return false;
            }
          }
          if (!checkDeletedAtFilter(value)) return false;
        }
        return true;
      };

      expect(checkDeletedAtFilter(studentInclude)).toBe(true);
      expect(checkDeletedAtFilter(benefactorInclude)).toBe(true);
      expect(checkDeletedAtFilter(contactInclude)).toBe(true);
    });
  });
});
