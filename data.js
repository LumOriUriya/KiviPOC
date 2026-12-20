// KIVI: a fictional Nordic sauna house (Lumou sector demo: spa). No address, no phone number, no real names.
// "LumOU DB" (Supabase). The anon key is public by design; RLS lets anon read available sessions and insert bookings only.
window.DB = {
  url: "https://hjlxuihsfsmnypzvrpwr.supabase.co",
  key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhqbHh1aWhzZnNtbnlwenZycHdyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMTUwMjMsImV4cCI6MjExMTg5MTAyM30.Y1mDdNGX3MtqXDED7kO2zLrP9juIHU2zxB2YaG1a4V4",
  schema: "kivi",
};

// Contact for the accessibility statement and privacy page. A placeholder is never shown.
window.SITE = { email: "accessibility@example.com", a11yChecked: "2026-12-18" };
window.isPlaceholder = (s) => !s || /example|sample|placeholder|test@|הדוגמה|примерн|المثال/i.test(String(s));

// Fallback for kivi.sessions (the site works before setup.sql is run). Same rows as the seed in supabase/setup.sql.
// unit: "pair" = the price is for two people, "person" = per person, "from" = gift card from this amount.
window.SESSIONS = [
  { slug: "private", sort: 1, price: 380, unit: "pair", available: true,
    name: { en: "Private sauna", he: "סאונה פרטית", ru: "Частная сауна", ar: "ساونا خاصة" },
    line: { en: "The whole house for two, for two hours.", he: "כל הבית לשניים, לשעתיים.", ru: "Весь дом на двоих, на два часа.", ar: "البيت كله لشخصين، لساعتين." },
    included: {
      en: ["The cedar sauna and the cold plunge, just for you", "Towels, robes and slippers", "Water and a pot of herbal tea"],
      he: ["סאונת הארז והטבילה הקרה, רק בשבילכם", "מגבות, חלוקים וכפכפים", "מים וקנקן תה צמחים"],
      ru: ["Кедровая сауна и холодная купель только для вас", "Полотенца, халаты и тапочки", "Вода и чайник травяного чая"],
      ar: ["ساونا الأرز والغطس البارد لكما وحدكما", "مناشف وأرواب وشباشب", "ماء وإبريق شاي أعشاب"],
    },
    duration: { en: "2 hours", he: "שעתיים", ru: "2 часа", ar: "ساعتان" } },
  { slug: "plunge", sort: 2, price: 240, unit: "person", available: true,
    name: { en: "Sauna and cold plunge", he: "סאונה וטבילה קרה", ru: "Сауна и холодная купель", ar: "ساونا وغطس بارد" },
    line: { en: "Heat, cold and rest, in a small shared group.", he: "חום, קור ומנוחה, בקבוצה קטנה ומשותפת.", ru: "Жар, холод и отдых в небольшой группе.", ar: "حرارة وبرودة وراحة، في مجموعة صغيرة مشتركة." },
    included: {
      en: ["Two rounds of sauna and cold plunge", "A towel and a robe", "Water by the rest room"],
      he: ["שני סבבים של סאונה וטבילה קרה", "מגבת וחלוק", "מים ליד חדר המנוחה"],
      ru: ["Два круга сауны и холодной купели", "Полотенце и халат", "Вода у комнаты отдыха"],
      ar: ["جولتان من الساونا والغطس البارد", "منشفة وروب", "ماء بجانب غرفة الراحة"],
    },
    duration: { en: "90 minutes", he: "90 דקות", ru: "90 минут", ar: "90 دقيقة" } },
  { slug: "evening", sort: 3, price: 320, unit: "person", available: true,
    name: { en: "Evening ritual with tea", he: "טקס ערב עם תה", ru: "Вечерний ритуал с чаем", ar: "طقس مسائي مع الشاي" },
    line: { en: "Three slow rounds, then tea by the fire.", he: "שלושה סבבים איטיים, ואז תה ליד האש.", ru: "Три неспешных круга, затем чай у огня.", ar: "ثلاث جولات هادئة، ثم شاي بجانب النار." },
    included: {
      en: ["Three rounds of heat, cold and rest", "A towel, a robe and slippers", "Herbal tea and dried fruit by the fire"],
      he: ["שלושה סבבים של חום, קור ומנוחה", "מגבת, חלוק וכפכפים", "תה צמחים ופירות יבשים ליד האש"],
      ru: ["Три круга жара, холода и отдыха", "Полотенце, халат и тапочки", "Травяной чай и сухофрукты у огня"],
      ar: ["ثلاث جولات من الحرارة والبرودة والراحة", "منشفة وروب وشبشب", "شاي أعشاب وفواكه مجففة بجانب النار"],
    },
    duration: { en: "2½ hours", he: "שעתיים וחצי", ru: "2,5 часа", ar: "ساعتان ونصف" } },
  { slug: "gift", sort: 4, price: 240, unit: "from", available: true,
    name: { en: "Gift card", he: "כרטיס מתנה", ru: "Подарочная карта", ar: "بطاقة هدية" },
    line: { en: "Any session, for someone who needs an evening off.", he: "כל אחד מהמפגשים, למי שצריך ערב חופש.", ru: "Любой сеанс для того, кому нужен свободный вечер.", ar: "أي جلسة، لمن يحتاج إلى أمسية راحة." },
    included: {
      en: ["Choose the session or an amount", "Sent by email as a printable card", "They book a date that suits them"],
      he: ["בוחרים מפגש או סכום", "נשלח במייל ככרטיס להדפסה", "המקבל קובע תאריך שנוח לו"],
      ru: ["Выберите сеанс или сумму", "Отправляем по почте как карту для печати", "Получатель сам выбирает дату"],
      ar: ["اختاروا الجلسة أو المبلغ", "تُرسل بالبريد الإلكتروني كبطاقة للطباعة", "يحجز صاحبها الموعد الذي يناسبه"],
    },
    duration: { en: "Valid for 12 months", he: "בתוקף ל־12 חודשים", ru: "Действует 12 месяцев", ar: "صالحة لمدة 12 شهرًا" } },
];

// Scroll film: hold 1 (s1), clip k1, hold 2 (s2), clip k2, hold 3 (s3). 121 frames per clip (24 fps, 5 s).
// Frames live in sprite atlases of 8 (4 x 2): film/d = 1920x1080 per frame, film/m = 608x1080 (9:16 crop on the focal points).
// The clip frames were warped in tools/assets.py so that each clip's last frame lines up with its 4K still.
// hold: share of the viewport height each hold lasts.
window.FILM = { frames: 121, hold: { d: 0.26, m: 0.24 } };  // short holds: most of the scroll is moving footage; the holds loop live video
