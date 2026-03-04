/**
 * Entity Contacts Seed Script
 *
 * This script creates Contact records for all existing Students, DrivingInstructors,
 * and Benefactors that don't already have linked contacts.
 *
 * Run with: npx ts-node src/scripts/seed-entity-contacts.ts
 *
 * This script:
 * 1. Queries all existing entities without contacts
 * 2. Creates Contact records with appropriate field mappings
 * 3. Creates ContactEmail and ContactPhone records
 * 4. Creates ContactEntityLink to connect contacts to their source entities
 */

import {
  PrismaClient,
  ContactEntityType,
  ContactEmailLabel,
  ContactPhoneLabel,
} from "@prisma/client";

const prisma = new PrismaClient();

interface ContactCreationResult {
  entityType: string;
  entityId: string;
  entityName: string;
  contactId: string;
  status: "created" | "skipped" | "error";
  error?: string;
}

/**
 * Parse a birthday string to Date object
 * Handles various formats: "DD.MM.YYYY", "YYYY-MM-DD", etc.
 */
function parseBirthday(birthday: string | null | undefined): Date | null {
  if (!birthday) {
    return null;
  }

  try {
    // Try DD.MM.YYYY format (German)
    const germanMatch = birthday.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (germanMatch) {
      const [, day, month, year] = germanMatch;
      return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    }

    // Try YYYY-MM-DD format
    const isoMatch = birthday.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoMatch) {
      const [, year, month, day] = isoMatch;
      return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    }

    // Try Date constructor as fallback
    const parsed = new Date(birthday);
    if (!isNaN(parsed.getTime())) {
      return parsed;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Parse contact person name into first and last name
 */
function parseContactPerson(contactPerson: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  if (!contactPerson) {
    return { firstName: "", lastName: "" };
  }

  const parts = contactPerson.trim().split(/\s+/);
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: "" };
  }

  // Take first part as first name, rest as last name
  const [firstName, ...rest] = parts;
  return { firstName, lastName: rest.join(" ") };
}

async function seedStudentContacts(): Promise<ContactCreationResult[]> {
  console.log("\n📚 Processing Students...");
  const results: ContactCreationResult[] = [];

  // Get all students that don't have a contact linked
  const students = await prisma.student.findMany({
    where: {
      deleted_at: null,
    },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      email: true,
      telephone: true,
      address: true,
      city: true,
      postcode: true,
      country: true,
      birthday: true,
      branch_id: true,
    },
  });

  console.log(`  Found ${students.length} students`);

  // Get existing links
  const existingLinks = await prisma.contactEntityLink.findMany({
    where: {
      entity_type: ContactEntityType.STUDENT,
      deleted_at: null,
    },
    select: { entity_id: true },
  });

  const linkedEntityIds = new Set(existingLinks.map(l => l.entity_id));
  const studentsWithoutContacts = students.filter(s => !linkedEntityIds.has(s.id));

  console.log(`  ${studentsWithoutContacts.length} students need contacts`);

  for (const student of studentsWithoutContacts) {
    try {
      const contact = await prisma.contact.create({
        data: {
          first_name: student.first_name,
          last_name: student.last_name,
          street: student.address || null,
          city: student.city || null,
          postal_code: student.postcode || null,
          country: student.country || null,
          birthday: parseBirthday(student.birthday),
          branch_id: student.branch_id || null,
          is_favorite: false,
          emails: student.email
            ? {
                create: {
                  email: student.email,
                  label: ContactEmailLabel.PRIMARY,
                  is_primary: true,
                },
              }
            : undefined,
          phones: student.telephone
            ? {
                create: {
                  phone: student.telephone,
                  label: ContactPhoneLabel.MOBILE,
                  is_primary: true,
                },
              }
            : undefined,
          entity_links: {
            create: {
              entity_type: ContactEntityType.STUDENT,
              entity_id: student.id,
            },
          },
        },
      });

      results.push({
        entityType: "Student",
        entityId: student.id,
        entityName: `${student.first_name} ${student.last_name}`,
        contactId: contact.id,
        status: "created",
      });
    } catch (error) {
      results.push({
        entityType: "Student",
        entityId: student.id,
        entityName: `${student.first_name} ${student.last_name}`,
        contactId: "",
        status: "error",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return results;
}

async function seedInstructorContacts(): Promise<ContactCreationResult[]> {
  console.log("\n👨‍🏫 Processing Instructors...");
  const results: ContactCreationResult[] = [];

  const instructors = await prisma.drivingInstructor.findMany({
    where: {
      deleted_at: null,
    },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      email: true,
      telephone: true,
      address: true,
      city: true,
      postcode: true,
      country: true,
      birthday: true,
      branches: { select: { id: true } },
    },
  });

  console.log(`  Found ${instructors.length} instructors`);

  const existingLinks = await prisma.contactEntityLink.findMany({
    where: {
      entity_type: ContactEntityType.INSTRUCTOR,
      deleted_at: null,
    },
    select: { entity_id: true },
  });

  const linkedEntityIds = new Set(existingLinks.map(l => l.entity_id));
  const instructorsWithoutContacts = instructors.filter(i => !linkedEntityIds.has(i.id));

  console.log(`  ${instructorsWithoutContacts.length} instructors need contacts`);

  for (const instructor of instructorsWithoutContacts) {
    try {
      const contact = await prisma.contact.create({
        data: {
          first_name: instructor.first_name,
          last_name: instructor.last_name,
          street: instructor.address || null,
          city: instructor.city || null,
          postal_code: instructor.postcode || null,
          country: instructor.country || null,
          birthday: parseBirthday(instructor.birthday),
          branch_id: instructor.branches?.[0]?.id || null,
          is_favorite: false,
          emails: instructor.email
            ? {
                create: {
                  email: instructor.email,
                  label: ContactEmailLabel.PRIMARY,
                  is_primary: true,
                },
              }
            : undefined,
          phones: instructor.telephone
            ? {
                create: {
                  phone: instructor.telephone,
                  label: ContactPhoneLabel.MOBILE,
                  is_primary: true,
                },
              }
            : undefined,
          entity_links: {
            create: {
              entity_type: ContactEntityType.INSTRUCTOR,
              entity_id: instructor.id,
            },
          },
        },
      });

      results.push({
        entityType: "Instructor",
        entityId: instructor.id,
        entityName: `${instructor.first_name} ${instructor.last_name}`,
        contactId: contact.id,
        status: "created",
      });
    } catch (error) {
      results.push({
        entityType: "Instructor",
        entityId: instructor.id,
        entityName: `${instructor.first_name} ${instructor.last_name}`,
        contactId: "",
        status: "error",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return results;
}

async function seedBenefactorContacts(): Promise<ContactCreationResult[]> {
  console.log("\n🏢 Processing Benefactors...");
  const results: ContactCreationResult[] = [];

  const benefactors = await prisma.benefactor.findMany({
    where: {
      deleted_at: null,
    },
    select: {
      id: true,
      name: true,
      contact_person: true,
      email: true,
      telephone: true,
      telephone_office: true,
      address: true,
      city: true,
      postcode: true,
      branches: { select: { id: true } },
    },
  });

  console.log(`  Found ${benefactors.length} benefactors`);

  const existingLinks = await prisma.contactEntityLink.findMany({
    where: {
      entity_type: ContactEntityType.BENEFACTOR,
      deleted_at: null,
    },
    select: { entity_id: true },
  });

  const linkedEntityIds = new Set(existingLinks.map(l => l.entity_id));
  const benefactorsWithoutContacts = benefactors.filter(b => !linkedEntityIds.has(b.id));

  console.log(`  ${benefactorsWithoutContacts.length} benefactors need contacts`);

  for (const benefactor of benefactorsWithoutContacts) {
    try {
      // Parse contact person for first/last name
      const { firstName, lastName } = parseContactPerson(benefactor.contact_person);

      // Use contact person names if available, otherwise use company name
      const contactFirstName = firstName || benefactor.name;
      const contactLastName = lastName || "";

      // Build phone create data
      const phonesData: Array<{
        phone: string;
        label: ContactPhoneLabel;
        is_primary: boolean;
      }> = [];

      if (benefactor.telephone) {
        phonesData.push({
          phone: benefactor.telephone,
          label: ContactPhoneLabel.WORK,
          is_primary: true,
        });
      }

      if (benefactor.telephone_office && benefactor.telephone_office !== benefactor.telephone) {
        phonesData.push({
          phone: benefactor.telephone_office,
          label: ContactPhoneLabel.WORK,
          is_primary: !benefactor.telephone, // Primary only if no other phone
        });
      }

      const contact = await prisma.contact.create({
        data: {
          first_name: contactFirstName,
          last_name: contactLastName,
          company: benefactor.name,
          street: benefactor.address || null,
          city: benefactor.city || null,
          postal_code: benefactor.postcode || null,
          branch_id: benefactor.branches?.[0]?.id || null,
          is_favorite: false,
          emails: benefactor.email
            ? {
                create: {
                  email: benefactor.email,
                  label: ContactEmailLabel.WORK,
                  is_primary: true,
                },
              }
            : undefined,
          phones:
            phonesData.length > 0
              ? {
                  create: phonesData,
                }
              : undefined,
          entity_links: {
            create: {
              entity_type: ContactEntityType.BENEFACTOR,
              entity_id: benefactor.id,
            },
          },
        },
      });

      results.push({
        entityType: "Benefactor",
        entityId: benefactor.id,
        entityName: benefactor.name,
        contactId: contact.id,
        status: "created",
      });
    } catch (error) {
      results.push({
        entityType: "Benefactor",
        entityId: benefactor.id,
        entityName: benefactor.name,
        contactId: "",
        status: "error",
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return results;
}

async function main() {
  console.log("\n========================================================");
  console.log("       ENTITY CONTACTS SEED SCRIPT                      ");
  console.log("========================================================");
  console.log(`Started at: ${new Date().toISOString()}\n`);

  const startTime = Date.now();
  const allResults: ContactCreationResult[] = [];

  try {
    // Process all entity types
    const studentResults = await seedStudentContacts();
    allResults.push(...studentResults);

    const instructorResults = await seedInstructorContacts();
    allResults.push(...instructorResults);

    const benefactorResults = await seedBenefactorContacts();
    allResults.push(...benefactorResults);

    // Summary
    console.log("\n========================================================");
    console.log("                     SUMMARY                            ");
    console.log("========================================================\n");

    const created = allResults.filter(r => r.status === "created");
    const skipped = allResults.filter(r => r.status === "skipped");
    const errors = allResults.filter(r => r.status === "error");

    console.log(`✅ Contacts created: ${created.length}`);
    console.log(`⏭️  Skipped (already linked): ${skipped.length}`);
    console.log(`❌ Errors: ${errors.length}`);

    if (errors.length > 0) {
      console.log("\n⚠️  Errors encountered:");
      errors.forEach(e => {
        console.log(`  - ${e.entityType} ${e.entityId} (${e.entityName}): ${e.error}`);
      });
    }

    // Breakdown by type
    const studentCreated = created.filter(r => r.entityType === "Student").length;
    const instructorCreated = created.filter(r => r.entityType === "Instructor").length;
    const benefactorCreated = created.filter(r => r.entityType === "Benefactor").length;

    console.log("\n📊 Breakdown by entity type:");
    console.log(`  Students:    ${studentCreated} contacts created`);
    console.log(`  Instructors: ${instructorCreated} contacts created`);
    console.log(`  Benefactors: ${benefactorCreated} contacts created`);

    const duration = Date.now() - startTime;
    console.log(`\n⏱️  Completed in ${duration}ms`);
    console.log(`Finished at: ${new Date().toISOString()}`);
  } catch (error) {
    console.error("\n❌ Fatal error:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch(error => {
    console.error(error);
    process.exit(1);
  });
