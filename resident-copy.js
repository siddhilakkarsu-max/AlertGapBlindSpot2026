// Interface labels only and alert messages keep their agency wording
(() => {
  const rows = {
    "Issued":["Naipablaak","Emitido","وقت الإصدار","Émis le"],
    "Full alert":["Kompleto a ballaag","Aviso completo","التنبيه الكامل","Alerte complète"],
    "What":["Ania","Qué","ماذا","Quoi"],
    "Where":["Sadino","Dónde","أين","Où"],
    "When":["Kaano","Cuándo","متى","Quand"],
    "Impacts":["Dagiti epekto","Efectos","التأثيرات","Conséquences"],
    "Additional details":["Dadduma pay a detalye","Más detalles","تفاصيل إضافية","Précisions"],
    "What to do":["Ti aramiden","Qué hacer","ما يجب فعله","Que faire"],
    "Weather alert":["Ballaag ti paniempo","Alerta meteorológica","تنبيه جوي","Alerte météo"],
    "Translation unavailable in {language}.":["Saan a magun-od ti patarus iti {language}.","Traducción no disponible en {language}.","الترجمة غير متاحة باللغة المحددة ({language}).","Traduction indisponible en {language}."],
    "This area will open next time.":["Daytoy a lugar ti lukatan iti sumaruno a panagbisita.","Esta zona se abrirá la próxima vez.","ستفتح هذه المنطقة في الزيارة القادمة.","Ce lieu s’ouvrira à votre prochaine visite."],
    "Forget this area":["Lipaten daytoy a lugar","Olvidar esta zona","إزالة هذه المنطقة","Oublier ce lieu"],
    "Live alerts in your language":["Dagiti agdama a ballaag iti pagsasaom","Alertas en tu idioma","تنبيهات مباشرة بلغتك","Alertes en cours dans votre langue"],
    "See current weather warnings and available translations for your U.S. county.":["Kitaen dagiti agdama a ballaag ti paniempo ken dagiti magun-od a patarus para iti kondadom idiay Estados Unidos.","Consulta los avisos meteorológicos de tu condado en EE. UU. y las traducciones disponibles.","اطّلع على تنبيهات الطقس الحالية لمقاطعتك في الولايات المتحدة والترجمات المتاحة.","Consultez les alertes météo en cours pour votre comté aux États-Unis et les traductions disponibles."],
    "Warning source":["Pagtaudan dagiti ballaag","Fuente de los avisos","مصدر التنبيهات","Source des alertes"],
    "Read warnings":["Basaen dagiti ballaag","Leer los avisos","قراءة التنبيهات","Lire les alertes"],
    "Show languages":["Ipakita dagiti pagsasao","Mostrar idiomas","عرض اللغات","Afficher les langues"],
    "Pick a language or type your own.":["Pumili iti pagsasao wenno i-type ti pagsasaom.","Elige un idioma o escribe el tuyo.","اختر لغة أو اكتب اسم لغتك.","Choisissez une langue ou saisissez la vôtre."],
    "Skip to live alerts":["Mapan kadagiti agdama a ballaag","Ir a las alertas actuales","انتقل إلى التنبيهات الحالية","Aller aux alertes en cours"],
    "Find weather warnings from the U.S. National Weather Service.":["Kitaen dagiti ballaag ti U.S. National Weather Service maipapan iti paniempo.","Consulta los avisos del Servicio Meteorológico Nacional de EE. UU.","اطّلع على تحذيرات هيئة الأرصاد الجوية الوطنية الأمريكية.","Consultez les alertes du service météorologique national des États-Unis."],
    "Choose an area":["Pumili iti lugar","Elige una zona","اختر منطقة","Choisissez un lieu"],
    "Type your county name":["Isurat ti nagan ti kondadom","Escribe el nombre de tu condado","اكتب اسم مقاطعتك","Saisissez le nom de votre comté"],
    "e.g. Adams County, Illinois":["kas pagarigan, Adams County, Illinois","p. ej., Adams County, Illinois","مثال: Adams County, Illinois","p. ex. Adams County, Illinois"],
    "Loading counties…":["Mailuklukat dagiti kondado…","Cargando condados…","جارٍ تحميل المقاطعات…","Chargement des comtés…"],
    "Try again":["Padasen manen","Volver a intentar","حاول مجددًا","Réessayer"],
    "Change area":["Baliwan ti lugar","Cambiar zona","تغيير المنطقة","Changer de lieu"],
    "Saved areas":["Dagiti naidulin a lugar","Zonas guardadas","المناطق المحفوظة","Lieux enregistrés"],
    "Go to saved areas":["Mapan kadagiti naidulin a lugar","Ir a zonas guardadas","انتقل إلى المناطق المحفوظة","Aller aux lieux enregistrés"],
    "Choose an area and save it here.":["Pumili iti lugar ket idulin ditoy.","Elige una zona y guárdala aquí.","اختر منطقة واحفظها هنا.","Choisissez un lieu et enregistrez-le ici."],
    "Add an area":["Manginayon iti lugar","Añadir una zona","إضافة منطقة","Ajouter un lieu"],
    "Save area":["Idulin ti lugar","Guardar zona","حفظ المنطقة","Enregistrer le lieu"],
    "Remove saved area":["Ikkaten ti naidulin a lugar","Quitar zona guardada","إزالة المنطقة المحفوظة","Retirer le lieu enregistré"],
    "Changes are unsaved.":["Saan pay a naidulin dagiti panagbalbaliw.","Hay cambios sin guardar.","لم تُحفظ التغييرات بعد.","Modifications à enregistrer."],
    "Saved for this visit only.":["Naidulin para laeng iti daytoy a panagbisita.","Guardado solo para esta visita.","حُفظت لهذه الزيارة فقط.","Enregistré pour cette visite seulement."],
    "Active alerts: {count}":["Dagiti agdama a ballaag: {count}","Alertas activas: {count}","التنبيهات السارية: {count}","Alertes en cours : {count}"],
    "Checking alerts…":["Suksukimaten dagiti ballaag…","Consultando alertas…","جارٍ التحقق من التنبيهات…","Recherche d’alertes…"],
    "Alerts unavailable":["Saan a magun-od dagiti ballaag","Alertas no disponibles","التنبيهات غير متاحة","Alertes indisponibles"],
    "Could not remove this area. Try again.":["Saan a naikkat daytoy a lugar. Padasem manen.","No se pudo quitar esta zona. Inténtalo otra vez.","تعذرت إزالة هذه المنطقة. حاول مرة أخرى.","Impossible de retirer ce lieu. Réessayez."],
    "Keep current area":["Pagtalinaeden ti napili a lugar","Mantener la zona actual","الاحتفاظ بالمنطقة الحالية","Garder ce lieu"],
    "National Weather Service":["National Weather Service","Servicio Meteorológico Nacional","هيئة الأرصاد الجوية الوطنية الأمريكية","Service météorologique national des États-Unis"],
    "Local evacuation orders may come from a different agency.":["Mabalin nga aggapu iti sabali nga ahensia dagiti lokal a bilin nga agbakwit.","Las órdenes locales de evacuación pueden venir de otra autoridad.","قد تصدر أوامر الإخلاء المحلية من جهة أخرى.","Les ordres d’évacuation locaux peuvent venir d’une autre autorité."],
    "Active weather alerts for {county}.":["Dagiti agdama a ballaag ti paniempo para iti {county}.","Avisos meteorológicos activos para {county}.","تنبيهات الطقس السارية في {county}.","Alertes météo en cours pour {county}."],
    "No active weather alerts found for {county}.":["Awan ti nasarakan nga agdama a ballaag ti paniempo para iti {county}.","No se encontraron avisos meteorológicos activos para {county}.","لم نعثر على تنبيهات طقس سارية في {county}.","Aucune alerte météo en cours trouvée pour {county}."],
    "Showing warnings from the last check.":["Dagitoy ti ballaag manipud iti naudi a panangsukimat.","Se muestran los avisos de la última consulta.","هذه التنبيهات من آخر تحديث.","Alertes affichées lors de la dernière vérification."],
    "Selected for this visit.":["Napili para iti daytoy a panagbisita.","Selección para esta visita.","تم اختيار المكان لهذه الزيارة.","Lieu sélectionné pour cette visite."],
    "No county found. Try a different spelling.":["Awan ti nasarakan a kondado. Padasem ti sabali a panangisurat.","No se encontró el condado. Prueba otra forma de escribirlo.","لم نجد المقاطعة. جرّب تهجئة أخرى.","Aucun comté trouvé. Essayez une autre orthographe."],
    "Add a state to narrow the list.":["Inayon ti estado tapno bumassit ti listaan.","Añade el estado para acortar la lista.","أضف اسم الولاية لتضييق نطاق البحث.","Ajoutez un État pour raccourcir la liste."],
    "This county link is unknown. Choose a county below.":["Saan a nailasin ti kondado iti daytoy a silpo. Pumili iti kondado iti baba.","No se reconoce el condado del enlace. Elige uno abajo.","لم نتعرّف على المقاطعة في الرابط. اختر مقاطعة أدناه.","Le comté indiqué dans ce lien est inconnu. Choisissez un comté ci-dessous."],
    "The county list could not load.":["Saan a naikarga ti listaan dagiti kondado.","No se pudo cargar la lista de condados.","تعذّر تحميل قائمة المقاطعات.","La liste des comtés n’a pas pu se charger."]
  };
  const french = Object.fromEntries(Object.entries(rows).map(([key,translations]) => [key,translations[3]]));
  if (window.AlertLocale) {
    AlertLocale.addRows(rows);
    AlertLocale.add({fr:french});
  } else {
    Object.assign(window.AlertGapSiteCopy, rows);
    Object.assign(window.AlertGapFrenchCopy, french);
  }
})();
