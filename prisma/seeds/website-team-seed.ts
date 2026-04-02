/// <reference types="node" />
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const teamMembers = [
  // ============================================================
  // CEO
  // ============================================================
  {
    name: "Benjamin Anthony",
    role: "Geschäftsführer",
    section: "ceo",
    bio_de:
      "Als Geschäftsführer der BA Fahrschule ist es meine Vision, den Fahrschulsektor durch Innovation und Kundenorientierung zu revolutionieren. Wir bilden Menschen professionell aus und setzen dabei auf kompetente Teams und kontinuierliche Verbesserung. Mein Ziel ist es, die beste Fahrausbildung in Thüringen anzubieten — mit modernen Methoden, erfahrenen Fahrlehrern und einem Service, der seinesgleichen sucht.",
    bio_en:
      "As CEO of BA Fahrschule, my vision is to revolutionize the driving school sector through innovation and customer orientation. We train people professionally, relying on competent teams and continuous improvement. My goal is to offer the best driver training in Thuringia — with modern methods, experienced instructors and unmatched service.",
    email: "anthony@ba-fahrschule.de",
    phone: "+49 361 7101 4601",
    sort_order: 0,
  },

  // ============================================================
  // Fahrschulleiter
  // ============================================================
  {
    name: "Andreas Trafoier",
    role: "Fahrschulleiter",
    section: "director",
    bio_de:
      "Mit fast 30 Jahren Erfahrung in der professionellen Fahrerausbildung und im Fahrschulwesen sorge ich als Fahrschulleiter für Qualität und Produktivität im gesamten Ausbildungsbetrieb. Ich garantiere die beste Ausbildung und den besten Service innerhalb unserer bewährten Qualitätsstandards. Meine Führerscheinklassen: A, BE, CE, DE.",
    bio_en:
      "With nearly 30 years of experience in professional driver training and the driving school sector, I ensure quality and productivity across all training operations as the driving school director. I guarantee the best training and service within our proven quality standards. My license classes: A, BE, CE, DE.",
    email: "trafoier@ba-fahrschule.de",
    phone: "+49 361 7101 4602",
    sort_order: 0,
  },

  // ============================================================
  // Administration
  // ============================================================
  {
    name: "Tina Löbel",
    role: "Assistentin der Geschäftsführung",
    section: "admin",
    bio_de:
      "Als gute Seele des Büros bin ich eure erste Ansprechpartnerin. Ob Anmeldung, Prüfungsplanung oder allgemeine Fragen zur Fahrausbildung — ich kümmere mich darum, dass alles reibungslos läuft und ihr euch voll auf eure Ausbildung konzentrieren könnt.",
    bio_en:
      "As the heart and soul of the office, I am your first point of contact. Whether it's registration, exam scheduling or general questions about driver training — I make sure everything runs smoothly so you can focus on your training.",
    email: "loebel@ba-fahrschule.de",
    phone: "+49 361 7101 4600",
    sort_order: 0,
  },
];

export async function seedWebsiteTeamMembers() {
  console.log("🏢 Seeding website team members...");

  for (const member of teamMembers) {
    await prisma.websiteTeamMember.upsert({
      where: {
        id: `seed-${member.section}-${member.name.toLowerCase().replace(/\s+/g, "-")}`,
      },
      create: {
        id: `seed-${member.section}-${member.name.toLowerCase().replace(/\s+/g, "-")}`,
        ...member,
        is_active: true,
      },
      update: {
        ...member,
        is_active: true,
      },
    });
  }

  console.log(`✅ Seeded ${teamMembers.length} team members`);
}

// Allow running directly: npx tsx prisma/seeds/website-team-seed.ts
if (process.argv[1]?.includes("website-team-seed")) {
  seedWebsiteTeamMembers()
    .then(() => prisma.$disconnect())
    .catch((e) => {
      console.error(e);
      prisma.$disconnect();
      process.exit(1);
    });
}
