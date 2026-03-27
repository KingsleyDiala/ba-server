import { PrismaClient, ContentStatus } from "@prisma/client";

const prisma = new PrismaClient();

// ============================================================================
// WEBSITE CMS CONTENT SEED
// ============================================================================
// Seeds website CMS tables with real content from ba-fahrschule.de.
// Supports 5 languages: de, en, ar, uk, fr.
// Idempotent — safe to run multiple times.
// ============================================================================

const LANGUAGES = ["de", "en", "ar", "uk", "fr"] as const;
type Language = (typeof LANGUAGES)[number];

// ────────────────────────────────────────────────────────────────────────────
// 1. FAQ DATA (all 5 languages)
// ────────────────────────────────────────────────────────────────────────────

type FaqDef = {
  category: string;
  sort_order: number;
  translations: Record<Language, { question: string; answer: string }>;
};

const faqData: FaqDef[] = [
  // ── General ──
  {
    category: "general",
    sort_order: 0,
    translations: {
      de: {
        question: "Wie viele Fahrstunden brauche ich im Durchschnitt?",
        answer:
          "Im Durchschnitt benötigen unsere Fahrschüler etwa 38 Fahrstunden inklusive aller Pflichtfahrten. Die Ausbildung ist so strukturiert, dass die Dauer so kurz wie möglich gehalten wird.",
      },
      en: {
        question: "How many driving lessons do I need on average?",
        answer:
          "On average, our students need about 38 driving lessons including all mandatory drives. The training is structured to keep the duration as short as possible.",
      },
      ar: {
        question: "كم عدد دروس القيادة التي أحتاجها في المتوسط؟",
        answer:
          "في المتوسط، يحتاج طلابنا إلى حوالي 38 درس قيادة بما في ذلك جميع الرحلات الإلزامية. تم تصميم التدريب بحيث تكون المدة قصيرة قدر الإمكان.",
      },
      uk: {
        question:
          "Скільки уроків водіння мені потрібно в середньому?",
        answer:
          "У середньому наші учні потребують близько 38 уроків водіння, включаючи всі обов'язкові поїздки. Навчання побудовано так, щоб тривалість була якомога коротшою.",
      },
      fr: {
        question:
          "Combien de leçons de conduite me faut-il en moyenne ?",
        answer:
          "En moyenne, nos élèves ont besoin d'environ 38 leçons de conduite, y compris toutes les conduites obligatoires. La formation est structurée pour que la durée soit la plus courte possible.",
      },
    },
  },
  {
    category: "general",
    sort_order: 1,
    translations: {
      de: {
        question: "Wie werden meine Fahrstunden geplant?",
        answer:
          "Du gibst uns deine verfügbaren Zeiten an und dein Fahrlehrer kontaktiert dich für die Terminplanung. Die Fahrstunden beginnen an der Fahrschule, bei dir zu Hause oder an einem vereinbarten Treffpunkt.",
      },
      en: {
        question: "How are my driving lessons scheduled?",
        answer:
          "You provide us with your available times and your instructor contacts you for scheduling. Lessons begin at the driving school, your home, or an agreed meeting point.",
      },
      ar: {
        question: "كيف يتم جدولة دروس القيادة الخاصة بي؟",
        answer:
          "تقدم لنا أوقات توافرك ويتواصل معك مدربك لتحديد المواعيد. تبدأ الدروس في مدرسة القيادة أو منزلك أو نقطة التقاء متفق عليها.",
      },
      uk: {
        question: "Як плануються мої уроки водіння?",
        answer:
          "Ви повідомляєте нам свій вільний час, і ваш інструктор зв'язується з вами для планування. Уроки починаються в автошколі, вдома або в узгодженому місці зустрічі.",
      },
      fr: {
        question: "Comment sont planifiées mes leçons de conduite ?",
        answer:
          "Vous nous communiquez vos disponibilités et votre moniteur vous contacte pour la planification. Les leçons commencent à l'auto-école, chez vous ou à un point de rendez-vous convenu.",
      },
    },
  },
  {
    category: "general",
    sort_order: 2,
    translations: {
      de: {
        question: "Mit welchen Fahrzeugen wird ausgebildet?",
        answer:
          "Wir bilden in modernen Fahrzeugen mit aktuellen Assistenzsystemen aus. Der Unterricht ist sicherheitsorientiert und auf dem neuesten Stand der Technik.",
      },
      en: {
        question: "What vehicles are used for training?",
        answer:
          "We train in modern vehicles with current driver assistance systems. The instruction is safety-oriented and state-of-the-art.",
      },
      ar: {
        question: "ما المركبات المستخدمة في التدريب؟",
        answer:
          "نتدرب في مركبات حديثة مزودة بأنظمة مساعدة السائق الحالية. التعليم موجه نحو السلامة وعلى أحدث مستوى من التقنية.",
      },
      uk: {
        question: "На яких автомобілях проводиться навчання?",
        answer:
          "Ми навчаємо на сучасних автомобілях з актуальними системами допомоги водію. Навчання орієнтоване на безпеку та відповідає останнім технічним стандартам.",
      },
      fr: {
        question:
          "Quels véhicules sont utilisés pour la formation ?",
        answer:
          "Nous formons dans des véhicules modernes équipés de systèmes d'aide à la conduite actuels. L'enseignement est axé sur la sécurité et à la pointe de la technologie.",
      },
    },
  },
  {
    category: "general",
    sort_order: 3,
    translations: {
      de: {
        question: "Was ist, wenn ich keine Fahrerfahrung habe?",
        answer:
          "Keine Erfahrung ist kein Problem! Unsere professionelle Ausbildung ist genau dafür da. Wir begleiten dich Schritt für Schritt auf dem Weg zum Führerschein.",
      },
      en: {
        question: "What if I have no driving experience?",
        answer:
          "No experience is no problem! Our professional training is exactly for that. We guide you step by step on your way to getting your license.",
      },
      ar: {
        question: "ماذا لو لم يكن لدي خبرة في القيادة؟",
        answer:
          "عدم وجود خبرة ليس مشكلة! تدريبنا المهني مصمم تمامًا لذلك. نرافقك خطوة بخطوة في طريقك للحصول على رخصة القيادة.",
      },
      uk: {
        question: "Що робити, якщо у мене немає досвіду водіння?",
        answer:
          "Відсутність досвіду — не проблема! Наше професійне навчання саме для цього. Ми супроводжуємо вас крок за кроком на шляху до отримання прав.",
      },
      fr: {
        question:
          "Et si je n'ai aucune expérience de conduite ?",
        answer:
          "Pas d'expérience, pas de problème ! Notre formation professionnelle est faite exactement pour cela. Nous vous accompagnons pas à pas vers l'obtention de votre permis.",
      },
    },
  },

  // ── Registration ──
  {
    category: "registration",
    sort_order: 0,
    translations: {
      de: {
        question: "Wann kann ich mit den Fahrstunden beginnen?",
        answer:
          "Du kannst mit den Fahrstunden beginnen, sobald du die Hälfte des Theorieunterrichts absolviert und deinen Führerscheinantrag eingereicht hast.",
      },
      en: {
        question: "When can I start driving lessons?",
        answer:
          "You can start driving lessons once you've completed half of the theory instruction and submitted your license application.",
      },
      ar: {
        question: "متى يمكنني البدء بدروس القيادة؟",
        answer:
          "يمكنك البدء بدروس القيادة بمجرد إكمال نصف التعليم النظري وتقديم طلب رخصة القيادة.",
      },
      uk: {
        question: "Коли я можу розпочати уроки водіння?",
        answer:
          "Ви можете розпочати уроки водіння, як тільки пройдете половину теоретичного навчання та подасте заявку на отримання прав.",
      },
      fr: {
        question:
          "Quand puis-je commencer les leçons de conduite ?",
        answer:
          "Vous pouvez commencer les leçons de conduite dès que vous avez suivi la moitié de la formation théorique et soumis votre demande de permis.",
      },
    },
  },
  {
    category: "registration",
    sort_order: 1,
    translations: {
      de: {
        question: "Welche Führerscheinklassen bietet ihr an?",
        answer:
          "Wir bieten Ausbildung für folgende Klassen an: Mofa, AM, A1, A2, A, B/BF17, BE, B197, C, CE, D, D1E und DE.",
      },
      en: {
        question: "What license classes do you offer?",
        answer:
          "We offer training for the following classes: Mofa, AM, A1, A2, A, B/BF17, BE, B197, C, CE, D, D1E, and DE.",
      },
      ar: {
        question: "ما فئات رخص القيادة التي تقدمونها؟",
        answer:
          "نقدم التدريب للفئات التالية: Mofa، AM، A1، A2، A، B/BF17، BE، B197، C، CE، D، D1E و DE.",
      },
      uk: {
        question: "Які категорії водійських прав ви пропонуєте?",
        answer:
          "Ми пропонуємо навчання для таких категорій: Mofa, AM, A1, A2, A, B/BF17, BE, B197, C, CE, D, D1E та DE.",
      },
      fr: {
        question:
          "Quelles catégories de permis proposez-vous ?",
        answer:
          "Nous proposons des formations pour les catégories suivantes : Mofa, AM, A1, A2, A, B/BF17, BE, B197, C, CE, D, D1E et DE.",
      },
    },
  },

  // ── Pricing ──
  {
    category: "pricing",
    sort_order: 0,
    translations: {
      de: {
        question: "Was kostet der Führerschein insgesamt?",
        answer: "Die Gesamtkosten hängen von der Führerscheinklasse und der Anzahl der benötigten Fahrstunden ab. Die Grundgebühr deckt Anmeldung, Theorie und Verwaltung ab. Fahrstunden werden separat berechnet.",
      },
      en: {
        question: "How much does the driving license cost in total?",
        answer: "The total cost depends on the license class and the number of driving lessons needed. The base fee covers registration, theory, and administration. Driving lessons are billed separately.",
      },
      ar: {
        question: "كم تكلف رخصة القيادة إجمالياً؟",
        answer: "تعتمد التكلفة الإجمالية على فئة الرخصة وعدد دروس القيادة المطلوبة. تغطي الرسوم الأساسية التسجيل والنظرية والإدارة. تُحتسب دروس القيادة بشكل منفصل.",
      },
      uk: {
        question: "Скільки коштує водійське посвідчення загалом?",
        answer: "Загальна вартість залежить від категорії посвідчення та кількості необхідних уроків водіння. Базова плата покриває реєстрацію, теорію та адміністрування. Уроки водіння оплачуються окремо.",
      },
      fr: {
        question: "Combien coûte le permis de conduire au total ?",
        answer: "Le coût total dépend de la catégorie de permis et du nombre de leçons de conduite nécessaires. Les frais de base couvrent l'inscription, la théorie et l'administration. Les leçons de conduite sont facturées séparément.",
      },
    },
  },
  {
    category: "pricing",
    sort_order: 1,
    translations: {
      de: {
        question: "Kann ich in Raten zahlen?",
        answer: "Ja, wir bieten flexible Zahlungsmöglichkeiten an. Du kannst pro Fahrstunde bezahlen oder ein monatliches Ratenpaket wählen. Sprich uns einfach bei der Anmeldung darauf an.",
      },
      en: {
        question: "Can I pay in installments?",
        answer: "Yes, we offer flexible payment options. You can pay per lesson or choose a monthly installment package. Just ask us about it during registration.",
      },
      ar: {
        question: "هل يمكنني الدفع بالتقسيط؟",
        answer: "نعم، نقدم خيارات دفع مرنة. يمكنك الدفع لكل درس أو اختيار حزمة أقساط شهرية. ما عليك سوى سؤالنا عند التسجيل.",
      },
      uk: {
        question: "Чи можу я платити частинами?",
        answer: "Так, ми пропонуємо гнучкі варіанти оплати. Ви можете платити за кожен урок або обрати пакет щомісячних платежів. Просто запитайте нас про це під час реєстрації.",
      },
      fr: {
        question: "Puis-je payer en plusieurs fois ?",
        answer: "Oui, nous proposons des options de paiement flexibles. Vous pouvez payer par leçon ou choisir un forfait mensuel. Il suffit de nous en parler lors de l'inscription.",
      },
    },
  },
  {
    category: "pricing",
    sort_order: 2,
    translations: {
      de: {
        question: "Sind die Preise für alle Standorte gleich?",
        answer: "Ja, unsere Preise sind an allen Standorten einheitlich. Die Grundgebühr und die Kosten pro Fahrstunde sind überall identisch.",
      },
      en: {
        question: "Are prices the same at all locations?",
        answer: "Yes, our prices are uniform across all locations. The base fee and cost per driving lesson are the same everywhere.",
      },
      ar: {
        question: "هل الأسعار متساوية في جميع المواقع؟",
        answer: "نعم، أسعارنا موحدة في جميع المواقع. الرسوم الأساسية وتكلفة كل درس قيادة متطابقة في كل مكان.",
      },
      uk: {
        question: "Чи однакові ціни на всіх філіях?",
        answer: "Так, наші ціни єдині для всіх філій. Базова плата та вартість уроку водіння однакові скрізь.",
      },
      fr: {
        question: "Les prix sont-ils les mêmes dans toutes les agences ?",
        answer: "Oui, nos prix sont uniformes dans toutes les agences. Les frais de base et le coût par leçon de conduite sont identiques partout.",
      },
    },
  },

  // ── Practical ──
  {
    category: "practical",
    sort_order: 0,
    translations: {
      de: {
        question:
          "Wie viele Fahrstunden bekomme ich pro Woche garantiert?",
        answer:
          "Wir garantieren mindestens einen Fahrstundentermin pro Woche. In der Regel sind es 2-3 Stunden pro Termin.",
      },
      en: {
        question:
          "How many driving lessons per week am I guaranteed?",
        answer:
          "We guarantee at least one driving lesson appointment per week. Typically it's 2-3 hours per session.",
      },
      ar: {
        question: "كم عدد دروس القيادة المضمونة في الأسبوع؟",
        answer:
          "نضمن موعد درس قيادة واحد على الأقل في الأسبوع. عادةً تكون 2-3 ساعات لكل موعد.",
      },
      uk: {
        question:
          "Скільки уроків водіння на тиждень мені гарантовано?",
        answer:
          "Ми гарантуємо принаймні одне заняття з водіння на тиждень. Зазвичай це 2-3 години за одне заняття.",
      },
      fr: {
        question:
          "Combien de leçons de conduite par semaine sont garanties ?",
        answer:
          "Nous garantissons au moins un rendez-vous de conduite par semaine. En général, c'est 2 à 3 heures par séance.",
      },
    },
  },
  {
    category: "practical",
    sort_order: 1,
    translations: {
      de: {
        question: "Kann ich Fahrstunden absagen?",
        answer:
          "Ja, Fahrstunden können abgesagt werden, müssen aber rechtzeitig storniert werden, damit eine Neuplanung möglich ist.",
      },
      en: {
        question: "Can I cancel driving lessons?",
        answer:
          "Yes, driving lessons can be cancelled but must be cancelled in time so rescheduling is possible.",
      },
      ar: {
        question: "هل يمكنني إلغاء دروس القيادة؟",
        answer:
          "نعم، يمكن إلغاء دروس القيادة ولكن يجب الإلغاء في الوقت المناسب حتى يمكن إعادة الجدولة.",
      },
      uk: {
        question: "Чи можу я скасувати уроки водіння?",
        answer:
          "Так, уроки водіння можна скасувати, але це потрібно зробити вчасно, щоб можна було перепланувати.",
      },
      fr: {
        question: "Puis-je annuler des leçons de conduite ?",
        answer:
          "Oui, les leçons de conduite peuvent être annulées, mais doivent l'être à temps pour permettre une replanification.",
      },
    },
  },
  {
    category: "practical",
    sort_order: 2,
    translations: {
      de: {
        question: "Wie läuft die Prüfungsvorbereitung ab?",
        answer:
          "In der Reifephase vor der Prüfung üben wir gezielt Prüfungsszenarien und wiederholen kritische Bereiche. So bist du bestens auf die praktische Prüfung vorbereitet.",
      },
      en: {
        question: "How does exam preparation work?",
        answer:
          "During the maturity phase before the exam, we specifically practice exam scenarios and review critical areas. This ensures you're well prepared for the practical exam.",
      },
      ar: {
        question: "كيف يتم التحضير للامتحان؟",
        answer:
          "في مرحلة النضج قبل الامتحان، نتدرب بشكل محدد على سيناريوهات الامتحان ونراجع المجالات الحرجة. هذا يضمن أنك مستعد جيدًا للامتحان العملي.",
      },
      uk: {
        question: "Як проходить підготовка до іспиту?",
        answer:
          "На етапі підготовки перед іспитом ми цілеспрямовано практикуємо екзаменаційні сценарії та повторюємо критичні моменти. Це гарантує, що ви добре підготовлені до практичного іспиту.",
      },
      fr: {
        question: "Comment se déroule la préparation à l'examen ?",
        answer:
          "Pendant la phase de maturation avant l'examen, nous pratiquons spécifiquement des scénarios d'examen et révisons les points critiques. Cela garantit que vous êtes bien préparé pour l'examen pratique.",
      },
    },
  },
  {
    category: "practical",
    sort_order: 3,
    translations: {
      de: {
        question: "Wie werden die Motorrad-Fahrstunden geplant?",
        answer:
          "Motorrad-Fahrstunden sind temperaturabhängig und finden statt, wenn konstant zweistellige Celsius-Temperaturen herrschen.",
      },
      en: {
        question: "How are motorcycle lessons scheduled?",
        answer:
          "Motorcycle lessons are temperature-dependent and take place when there are consistent double-digit Celsius temperatures.",
      },
      ar: {
        question: "كيف يتم جدولة دروس الدراجة النارية؟",
        answer:
          "دروس الدراجة النارية تعتمد على درجة الحرارة وتقام عندما تكون درجات الحرارة ثابتة برقمين مئويين.",
      },
      uk: {
        question: "Як плануються уроки водіння мотоцикла?",
        answer:
          "Уроки водіння мотоцикла залежать від температури і проводяться, коли стабільно тримається двозначна температура за Цельсієм.",
      },
      fr: {
        question:
          "Comment sont planifiées les leçons de moto ?",
        answer:
          "Les leçons de moto dépendent de la température et ont lieu lorsque les températures sont constamment à deux chiffres en degrés Celsius.",
      },
    },
  },
  {
    category: "practical",
    sort_order: 4,
    translations: {
      de: {
        question:
          "Brauche ich Schutzausrüstung für die Motorradausbildung?",
        answer:
          "Ja! Für alle Zweirad-Ausbildungen ist eine vollständige Schutzausrüstung (Helm, Jacke, Hose, Handschuhe, Stiefel) Pflicht.",
      },
      en: {
        question:
          "Do I need protective gear for motorcycle training?",
        answer:
          "Yes! Complete protective equipment (helmet, jacket, pants, gloves, boots) is mandatory for all two-wheel training.",
      },
      ar: {
        question:
          "هل أحتاج إلى معدات حماية لتدريب الدراجة النارية؟",
        answer:
          "نعم! معدات الحماية الكاملة (خوذة، سترة، بنطال، قفازات، أحذية) إلزامية لجميع تدريبات المركبات ذات العجلتين.",
      },
      uk: {
        question:
          "Чи потрібне мені захисне спорядження для навчання на мотоциклі?",
        answer:
          "Так! Повне захисне спорядження (шолом, куртка, штани, рукавиці, черевики) є обов'язковим для всіх видів навчання на двоколісних транспортних засобах.",
      },
      fr: {
        question:
          "Ai-je besoin d'un équipement de protection pour la formation moto ?",
        answer:
          "Oui ! Un équipement de protection complet (casque, veste, pantalon, gants, bottes) est obligatoire pour toutes les formations deux-roues.",
      },
    },
  },

  // ── Theory ──
  {
    category: "theory",
    sort_order: 0,
    translations: {
      de: {
        question: "Wie ist das Ausbildungskonzept aufgebaut?",
        answer:
          "Unsere Ausbildung basiert auf einem lehrplanmäßigen Konzept. Theorie und Praxis laufen parallel, mit einer strukturierten Progression vom Grundwissen bis zur Prüfungsreife.",
      },
      en: {
        question: "How is the training concept structured?",
        answer:
          "Our training is based on a curriculum-based concept. Theory and practice run in parallel, with structured progression from basic knowledge to exam readiness.",
      },
      ar: {
        question: "كيف يتم تنظيم مفهوم التدريب؟",
        answer:
          "يعتمد تدريبنا على مفهوم قائم على المنهج الدراسي. تسير النظرية والتطبيق بالتوازي، مع تقدم منظم من المعرفة الأساسية إلى الجاهزية للامتحان.",
      },
      uk: {
        question: "Як побудована концепція навчання?",
        answer:
          "Наше навчання базується на концепції навчального плану. Теорія і практика проходять паралельно, зі структурованим прогресом від базових знань до готовності до іспиту.",
      },
      fr: {
        question:
          "Comment est structuré le concept de formation ?",
        answer:
          "Notre formation repose sur un concept basé sur un programme. Théorie et pratique se déroulent en parallèle, avec une progression structurée des connaissances de base jusqu'à la préparation à l'examen.",
      },
    },
  },
  {
    category: "theory",
    sort_order: 1,
    translations: {
      de: {
        question: "Wie kann ich meinen Stundenplan einsehen?",
        answer:
          "Dein Fahrlehrer hat über sein Smartphone Zugriff auf den Stundenplan. Über unsere App kannst du deinen Plan rund um die Uhr einsehen.",
      },
      en: {
        question: "How can I view my schedule?",
        answer:
          "Your instructor has smartphone access to the schedule. Through our app, you can view your plan 24/7.",
      },
      ar: {
        question: "كيف يمكنني الاطلاع على جدولي الزمني؟",
        answer:
          "يمتلك مدربك إمكانية الوصول إلى الجدول عبر هاتفه الذكي. من خلال تطبيقنا، يمكنك عرض خطتك على مدار الساعة.",
      },
      uk: {
        question: "Як я можу переглянути свій розклад?",
        answer:
          "Ваш інструктор має доступ до розкладу через смартфон. Через наш додаток ви можете переглядати свій план цілодобово.",
      },
      fr: {
        question: "Comment puis-je consulter mon emploi du temps ?",
        answer:
          "Votre moniteur a accès à l'emploi du temps via son smartphone. Grâce à notre application, vous pouvez consulter votre planning 24h/24.",
      },
    },
  },
];

// ────────────────────────────────────────────────────────────────────────────
// 2. CONTENT BLOCKS (all 5 languages)
// ────────────────────────────────────────────────────────────────────────────

type ContentBlockDef = {
  page: string;
  section: string;
  sort_order: number;
  translations: Record<Language, Record<string, string>>;
};

const contentBlocks: ContentBlockDef[] = [
  // ── Homepage ──
  {
    page: "homepage",
    section: "hero",
    sort_order: 0,
    translations: {
      de: {
        title: "Dein Führerschein — ganz schnell",
        subtitle:
          "Professionelle Fahrausbildung mit erfahrenen Fahrlehrern und modernen Fahrzeugen an 4 Standorten in Thüringen.",
        cta_text: "Jetzt Anmelden",
        cta_link: "/anmeldung",
      },
      en: {
        title: "Your License — Fast Track",
        subtitle:
          "Professional driving education with experienced instructors and modern vehicles at 4 locations in Thuringia.",
        cta_text: "Register Now",
        cta_link: "/anmeldung",
      },
      ar: {
        title: "رخصة القيادة الخاصة بك — بسرعة",
        subtitle:
          "تعليم قيادة احترافي مع مدربين ذوي خبرة ومركبات حديثة في 4 مواقع في تورينغن.",
        cta_text: "سجل الآن",
        cta_link: "/anmeldung",
      },
      uk: {
        title: "Ваші водійські права — швидко",
        subtitle:
          "Професійне навчання водінню з досвідченими інструкторами та сучасними автомобілями у 4 локаціях Тюрингії.",
        cta_text: "Зареєструватися",
        cta_link: "/anmeldung",
      },
      fr: {
        title: "Votre permis — rapidement",
        subtitle:
          "Formation à la conduite professionnelle avec des moniteurs expérimentés et des véhicules modernes dans 4 sites en Thuringe.",
        cta_text: "S'inscrire maintenant",
        cta_link: "/anmeldung",
      },
    },
  },
  {
    page: "homepage",
    section: "why_us",
    sort_order: 1,
    translations: {
      de: {
        title: "Warum BA Fahrschule?",
        subtitle:
          "Seit über 20 Jahren bilden wir erfolgreich Fahrschüler aus.",
      },
      en: {
        title: "Why BA Fahrschule?",
        subtitle:
          "Successfully training driving students for over 20 years.",
      },
      ar: {
        title: "لماذا مدرسة BA لتعليم القيادة؟",
        subtitle:
          "نقوم بتدريب طلاب القيادة بنجاح منذ أكثر من 20 عامًا.",
      },
      uk: {
        title: "Чому автошкола BA?",
        subtitle: "Успішно навчаємо водіїв вже понад 20 років.",
      },
      fr: {
        title: "Pourquoi BA Fahrschule ?",
        subtitle:
          "Nous formons avec succès des élèves conducteurs depuis plus de 20 ans.",
      },
    },
  },
  {
    page: "homepage",
    section: "courses_preview",
    sort_order: 2,
    translations: {
      de: {
        title: "Unsere Führerscheinklassen",
        subtitle:
          "Wir bieten Ausbildung für alle gängigen Führerscheinklassen an.",
      },
      en: {
        title: "Our License Classes",
        subtitle:
          "We offer training for all common license categories.",
      },
      ar: {
        title: "فئات رخص القيادة لدينا",
        subtitle:
          "نقدم التدريب لجميع فئات رخص القيادة الشائعة.",
      },
      uk: {
        title: "Наші категорії прав",
        subtitle:
          "Ми пропонуємо навчання для всіх поширених категорій прав.",
      },
      fr: {
        title: "Nos catégories de permis",
        subtitle:
          "Nous proposons des formations pour toutes les catégories de permis courantes.",
      },
    },
  },
  {
    page: "homepage",
    section: "testimonials",
    sort_order: 3,
    translations: {
      de: {
        title: "Das sagen unsere Schüler",
        subtitle:
          "Erfahrungen von Fahrschülern, die bei uns ihren Führerschein gemacht haben.",
      },
      en: {
        title: "What Our Students Say",
        subtitle:
          "Experiences from students who got their license with us.",
      },
      ar: {
        title: "ماذا يقول طلابنا",
        subtitle:
          "تجارب طلاب حصلوا على رخصة القيادة معنا.",
      },
      uk: {
        title: "Що кажуть наші учні",
        subtitle: "Досвід учнів, які отримали права у нас.",
      },
      fr: {
        title: "Ce que disent nos élèves",
        subtitle:
          "Expériences d'élèves qui ont obtenu leur permis chez nous.",
      },
    },
  },
  {
    page: "homepage",
    section: "benefits",
    sort_order: 4,
    translations: {
      de: {
        title: "Moderne Technik für einfacheres Fahren",
        subtitle:
          "Wir setzen auf bewährte Methoden und moderne Ausstattung, damit du optimal auf den Straßenverkehr vorbereitet bist.",
      },
      en: {
        title: "Modern Technology for Easier Driving",
        subtitle:
          "We rely on proven methods and modern equipment to prepare you optimally for the road.",
      },
      ar: {
        title: "تقنيات حديثة لقيادة أسهل",
        subtitle:
          "نعتمد على أساليب مُثبتة ومعدات حديثة لإعدادك بشكل مثالي للطريق.",
      },
      uk: {
        title: "Сучасні технології для легшого водіння",
        subtitle:
          "Ми використовуємо перевірені методи та сучасне обладнання для оптимальної підготовки до дорожнього руху.",
      },
      fr: {
        title: "Technologies modernes pour une conduite plus facile",
        subtitle:
          "Nous misons sur des méthodes éprouvées et un équipement moderne pour te préparer au mieux à la route.",
      },
    },
  },
  {
    page: "homepage",
    section: "cta_banner",
    sort_order: 5,
    translations: {
      de: {
        title: "Bereit für den Führerschein?",
        subtitle:
          "Melde dich jetzt an und starte deine Fahrausbildung bei BA Fahrschule.",
        cta_text: "Jetzt Anmelden",
        cta_link: "/anmeldung",
      },
      en: {
        title: "Ready for Your License?",
        subtitle:
          "Register now and start your driving education at BA Fahrschule.",
        cta_text: "Register Now",
        cta_link: "/anmeldung",
      },
      ar: {
        title: "مستعد لرخصة القيادة؟",
        subtitle:
          "سجل الآن وابدأ تعليم القيادة في مدرسة BA.",
        cta_text: "سجل الآن",
        cta_link: "/anmeldung",
      },
      uk: {
        title: "Готові до отримання прав?",
        subtitle:
          "Зареєструйтесь зараз і почніть навчання водінню в автошколі BA.",
        cta_text: "Зареєструватися",
        cta_link: "/anmeldung",
      },
      fr: {
        title: "Prêt pour le permis ?",
        subtitle:
          "Inscrivez-vous maintenant et commencez votre formation à la conduite chez BA Fahrschule.",
        cta_text: "S'inscrire",
        cta_link: "/anmeldung",
      },
    },
  },

  // ── Courses page ──
  {
    page: "courses",
    section: "hero",
    sort_order: 0,
    translations: {
      de: {
        title: "Unsere Führerscheinklassen",
        subtitle:
          "Finde die passende Führerscheinklasse für deine Bedürfnisse. Von PKW bis LKW — wir haben das richtige Angebot für dich.",
      },
      en: {
        title: "Our License Classes",
        subtitle:
          "Find the right license class for your needs. From cars to trucks — we have the right offer for you.",
      },
      ar: {
        title: "فئات رخص القيادة",
        subtitle:
          "اعثر على فئة الرخصة المناسبة لاحتياجاتك. من السيارات إلى الشاحنات — لدينا العرض المناسب لك.",
      },
      uk: {
        title: "Категорії водійських прав",
        subtitle:
          "Знайдіть відповідну категорію прав для ваших потреб. Від легкових до вантажних — у нас є правильна пропозиція для вас.",
      },
      fr: {
        title: "Nos catégories de permis",
        subtitle:
          "Trouvez la catégorie de permis adaptée à vos besoins. Des voitures aux camions — nous avons l'offre qu'il vous faut.",
      },
    },
  },

  // ── Team page ──
  {
    page: "team",
    section: "hero",
    sort_order: 0,
    translations: {
      de: {
        title: "Unser Team",
        subtitle:
          "Lerne unsere erfahrenen Fahrlehrer und das Team hinter BA Fahrschule kennen.",
      },
      en: {
        title: "Our Team",
        subtitle:
          "Meet our experienced driving instructors and the team behind BA Fahrschule.",
      },
      ar: {
        title: "فريقنا",
        subtitle:
          "تعرف على مدربي القيادة ذوي الخبرة والفريق خلف مدرسة BA لتعليم القيادة.",
      },
      uk: {
        title: "Наша команда",
        subtitle:
          "Познайомтеся з нашими досвідченими інструкторами та командою автошколи BA.",
      },
      fr: {
        title: "Notre équipe",
        subtitle:
          "Découvrez nos moniteurs de conduite expérimentés et l'équipe derrière BA Fahrschule.",
      },
    },
  },

  // ── Locations page ──
  {
    page: "locations",
    section: "hero",
    sort_order: 0,
    translations: {
      de: {
        title: "Unsere Standorte",
        subtitle:
          "Besuche uns an einem unserer 4 Standorte in Thüringen. Moderne Ausbildungseinrichtungen erwarten dich.",
      },
      en: {
        title: "Our Locations",
        subtitle:
          "Visit us at one of our 4 locations in Thuringia. Modern training facilities await you.",
      },
      ar: {
        title: "مواقعنا",
        subtitle:
          "قم بزيارتنا في أحد مواقعنا الأربعة في تورينغن. مرافق تدريب حديثة في انتظارك.",
      },
      uk: {
        title: "Наші локації",
        subtitle:
          "Відвідайте нас в одній з 4 локацій у Тюрингії. Сучасні навчальні приміщення чекають на вас.",
      },
      fr: {
        title: "Nos sites",
        subtitle:
          "Rendez-nous visite dans l'un de nos 4 sites en Thuringe. Des installations de formation modernes vous attendent.",
      },
    },
  },

  // ── Contact page ──
  {
    page: "contact",
    section: "hero",
    sort_order: 0,
    translations: {
      de: {
        title: "Kontakt",
        subtitle:
          "Wir sind für dich da. Schreib uns eine Nachricht oder ruf uns an — wir melden uns schnellstmöglich bei dir.",
      },
      en: {
        title: "Contact",
        subtitle:
          "We're here for you. Send us a message or give us a call — we'll get back to you as soon as possible.",
      },
      ar: {
        title: "اتصل بنا",
        subtitle:
          "نحن هنا من أجلك. أرسل لنا رسالة أو اتصل بنا — سنتواصل معك في أقرب وقت ممكن.",
      },
      uk: {
        title: "Контакти",
        subtitle:
          "Ми тут для вас. Напишіть нам або зателефонуйте — ми зв'яжемося з вами якнайшвидше.",
      },
      fr: {
        title: "Contact",
        subtitle:
          "Nous sommes là pour vous. Envoyez-nous un message ou appelez-nous — nous vous répondrons dans les plus brefs délais.",
      },
    },
  },

  // ── FAQ page ──
  {
    page: "faq",
    section: "hero",
    sort_order: 0,
    translations: {
      de: {
        title: "Häufig gestellte Fragen",
        subtitle:
          "Hier findest du Antworten auf die häufigsten Fragen rund um die Fahrausbildung bei BA Fahrschule.",
      },
      en: {
        title: "Frequently Asked Questions",
        subtitle:
          "Find answers to the most common questions about driving education at BA Fahrschule.",
      },
      ar: {
        title: "الأسئلة الشائعة",
        subtitle:
          "اعثر على إجابات للأسئلة الأكثر شيوعًا حول تعليم القيادة في مدرسة BA.",
      },
      uk: {
        title: "Часті запитання",
        subtitle:
          "Знайдіть відповіді на найпоширеніші запитання про навчання водінню в автошколі BA.",
      },
      fr: {
        title: "Questions fréquentes",
        subtitle:
          "Trouvez les réponses aux questions les plus fréquentes sur la formation à la conduite chez BA Fahrschule.",
      },
    },
  },
];

// ────────────────────────────────────────────────────────────────────────────
// 3. BRANCH UPDATES (slug + contact_email)
// ────────────────────────────────────────────────────────────────────────────

const branchUpdates = [
  {
    nameContains: "Erfurt",
    slug: "erfurt",
    contact_email: "erfurt@ba-fahrschule.de",
  },
  {
    nameContains: "Artern",
    slug: "artern",
    contact_email: "artern@ba-fahrschule.de",
  },
  {
    nameContains: "mmerda",
    slug: "soemmerda",
    contact_email: "soemmerda@ba-fahrschule.de",
  },
  {
    nameContains: "Frankenhausen",
    slug: "bad-frankenhausen",
    contact_email: "bad-frankenhausen@ba-fahrschule.de",
  },
];

// ────────────────────────────────────────────────────────────────────────────
// SEED FUNCTIONS
// ────────────────────────────────────────────────────────────────────────────

async function seedFaqs() {
  const totalPerLang: Record<string, number> = {};

  console.log(
    `  Seeding website FAQs (${faqData.length} items x ${LANGUAGES.length} languages)...`
  );

  // Delete existing seed FAQs for idempotency, then re-create
  await prisma.websiteFaq.deleteMany({
    where: { deleted_at: null },
  });

  const faqRecords: Array<{
    category: string;
    language: string;
    question: string;
    answer: string;
    sort_order: number;
    is_active: boolean;
  }> = [];

  for (const faq of faqData) {
    for (const lang of LANGUAGES) {
      const t = faq.translations[lang];
      faqRecords.push({
        category: faq.category,
        language: lang,
        question: t.question,
        answer: t.answer,
        sort_order: faq.sort_order,
        is_active: true,
      });
      totalPerLang[lang] = (totalPerLang[lang] ?? 0) + 1;
    }
  }

  await prisma.websiteFaq.createMany({ data: faqRecords });

  console.log(`  FAQs: ${faqRecords.length} created total.`);
  for (const lang of LANGUAGES) {
    console.log(`    ${lang}: ${totalPerLang[lang]} FAQs`);
  }
}

async function seedContentBlocks() {
  const totalPerLang: Record<string, { created: number; updated: number }> = {};

  console.log(
    `  Seeding website content blocks (${contentBlocks.length} blocks x ${LANGUAGES.length} languages)...`
  );

  for (const block of contentBlocks) {
    for (const lang of LANGUAGES) {
      const content = block.translations[lang];

      if (!totalPerLang[lang]) {
        totalPerLang[lang] = { created: 0, updated: 0 };
      }

      const result = await prisma.websiteContentBlock.upsert({
        where: {
          page_section_language: {
            page: block.page,
            section: block.section,
            language: lang,
          },
        },
        update: {
          content,
          sort_order: block.sort_order,
          status: ContentStatus.PUBLISHED,
          published_at: new Date(),
          deleted_at: null,
        },
        create: {
          page: block.page,
          section: block.section,
          language: lang,
          content,
          sort_order: block.sort_order,
          status: ContentStatus.PUBLISHED,
          published_at: new Date(),
        },
      });

      if (result.updated_at && result.updated_at > result.created_at) {
        totalPerLang[lang].updated++;
      } else {
        totalPerLang[lang].created++;
      }
    }
  }

  const totalCreated = Object.values(totalPerLang).reduce(
    (sum, v) => sum + v.created,
    0
  );
  const totalUpdated = Object.values(totalPerLang).reduce(
    (sum, v) => sum + v.updated,
    0
  );

  console.log(
    `  Content blocks: ${totalCreated} created, ${totalUpdated} updated (${contentBlocks.length * LANGUAGES.length} total).`
  );
  for (const lang of LANGUAGES) {
    const { created, updated } = totalPerLang[lang];
    console.log(`    ${lang}: ${created} created, ${updated} updated`);
  }
}

async function seedBranchSlugsAndEmails() {
  console.log("  Updating branch slugs and contact emails...");

  let totalUpdated = 0;

  for (const branch of branchUpdates) {
    const result = await prisma.branch.updateMany({
      where: {
        name: { contains: branch.nameContains },
        deleted_at: null,
      },
      data: {
        slug: branch.slug,
        contact_email: branch.contact_email,
      },
    });
    totalUpdated += result.count;
    if (result.count > 0) {
      console.log(
        `    Updated ${result.count} branch(es) matching "${branch.nameContains}" -> slug="${branch.slug}", email="${branch.contact_email}"`
      );
    } else {
      console.log(
        `    No branch found matching "${branch.nameContains}" — skipped.`
      );
    }
  }

  console.log(`  Branches: ${totalUpdated} updated total.`);
}

async function seedWebsiteSettings() {
  console.log("  Seeding website settings (singleton)...");

  const existing = await prisma.websiteSettings.findFirst();

  const settingsData = {
    default_contact_email: "info@ba-fahrschule.de",
    default_contact_phone: "+49 361 7101 4601",
    whatsapp_number: "+4936171014601",
    whatsapp_message:
      "Hallo, ich interessiere mich für die Fahrausbildung bei BA Fahrschule.",
    whatsapp_enabled: true,
    meta_title_suffix: " | BA Fahrschule",
    ga4_measurement_id: null,
  };

  if (existing) {
    await prisma.websiteSettings.update({
      where: { id: existing.id },
      data: settingsData,
    });
    console.log("  Website settings updated.");
  } else {
    await prisma.websiteSettings.create({ data: settingsData });
    console.log("  Website settings created.");
  }
}

// ────────────────────────────────────────────────────────────────────────────
// MAIN
// ────────────────────────────────────────────────────────────────────────────

export async function seedWebsiteContent() {
  console.log("\n🌱 Seeding website content from ba-fahrschule.de...");

  await seedFaqs();
  await seedContentBlocks();
  await seedBranchSlugsAndEmails();
  await seedWebsiteSettings();

  console.log("✅ Website content seeding complete!\n");
}

// Allow running standalone: npx tsx prisma/seeds/website-content-seed.ts
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  seedWebsiteContent()
    .then(() => {
      console.log("Website content seeding completed.");
      process.exit(0);
    })
    .catch((error) => {
      console.error("Website content seeding failed:", error);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
