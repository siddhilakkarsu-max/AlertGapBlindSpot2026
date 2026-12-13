// Welcome-page interface. The English and Spanish warning excerpts retain the FCC wording.
(() => {
  const rows = {
    "Welcome to AlertGap": ["Naragsak nga idadanonmo iti AlertGap", "Te damos la bienvenida a AlertGap", "مرحبًا بك في AlertGap", "Bienvenue sur AlertGap"],
    "Why more translations are needed": ["Apay a masapul ti ad-adu a patarus","Por qué hacen falta más traducciones","لماذا نحتاج إلى مزيد من الترجمات","Pourquoi il faut davantage de traductions"],
    "The 18 U.S. federal warning templates leave out languages spoken in some communities.": ["Adda dagiti pagsasao kadagiti komunidad a saan a karaman kadagiti 18 a pagwadan ti ballaag ti pederal a gobierno ti Estados Unidos.","Los 18 modelos federales de alerta de EE. UU. dejan fuera idiomas que se hablan en algunas comunidades.","لا تشمل نماذج التحذير الفدرالية الأمريكية الثمانية عشر بعض اللغات المستخدمة في المجتمعات المحلية.","Les 18 modèles d’alerte fédéraux américains ne couvrent pas certaines langues parlées localement."],
    "About {total} U.S. residents speak limited English and use a language outside the planned templates. About {high} of them live in counties FEMA rates at relatively high or very high disaster risk.": ["Agarup {total} nga agnaed iti Estados Unidos ti bassit ti panagsaoda iti Ingles ken agus-usar iti pagsasao a saan a karaman kadagiti naiplano a pagwadan. Agarup {high} kadakuada ti agnaed kadagiti kondado a naikeddeng ti FEMA a nangato wenno nangato unay ti peggad ti didigra.","Se estima que {total} residentes de EE. UU. hablan poco inglés y usan un idioma que queda fuera de los modelos previstos. Unos {high} viven en condados donde FEMA califica el riesgo de desastre como relativamente alto o muy alto.","يُقدّر عدد سكان الولايات المتحدة الذين يتحدثون الإنجليزية بدرجة محدودة ويستخدمون لغة لا تشملها النماذج المقررة بنحو {total}. ويعيش نحو {high} منهم في مقاطعات تصنف فيها الوكالة الفدرالية لإدارة الطوارئ مخاطر الكوارث بأنها مرتفعة نسبيًا أو مرتفعة جدًا.","Environ {total} habitants des États-Unis parlent peu anglais et utilisent une langue absente des modèles prévus. Environ {high} d’entre eux habitent dans des comtés où la FEMA juge le risque de catastrophe relativement élevé ou très élevé."],
    "Couldn’t load the estimates. Reopen this section to try again.": ["Saan a maala dagiti pattapatta. Lukatam manen daytoy a paset tapno padasem manen.","No se pudieron cargar las estimaciones. Vuelve a abrir esta sección para intentarlo de nuevo.","تعذّر تحميل التقديرات. أعد فتح هذا القسم للمحاولة مرة أخرى.","Impossible de charger les estimations. Rouvrez cette section pour réessayer."],
    "Read the national estimates and sources": ["Basaem dagiti nailian a pattapatta ken pagtaudanda","Ver las estimaciones nacionales y sus fuentes","اقرأ التقديرات الوطنية ومصادرها","Consulter les estimations nationales et leurs sources"],
    "Skip to content": ["Mapan iti linaon", "Saltar al contenido", "انتقل إلى المحتوى", "Aller au contenu"],
    "Emergency alerts,": ["Dagiti ballaag iti emerhensia,", "Alertas de emergencia,", "تنبيهات الطوارئ", "Les alertes d’urgence,"],
    "in your language.": ["iti pagsasaom.", "en tu idioma.", "بلغتك.", "dans votre langue."],
    "Choose your U.S. county to read current weather alerts. Translations appear when available.": [
      "Piliem ti kondadom iti Estados Unidos tapno basaem dagiti agdama a ballaag maipapan iti paniempo. Makitam ti patarus no adda.",
      "Elige tu condado de EE. UU. para leer las alertas meteorológicas actuales. Verás la traducción cuando esté disponible.",
      "اختر مقاطعتك في الولايات المتحدة لقراءة تنبيهات الطقس الحالية. تظهر الترجمات عند توفرها.",
      "Choisissez votre comté aux États-Unis pour lire les alertes météo en cours. Les traductions s’affichent lorsqu’elles sont disponibles."
    ],
    "View local alerts": ["Kitaen dagiti lokal a ballaag", "Ver alertas locales", "عرض التنبيهات المحلية", "Voir les alertes locales"],
    "Explore other tools": ["Kitaen dagiti dadduma nga alikamen", "Explorar otras herramientas", "استكشف الأدوات الأخرى", "Découvrir les autres outils"],
    "Demo only": ["Pagwadan laeng", "Solo demostración", "مثال توضيحي فقط", "Démonstration seulement"],
    "Tsunami warning": ["Ballaag maipapan iti tsunami", "Aviso de tsunami", "تحذير من تسونامي", "Alerte de tsunami"],
    "What would you like to do?": ["Ania ti kayatmo nga aramiden?", "¿Qué quieres hacer?", "ماذا تريد أن تفعل؟", "Que souhaitez-vous faire ?"],
    "Compare a demo warning in two languages and report unclear wording.": ["Idilig ti pagwadan a ballaag iti dua a pagsasao ket ipadamag dagiti saan a nalawag a sasao.", "Compara una alerta de ejemplo en dos idiomas e indica qué palabras son poco claras.", "قارن تنبيهًا تجريبيًا بلغتين وأبلغ عن أي عبارة غير واضحة.", "Comparez un exemple d’alerte en deux langues et signalez les passages peu clairs."],
    "See which U.S. counties may need warnings in more languages.": ["Kitaem no ania dagiti kondado iti Estados Unidos a mabalin a makasapul kadagiti ballaag iti ad-adu a pagsasao.", "Consulta qué condados de EE. UU. podrían necesitar alertas en más idiomas.", "تعرّف على المقاطعات الأمريكية التي قد تحتاج إلى تنبيهات بلغات إضافية.", "Repérez les comtés des États-Unis qui pourraient avoir besoin d’alertes dans davantage de langues."],
    "Try a U.S. demo warning and check that you understand the instructions.": ["Padasem ti pagwadan a ballaag iti Estados Unidos ket kitaem no maawatam dagiti bilin.", "Prueba una alerta ficticia de EE. UU. y comprueba si entiendes las instrucciones.", "جرّب تحذيرًا افتراضيًا أمريكيًا وتحقّق من فهمك للتعليمات.", "Essayez une alerte américaine fictive et vérifiez que vous en comprenez les consignes."],
    "Try a demo outside the U.S.": ["Padasem ti pagwadan iti ruar ti Estados Unidos", "Probar un ejemplo fuera de EE. UU.", "جرّب مثالًا خارج الولايات المتحدة", "Essayer un exemple hors des États-Unis"],
    "Country or area": ["Pagilian wenno lugar", "País o zona", "البلد أو المنطقة", "Pays ou territoire"],
    "Couldn’t load all countries. Reopen this list to try again.": ["Saan a naipakita amin a pagilian. Lukatam manen ti listaan tapno padasem manen.", "No se pudieron cargar todos los países. Vuelve a abrir la lista para intentarlo de nuevo.", "تعذّر تحميل جميع البلدان. افتح القائمة مرة أخرى لإعادة المحاولة.", "Impossible de charger tous les pays. Rouvrez la liste pour réessayer."],
    "Choose a country": ["Piliem ti pagilian", "Elige un país", "اختر بلدًا", "Choisissez un pays"],
    "Open demo warning": ["Lukatan ti pagwadan a ballaag", "Abrir la alerta de ejemplo", "افتح التنبيه التجريبي", "Ouvrir l’alerte de démonstration"],
    "Find warning translations and see which ones still need a reviewer.": ["Biruken dagiti patarus ti ballaag ken kitaen no ania dagiti masapul pay a sukimaten.", "Busca traducciones de avisos y descubre cuáles quedan por revisar.", "ابحث عن ترجمات التحذيرات واطّلع على ما يحتاج منها إلى مراجعة.", "Trouvez des traductions d’alertes et voyez lesquelles restent à vérifier."],
    "Read or print a national report. County reports are available on the gap map.": ["Basaem wenno iprintam ti nailian a report. Adda dagiti report ti kondado iti mapa.", "Lee o imprime un informe nacional. Encontrarás los informes de cada condado en el mapa de cobertura.", "اقرأ التقرير الوطني أو اطبعه. تقارير المقاطعات متاحة على خريطة التغطية.", "Lisez ou imprimez le rapport national. Retrouvez les rapports par comté sur la carte de couverture."],
    "Where it works": ["Sadino ti pakaaramatanna", "Dónde funciona", "مناطق التغطية", "Zones couvertes"],
    "Source of the demo wording (FCC)": ["Gubuayan ti teksto ti pagwadan (FCC)", "Fuente del texto del ejemplo (FCC)", "مصدر نص المثال (FCC)", "Source du texte de l’exemple (FCC)"]
  };
  window.AlertGapSiteCopy = rows;
  window.AlertGapFrenchCopy = {
    Main: "Navigation principale", Language: "Langue", "Site language": "Langue du site", "Gap map": "Carte des besoins",
    "Translation library": "Bibliothèque de traductions", About: "À propos",
    "Check a translation": "Vérifier une traduction", "Gap brief": "Résumé de couverture",
    "Practice alert": "Alerte d’exercice",
    ...Object.fromEntries(Object.entries(rows).map(([key, row]) => [key, row[3]]))
  };
})();
