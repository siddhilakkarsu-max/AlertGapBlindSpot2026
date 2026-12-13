// Welcome-page interface. The English and Spanish warning excerpts retain the FCC wording.
(() => {
  const rows = {
    "Welcome to AlertGap": ["Naragsak nga idadanonmo iti AlertGap", "Te damos la bienvenida a AlertGap", "مرحبًا بك في AlertGap", "Bienvenue sur AlertGap"],
    "Skip to content": ["Mapan iti linaon", "Saltar al contenido", "انتقل إلى المحتوى", "Aller au contenu"],
    "Emergency alerts,": ["Dagiti ballaag iti emerhensia,", "Alertas de emergencia,", "تنبيهات الطوارئ", "Les alertes d’urgence,"],
    "in your language.": ["iti pagsasaom.", "en tu idioma.", "بلغتك.", "dans votre langue."],
    "Read local U.S. weather warnings and see translations when available. Help your community check the wording so people know what to do.": [
      "Basaem dagiti lokal a ballaag maipapan iti paniempo iti Estados Unidos ken dagiti patarus no adda. Tulongam ti komunidadmo a mangsukimat iti pannakaisao tapno ammo dagiti tattao ti aramidenda.",
      "Lee los avisos meteorológicos locales de Estados Unidos y sus traducciones cuando estén disponibles. Ayuda a tu comunidad a revisar el texto para que la gente sepa qué hacer.",
      "اقرأ تحذيرات الطقس المحلية في الولايات المتحدة واطّلع على ترجماتها عند توفرها. ساعد مجتمعك على مراجعة الصياغة حتى يعرف الناس ما يجب فعله.",
      "Consultez les alertes météo locales aux États-Unis et leurs traductions disponibles. Aidez votre communauté à vérifier le texte pour que chacun sache quoi faire."
    ],
    "View local alerts": ["Kitaen dagiti lokal a ballaag", "Ver alertas locales", "عرض التنبيهات المحلية", "Voir les alertes locales"],
    "Explore the gap map": ["Kitaen ti mapa dagiti kurang a ballaag", "Explorar el mapa de cobertura", "استكشف خريطة التغطية", "Explorer la carte de couverture"],
    "Demo only": ["Pagwadan laeng", "Solo demostración", "مثال توضيحي فقط", "Démonstration seulement"],
    "Tsunami warning": ["Ballaag maipapan iti tsunami", "Aviso de tsunami", "تحذير من تسونامي", "Alerte de tsunami"],
    "Help close the language gap": ["Tumulong a mangpabassit iti kurang a patarus", "Ayuda a que las alertas lleguen en más idiomas", "ساعد في إتاحة التنبيهات بمزيد من اللغات", "Aidez à rendre les alertes accessibles dans plus de langues"],
    "Compare a demo warning with the original and suggest clearer wording.": ["Idilig ti patarus ti pagwadan a ballaag iti orihinal ket isingasing ti nalawlawag a pannakaisao.", "Compara una traducción de ejemplo con el original y sugiere un texto más claro.", "قارن ترجمة تحذير توضيحي بالنص الأصلي واقترح صياغة أوضح.", "Comparez la traduction d’un exemple avec le texte original et proposez une formulation plus claire."],
    "Find warning translations and see which ones still need a reviewer.": ["Biruken dagiti patarus ti ballaag ken kitaen no ania dagiti masapul pay a sukimaten.", "Busca traducciones de avisos y descubre cuáles quedan por revisar.", "ابحث عن ترجمات التحذيرات واطّلع على ما يحتاج منها إلى مراجعة.", "Trouvez des traductions d’alertes et voyez lesquelles restent à vérifier."],
    "See where U.S. counties need warnings in more languages.": ["Kitaen no sadino kadagiti kondado ti Estados Unidos ti agkasapulan iti ballaag iti ad-adu a pagsasao.", "Consulta qué condados de Estados Unidos necesitan avisos en más idiomas.", "اطّلع على المقاطعات الأمريكية التي تحتاج إلى تحذيرات بلغات إضافية.", "Découvrez quels comtés américains ont besoin d’alertes dans davantage de langues."],
    "Where it works": ["Sadino ti pakaaramatanna", "Dónde funciona", "مناطق التغطية", "Zones couvertes"],
    "Source of the demo wording (FCC)": ["Gubuayan ti teksto ti pagwadan (FCC)", "Fuente del texto del ejemplo (FCC)", "مصدر نص المثال (FCC)", "Source du texte de l’exemple (FCC)"]
  };
  window.AlertGapSiteCopy = rows;
  window.AlertGapFrenchCopy = {
    Main: "Navigation principale", Language: "Langue", "Site language": "Langue du site", "Gap map": "Carte de couverture",
    "Translation library": "Bibliothèque de traductions", About: "À propos",
    "Check a translation": "Vérifier une traduction", "Gap brief": "Rapport de couverture",
    "Practice alert": "Alerte d’exercice",
    ...Object.fromEntries(Object.entries(rows).map(([key, row]) => [key, row[3]]))
  };
})();
