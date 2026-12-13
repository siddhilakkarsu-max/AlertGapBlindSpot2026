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

// Main page text (added with the merged welcome page). Same order: Ilocano, Spanish, Arabic; French below.
window.AlertGapMainPageCopy = {
 "AlertGap: emergency alerts in your language": [
  "AlertGap: dagiti ballaag ti emerhensia iti pagsasaom",
  "AlertGap: alertas de emergencia en tu idioma",
  "AlertGap: تنبيهات الطوارئ بلغتك"
 ],
 "Emergency alerts,": [
  "Dagiti ballaag iti emerhensia,",
  "Alertas de emergencia,",
  "تنبيهات الطوارئ"
 ],
 "in your language.": [
  "iti pagsasaom.",
  "en tu idioma.",
  "بلغتك."
 ],
 "Demo only": [
  "Pagwadan laeng",
  "Solo demostración",
  "مثال توضيحي فقط"
 ],
 "Tsunami warning": [
  "Ballaag maipapan iti tsunami",
  "Aviso de tsunami",
  "تحذير من تسونامي"
 ],
 "From June 2028, US phone alerts will come in English and 13 other languages. Millions of people speak a language that still won't be covered. AlertGap shows where they live and helps communities translate and check the alerts.": [
  "Manipud Hunio 2028, dagiti ballaag iti telepono iti Estados Unidos ket iti Ingles ken 13 a sabali a pagsasao. Minilion a tattao ti agsasao iti pagsasao a saan latta a mairaman. Ipakita ti AlertGap no sadino ti pagtaenganda ken tulongan na dagiti komunidad a mangipatarus ken mangsukimat kadagiti ballaag.",
  "Desde junio de 2028, las alertas telefónicas de EE. UU. llegarán en inglés y en otros 13 idiomas. Millones de personas hablan un idioma que seguirá sin estar incluido. AlertGap muestra dónde viven y ayuda a las comunidades a traducir y revisar las alertas.",
  "اعتبارًا من يونيو 2028 ستصل تنبيهات الهاتف في الولايات المتحدة بالإنجليزية و13 لغة أخرى. ويتحدث ملايين الأشخاص لغة لن تشملها هذه التنبيهات. يُظهر AlertGap أماكن سكنهم ويساعد المجتمعات على ترجمة التنبيهات ومراجعتها."
 ],
 "Find your county": [
  "Biruken ti kondadom",
  "Busca tu condado",
  "ابحث عن مقاطعتك"
 ],
 "Key facts": [
  "Kangrunaan a kinapudno",
  "Datos clave",
  "حقائق رئيسية"
 ],
 "people with limited English speak a language the 2028 alerts won't cover": ["a tattao a saan unay a makasarita iti Ingles ti agsasao iti pagsasao a saan a mairaman kadagiti ballaag ti 2028", "personas con poco inglés hablan un idioma que las alertas de 2028 no incluirán", "شخص لا يتقنون الإنجليزية ويتحدثون لغة لن تشملها تنبيهات 2028"],
 "of them live in counties with high disaster risk": [
  "kadakuada ti agnaed kadagiti kondado a nangato ti peggad ti didigra",
  "de ellas viven en condados con alto riesgo de desastres",
  "منهم يعيشون في مقاطعات عالية الخطورة"
 ],
 "official alert messages to translate and check": ["opisial a mensahe ti ballaag a maipatarus ken masukimat", "mensajes oficiales de alerta para traducir y revisar", "رسالة تنبيه رسمية للترجمة والمراجعة"],
 "What a warning looks like on a phone, in your language.": [
  "No kasano ti panagparang ti ballaag iti telepono, iti pagsasaom.",
  "Cómo se ve una alerta en el teléfono, en tu idioma.",
  "كيف يظهر التحذير على الهاتف بلغتك."
 ],
 "Read a translated warning and say whether it's right.": [
  "Basaem ti naipatarus a ballaag ket ibagam no umiso.",
  "Lee una alerta traducida y di si es correcta.",
  "اقرأ تحذيرًا مترجمًا وقل هل هو صحيح."
 ],
 "Translate an official warning. Two other speakers review it.": [
  "Ipatarusmo ti opisial a ballaag. Dua a sabali a makasarita ti mangsukimat.",
  "Traduce una alerta oficial. Otras dos personas la revisan.",
  "ترجم تحذيرًا رسميًا. يراجعه متحدثان آخران."
 ],
 "Active weather warnings for your county.": [
  "Dagiti agdama a ballaag ti paniempo iti kondadom.",
  "Alertas meteorológicas activas en tu condado.",
  "تحذيرات الطقس النشطة في مقاطعتك."
 ],
 "A printable page for your county's emergency manager.": [
  "Panid a mabalin a mai-print para iti manager ti emerhensia ti kondadom.",
  "Una página para imprimir para el responsable de emergencias de tu condado.",
  "صفحة قابلة للطباعة لمسؤول الطوارئ في مقاطعتك."
 ],
 "Every county, shaded by who the alerts will miss.": [
  "Tunggal kondado, nakolor segun no siasino ti saan a maabot dagiti ballaag.",
  "Cada condado, coloreado según a quién no llegarán las alertas.",
  "كل مقاطعة ملوّنة بحسب من لن تصلهم التنبيهات."
 ]
};
window.AlertGapMainPageFrench = {
 "AlertGap: emergency alerts in your language": "AlertGap : les alertes d’urgence dans votre langue",
 "Emergency alerts,": "Les alertes d’urgence,",
 "in your language.": "dans votre langue.",
 "Demo only": "Démonstration seulement",
 "Tsunami warning": "Alerte de tsunami",
 "From June 2028, US phone alerts will come in English and 13 other languages. Millions of people speak a language that still won't be covered. AlertGap shows where they live and helps communities translate and check the alerts.": "Dès juin 2028, les alertes téléphoniques aux États-Unis seront diffusées en anglais et dans 13 autres langues. Des millions de personnes parlent une langue qui restera exclue. AlertGap montre où elles vivent et aide les communautés à traduire et vérifier les alertes.",
 "Find your county": "Trouvez votre comté",
 "Key facts": "Chiffres clés",
 "people with limited English speak a language the 2028 alerts won't cover": "personnes parlant peu l’anglais utilisent une langue que les alertes de 2028 n’incluront pas",
 "of them live in counties with high disaster risk": "d’entre elles vivent dans des comtés à risque élevé",
 "official alert messages to translate and check": "messages d’alerte officiels à traduire et vérifier",
 "What a warning looks like on a phone, in your language.": "À quoi ressemble une alerte sur un téléphone, dans votre langue.",
 "Read a translated warning and say whether it's right.": "Lisez une alerte traduite et dites si elle est juste.",
 "Translate an official warning. Two other speakers review it.": "Traduisez une alerte officielle. Deux autres locuteurs la vérifient.",
 "Active weather warnings for your county.": "Alertes météo en cours dans votre comté.",
 "A printable page for your county's emergency manager.": "Une page à imprimer pour le responsable des urgences de votre comté.",
 "Every county, shaded by who the alerts will miss.": "Chaque comté, coloré selon qui les alertes n’atteindront pas."
};
if (window.AlertLocale) {
  AlertLocale.addRows(window.AlertGapMainPageCopy);
  AlertLocale.add({ fr: window.AlertGapMainPageFrench });
}
