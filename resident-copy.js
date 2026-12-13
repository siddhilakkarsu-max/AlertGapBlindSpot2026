// Interface labels only. Alert messages retain their original agency wording.
(() => {
  const rows = {
    "Skip to live alerts":["Mapan kadagiti agdama a ballaag","Ir a las alertas actuales","انتقل إلى التنبيهات الحالية","Aller aux alertes en cours"],
    "Find weather warnings from the U.S. National Weather Service.":["Kitaen dagiti ballaag ti U.S. National Weather Service maipapan iti paniempo.","Consulta los avisos del Servicio Meteorológico Nacional de EE. UU.","اطّلع على تحذيرات هيئة الأرصاد الجوية الوطنية الأمريكية.","Consultez les alertes du service météorologique national des États-Unis."],
    "Choose an area":["Pumili iti lugar","Elige una zona","اختر منطقة","Choisissez un lieu"],
    "Type your county name":["Isurat ti nagan ti kondadom","Escribe el nombre de tu condado","اكتب اسم مقاطعتك","Saisissez le nom de votre comté"],
    "e.g. Adams County, Illinois":["kas pagarigan, Adams County, Illinois","p. ej., Adams County, Illinois","مثال: Adams County, Illinois","p. ex. Adams County, Illinois"],
    "Loading counties…":["Mailuklukat dagiti kondado…","Cargando condados…","جارٍ تحميل المقاطعات…","Chargement des comtés…"],
    "Try again":["Padasen manen","Volver a intentar","حاول مجددًا","Réessayer"],
    "Change area":["Baliwan ti lugar","Cambiar zona","تغيير المنطقة","Changer de lieu"],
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
