/**
 * Official German driving school theory topics per FahrschAusbO.
 * These are fixed by law — NOT admin-editable.
 *
 * Grundstoff: 12 topics (Anlage 1) — same for ALL license classes
 * Zusatzstoff: class-specific (Anlage 2)
 *
 * Localized to: de, en, ar, uk, fr
 */

export type TheoryTopic = {
  number: number;
  type: "grundstoff" | "zusatzstoff_b" | "zusatzstoff_a";
  title: {
    de: string;
    en: string;
    ar: string;
    uk: string;
    fr: string;
  };
};

/**
 * 12 Grundstoff topics (universal, all classes)
 */
export const GRUNDSTOFF_TOPICS: TheoryTopic[] = [
  {
    number: 1,
    type: "grundstoff",
    title: {
      de: "Persönliche Voraussetzungen",
      en: "Personal Prerequisites",
      ar: "المتطلبات الشخصية",
      uk: "Особисті передумови",
      fr: "Conditions personnelles",
    },
  },
  {
    number: 2,
    type: "grundstoff",
    title: {
      de: "Risikofaktor Mensch",
      en: "Risk Factor: Human",
      ar: "عامل الخطر: الإنسان",
      uk: "Фактор ризику: людина",
      fr: "Facteur de risque : l'humain",
    },
  },
  {
    number: 3,
    type: "grundstoff",
    title: {
      de: "Rechtliche Rahmenbedingungen",
      en: "Legal Framework",
      ar: "الإطار القانوني",
      uk: "Правові рамки",
      fr: "Cadre juridique",
    },
  },
  {
    number: 4,
    type: "grundstoff",
    title: {
      de: "Straßenverkehrssystem und seine Nutzung",
      en: "Road Traffic System",
      ar: "نظام المرور واستخدامه",
      uk: "Система дорожнього руху",
      fr: "Système routier et son utilisation",
    },
  },
  {
    number: 5,
    type: "grundstoff",
    title: {
      de: "Vorfahrt und Verkehrsregelungen",
      en: "Right of Way & Traffic Rules",
      ar: "أولوية المرور وقواعد المرور",
      uk: "Пріоритет проїзду та правила руху",
      fr: "Priorité et réglementation",
    },
  },
  {
    number: 6,
    type: "grundstoff",
    title: {
      de: "Verkehrszeichen und Verkehrseinrichtungen",
      en: "Traffic Signs & Facilities",
      ar: "إشارات وتجهيزات المرور",
      uk: "Дорожні знаки та обладнання",
      fr: "Signalisation routière",
    },
  },
  {
    number: 7,
    type: "grundstoff",
    title: {
      de: "Andere Teilnehmer im Straßenverkehr",
      en: "Other Road Users",
      ar: "المشاركون الآخرون في حركة المرور",
      uk: "Інші учасники дорожнього руху",
      fr: "Autres usagers de la route",
    },
  },
  {
    number: 8,
    type: "grundstoff",
    title: {
      de: "Geschwindigkeit, Abstand und umweltschonende Fahrweise",
      en: "Speed, Distance & Eco-Driving",
      ar: "السرعة والمسافة والقيادة البيئية",
      uk: "Швидкість, дистанція та екологічне водіння",
      fr: "Vitesse, distance et conduite écologique",
    },
  },
  {
    number: 9,
    type: "grundstoff",
    title: {
      de: "Verkehrsverhalten bei Fahrmanövern",
      en: "Traffic Behavior During Maneuvers",
      ar: "سلوك المرور أثناء المناورات",
      uk: "Поведінка при маневруванні",
      fr: "Comportement lors des manœuvres",
    },
  },
  {
    number: 10,
    type: "grundstoff",
    title: {
      de: "Ruhender Verkehr",
      en: "Stationary Traffic",
      ar: "المرور الساكن",
      uk: "Стоянка та зупинка",
      fr: "Stationnement",
    },
  },
  {
    number: 11,
    type: "grundstoff",
    title: {
      de: "Verhalten in besonderen Situationen",
      en: "Behavior in Special Situations",
      ar: "السلوك في المواقف الخاصة",
      uk: "Поведінка в особливих ситуаціях",
      fr: "Comportement en situations particulières",
    },
  },
  {
    number: 12,
    type: "grundstoff",
    title: {
      de: "Lebenslanges Lernen",
      en: "Lifelong Learning",
      ar: "التعلم مدى الحياة",
      uk: "Навчання впродовж життя",
      fr: "Formation continue",
    },
  },
];

/**
 * Zusatzstoff Class B (2 topics: 13-14)
 */
export const ZUSATZSTOFF_B_TOPICS: TheoryTopic[] = [
  {
    number: 13,
    type: "zusatzstoff_b",
    title: {
      de: "Technische Bedingungen, Personen- und Güterbeförderung",
      en: "Technical Conditions & Transport",
      ar: "الشروط التقنية ونقل الأشخاص والبضائع",
      uk: "Технічні умови та перевезення",
      fr: "Conditions techniques et transport",
    },
  },
  {
    number: 14,
    type: "zusatzstoff_b",
    title: {
      de: "Fahren mit Solokraftfahrzeugen und Zügen",
      en: "Driving Solo Vehicles & Combinations",
      ar: "القيادة بالمركبات الفردية والقطارات",
      uk: "Водіння одиночних ТЗ та автопоїздів",
      fr: "Conduite de véhicules solo et attelés",
    },
  },
];

/**
 * Zusatzstoff Class A/A1/A2/AM (4 topics: A1-A4)
 */
export const ZUSATZSTOFF_A_TOPICS: TheoryTopic[] = [
  {
    number: 1,
    type: "zusatzstoff_a",
    title: {
      de: "Fahrer und Fahrzeug",
      en: "Rider & Vehicle",
      ar: "السائق والمركبة",
      uk: "Водій та транспортний засіб",
      fr: "Conducteur et véhicule",
    },
  },
  {
    number: 2,
    type: "zusatzstoff_a",
    title: {
      de: "Fahrtechnik und Fahrphysik",
      en: "Riding Technique & Physics",
      ar: "تقنية القيادة وفيزياء القيادة",
      uk: "Техніка водіння та фізика руху",
      fr: "Technique de conduite et physique",
    },
  },
  {
    number: 3,
    type: "zusatzstoff_a",
    title: {
      de: "Besondere Schwierigkeiten und Gefahren",
      en: "Special Difficulties & Dangers",
      ar: "الصعوبات والمخاطر الخاصة",
      uk: "Особливі труднощі та небезпеки",
      fr: "Difficultés et dangers particuliers",
    },
  },
  {
    number: 4,
    type: "zusatzstoff_a",
    title: {
      de: "Besonderes Verhalten beim Motorradfahren",
      en: "Special Motorcycle Behavior",
      ar: "السلوك الخاص عند ركوب الدراجات النارية",
      uk: "Особлива поведінка мотоцикліста",
      fr: "Comportement spécifique en moto",
    },
  },
];

/**
 * All topics for a standard Class B cycle (12 Grundstoff + 2 Zusatzstoff B = 14)
 */
export const CLASS_B_CYCLE = [...GRUNDSTOFF_TOPICS, ...ZUSATZSTOFF_B_TOPICS];

/**
 * All topics for a standard Class A cycle (12 Grundstoff + 4 Zusatzstoff A = 16)
 */
export const CLASS_A_CYCLE = [...GRUNDSTOFF_TOPICS, ...ZUSATZSTOFF_A_TOPICS];

/**
 * Get the topic cycle for a given class category.
 * Falls back to Class B cycle for unknown categories.
 */
export function getTopicCycleForClass(classCategory: string): TheoryTopic[] {
  switch (classCategory) {
    case "A":
      return CLASS_A_CYCLE;
    case "B":
    default:
      // For C/CE, D/D1, L, T, Mofa — the Grundstoff topics are the same,
      // and class-specific Zusatzstoff topics aren't yet defined.
      // Use Grundstoff + Zusatzstoff B as fallback until those are added.
      return CLASS_B_CYCLE;
  }
}

/**
 * Requirements per class (sessions needed)
 */
export const CLASS_REQUIREMENTS: Record<
  string,
  { grundstoff: number; zusatzstoff: number; total: number }
> = {
  // Erstwerb (first acquisition)
  B: { grundstoff: 12, zusatzstoff: 2, total: 14 },
  B197: { grundstoff: 12, zusatzstoff: 2, total: 14 },
  BF17: { grundstoff: 12, zusatzstoff: 2, total: 14 },
  AM: { grundstoff: 12, zusatzstoff: 2, total: 14 },
  A1: { grundstoff: 12, zusatzstoff: 4, total: 16 },
  A2: { grundstoff: 12, zusatzstoff: 4, total: 16 },
  A: { grundstoff: 12, zusatzstoff: 4, total: 16 },
  C1: { grundstoff: 12, zusatzstoff: 6, total: 18 },
  C: { grundstoff: 12, zusatzstoff: 10, total: 22 },
  D1: { grundstoff: 12, zusatzstoff: 10, total: 22 },
  D: { grundstoff: 12, zusatzstoff: 18, total: 30 },
  L: { grundstoff: 12, zusatzstoff: 2, total: 14 },
  T: { grundstoff: 12, zusatzstoff: 6, total: 18 },
  // Erweiterung (extension — already holds a license): 6 Grundstoff instead of 12
};

/**
 * Get topic by number from the Class B cycle (1-14)
 */
export function getTopicByNumber(topicNumber: number): TheoryTopic | undefined {
  return CLASS_B_CYCLE.find(
    t => t.number === topicNumber && (t.type === "grundstoff" || t.type === "zusatzstoff_b")
  );
}

/**
 * Get localized topic title
 */
export function getTopicTitle(topic: TheoryTopic, locale: string): string {
  const lang = locale as keyof TheoryTopic["title"];
  return topic.title[lang] || topic.title.de;
}
