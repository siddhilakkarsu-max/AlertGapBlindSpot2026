// Interface copy for the simpler home page, menu and "How to use this page" boxes.
// Rows are ordered Ilocano, Spanish, Arabic (like site-copy.js); French is separate below.
// AI-assisted, like the rest of the interface translations: they need review by fluent speakers.
// Text without an entry here falls back to English, and the page says so.
window.AlertGapHomeCopy = {
  "Home": ["Umuna a panid", "Inicio", "الرئيسية"],
  "See an alert": ["Kitaen ti ballaag", "Ver una alerta", "عرض تنبيه"],
  "Translate": ["Ipatarus", "Traducir", "ترجمة"],
  "How to use this page": ["Kasano nga usaren daytoy a panid", "Cómo usar esta página", "كيفية استخدام هذه الصفحة"],
  "Who will emergency alerts still miss?": ["Siasino ti saan latta a maabot dagiti ballaag ti emerhensia?", "¿A quién seguirán sin llegar las alertas de emergencia?", "من الذي لن تصله تنبيهات الطوارئ بعد؟"],
  "Your county": ["Ti kondadom", "Tu condado", "مقاطعتك"],
  "Type your county, e.g. Maui": ["Isuratmo ti kondadom, kas koma Maui", "Escribe tu condado, p. ej., Maui", "اكتب مقاطعتك، مثل ماوي"],
  "Show me": ["Ipakita", "Mostrar", "اعرض"],
  "New here? Try an example:": ["Baro ka ditoy? Padasem ti pagarigan:", "¿Primera vez? Prueba un ejemplo:", "جديد هنا؟ جرّب مثالًا:"],
  "Don't know your county? Find it by town or ZIP code": ["Diam ammo ti kondadom? Biruken babaen iti ili wenno ZIP", "¿No sabes tu condado? Búscalo por localidad o código postal", "لا تعرف مقاطعتك؟ ابحث عنها بالبلدة أو الرمز البريدي"],
  "What you can do here": ["Dagiti maaramidmo ditoy", "Qué puedes hacer aquí", "ما يمكنك فعله هنا"],
  "Translate an alert": ["Ipatarus ti ballaag", "Traducir una alerta", "ترجمة تنبيه"],
  "Warnings right now": ["Dagiti agdama a ballaag", "Alertas actuales", "التنبيهات الحالية"],
  "Brief for officials": ["Report para kadagiti opisial", "Informe para autoridades", "ملخص للمسؤولين"],
  "Warnings right now for your county": ["Dagiti agdama a ballaag iti kondadom", "Alertas actuales en tu condado", "التنبيهات الحالية في مقاطعتك"],
  "All weather warnings now in counties with a gap": ["Amin a ballaag ti paniempo ita kadagiti kondado nga adda kurangna", "Todas las alertas del tiempo actuales en condados con brecha", "جميع تنبيهات الطقس الحالية في المقاطعات ذات الفجوة"],
  "About {n} people": ["Agarup {n} a tattao", "Unas {n} personas", "نحو {n} شخص"],
  "Few or none": ["Bassit wenno awan", "Pocas o ninguna", "قليلون أو لا أحد"],
  "Census estimate": ["Pattapatta ti Senso", "Estimación del censo", "تقدير التعداد"],
  "See the alert they'd get": ["Kitaen ti ballaag a maawatda", "Ver la alerta que recibirían", "عرض التنبيه الذي سيصلهم"],
  "Help translate": ["Tumulong nga agipatarus", "Ayudar a traducir", "ساعد في الترجمة"],
  "More details about this county": ["Ad-adu a detalye maipapan iti daytoy a kondado", "Más detalles de este condado", "مزيد من التفاصيل عن هذه المقاطعة"],
  "Your language": ["Ti pagsasaom", "Tu idioma", "لغتك"],
  "Save as my county and language": ["Idulin a kondado ken pagsasaok", "Guardar como mi condado e idioma", "حفظ كمقاطعتي ولغتي"],
  "Language named by local sources": ["Pagsasao a nadakamat dagiti lokal a gubuayan", "Idioma citado por fuentes locales", "لغة ذكرتها مصادر محلية"],
  "Show it in this language": ["Ipakita iti daytoy a pagsasao", "Mostrarla en este idioma", "اعرضه بهذه اللغة"],
  "Language you read": ["Pagsasao a mabasam", "Idioma que lees", "اللغة التي تقرؤها"],
  "Language you're translating into": ["Pagsasao a pangipatarusam", "Idioma al que traduces", "اللغة التي تترجم إليها"]
};
window.AlertGapHomeFrench = {
  "Home": "Accueil",
  "See an alert": "Voir une alerte",
  "Translate": "Traduire",
  "Site language": "Langue du site",
  "How to use this page": "Comment utiliser cette page",
  "Who will emergency alerts still miss?": "Qui les alertes d’urgence n’atteindront-elles toujours pas ?",
  "Your county": "Votre comté",
  "Type your county, e.g. Maui": "Tapez votre comté, p. ex. Maui",
  "Show me": "Afficher",
  "New here? Try an example:": "Première visite ? Essayez un exemple :",
  "Don't know your county? Find it by town or ZIP code": "Vous ne connaissez pas votre comté ? Cherchez par localité ou code postal",
  "What you can do here": "Ce que vous pouvez faire ici",
  "Translate an alert": "Traduire une alerte",
  "Warnings right now": "Alertes en cours",
  "Brief for officials": "Note pour les autorités",
  "Warnings right now for your county": "Alertes en cours dans votre comté",
  "All weather warnings now in counties with a gap": "Toutes les alertes météo en cours dans les comtés concernés",
  "About {n} people": "Environ {n} personnes",
  "Few or none": "Peu ou aucune",
  "Census estimate": "Estimation du recensement",
  "See the alert they'd get": "Voir l’alerte qu’ils recevraient",
  "Help translate": "Aider à traduire",
  "More details about this county": "Plus de détails sur ce comté",
  "Your language": "Votre langue",
  "Save as my county and language": "Enregistrer comme mon comté et ma langue",
  "Language named by local sources": "Langue citée par des sources locales",
  "Show it in this language": "L’afficher dans cette langue",
  "Language you read": "Langue que vous lisez",
  "Language you're translating into": "Langue vers laquelle vous traduisez"
};
if (window.AlertLocale) {
  AlertLocale.addRows(window.AlertGapHomeCopy);
  AlertLocale.add({ fr: window.AlertGapHomeFrench });
}
