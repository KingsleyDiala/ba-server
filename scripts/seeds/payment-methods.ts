import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Seeds student payment methods data
 */
async function seedStudentPaymentMethods() {
  const paymentMethods = [
    {
      name: "Banküberweisung",
      description:
        "Eine formelle Zahlungsaufforderung mit Angaben zu Dienstleistungen, Kosten, Steuern und Zahlungsbedingungen. Enthält Aussteller/Empfänger, Rechnungsnummer, Datum, Kostenaufstellung, Mehrwertsteuer (falls zutreffend) und Zahlungsfrist. Zahlung per Banküberweisung.",
      is_active: true,
    },
    {
      name: "Bargeld (Kasse)",
      description:
        "Ein Zahlungsmittel für direkte Transaktionen, bei dem Bargeld sofort gegen Dienstleistungen getauscht wird. Es erfordert keine Bankverbindung und wird häufig für kleinere Beträge genutzt.",
      is_active: true,
    },
    {
      name: "Karte (Kasse)",
      description:
        "Ein Zahlungsbeleg für Kartenzahlungen an der Kasse. Er enthält Informationen zum Händler, Datum, Uhrzeit, Betrag, Zahlungsart und ggf. eine Transaktionsnummer.",
      is_active: true,
    },
    {
      name: "Kreditkarte",
      description:
        "Ein Zahlungsmittel für direkte Transaktionen, bei dem Bargeld sofort gegen Dienstleistungen getauscht wird.",
      is_active: true,
    },
    {
      name: "Paypal",
      description:
        "PayPal ermöglicht das einfache Erstellen und Versenden von Rechnungen sowie sichere Online-Zahlungen.",
      is_active: false,
    },
    {
      name: "Rechnung",
      description:
        "Eine formelle Zahlungsaufforderung, in der Dienstleistungen, Kosten, Steuern und Zahlungsbedingungen aufgeführt sind. Sie enthält Angaben zum Aussteller/Empfänger, Rechnungsnummer, Datum, Kostenaufstellung, Mehrwertsteuer (falls zutreffend) und eine Zahlungsfrist.",
      is_active: true,
    },
  ];

  for (const paymentMethod of paymentMethods) {
    // Check if payment method already exists
    const existing = await prisma.studentPaymentMethod.findUnique({
      where: { name: paymentMethod.name },
    });

    if (existing) {
      console.log(`⏭️  Payment method already exists: ${paymentMethod.name}`);
      // Update if needed
      await prisma.studentPaymentMethod.update({
        where: { name: paymentMethod.name },
        data: {
          description: paymentMethod.description,
          is_active: paymentMethod.is_active,
        },
      });
    } else {
      // Create new payment method
      await prisma.studentPaymentMethod.create({
        data: {
          name: paymentMethod.name,
          description: paymentMethod.description,
          is_active: paymentMethod.is_active,
        },
      });
      console.log(`✅ Created payment method: ${paymentMethod.name}`);
    }
  }

  console.log("Payment Methods seeded.");
}

/**
 * Main function to run payment method seeds
 */
export async function seedPaymentMethods() {
  try {
    console.log("🌱 Seeding payment methods...");

    await seedStudentPaymentMethods();

    const totalPaymentMethods = await prisma.studentPaymentMethod.count();

    console.log("🎉 Payment methods seeding completed!");
    console.log(`📊 Summary:`);
    console.log(`   - Payment methods: ${totalPaymentMethods}`);
  } catch (error) {
    console.error("❌ Error seeding payment methods:", error);
    throw error;
  }
}
