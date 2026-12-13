// Short, offline labels for the checker, map, practice, library and brief.
// These are draft interface translations, never the wording of a warning.
window.AlertGapActionCopy = (() => {
  // The order of the controls below matches the English data-i18n keys.
  const keys = [
    "How to use this page", "Your area and language", "Pick a warning",
    "English original", "The meaning matches", "Report a problem",
    "Pick a county", "Search", "Check understanding", "Listen",
    "Add a translation", "Browse translations", "Submit for review",
    "Back to the map", "Print or save as PDF"
  ];
  const rows = [
    "zh-Hans|如何使用本页|您的地区和语言|选择预警|英文原文|意思一致|报告问题|选择县|搜索|检查理解情况|收听|添加翻译|浏览翻译|提交审核|返回地图|打印或另存为 PDF",
    "zh-Hant|如何使用本頁|您的地區和語言|選擇警報|英文原文|意思一致|回報問題|選擇郡|搜尋|檢查理解程度|聆聽|新增翻譯|瀏覽翻譯|送交審核|返回地圖|列印或另存為 PDF",
    "de|So nutzen Sie diese Seite|Ihr Gebiet und Ihre Sprache|Warnung auswählen|Englisches Original|Die Bedeutung stimmt überein|Problem melden|County auswählen|Suchen|Verständnis prüfen|Anhören|Übersetzung hinzufügen|Übersetzungen ansehen|Zur Prüfung einreichen|Zurück zur Karte|Drucken oder als PDF speichern",
    "ht|Kijan pou w sèvi ak paj sa a|Zòn ou ak lang ou|Chwazi yon alèt|Tèks orijinal la an anglè|Sans lan menm|Rapòte yon pwoblèm|Chwazi yon konte|Chèche|Tcheke sa w konprann|Koute|Ajoute yon tradiksyon|Gade tradiksyon yo|Voye pou yo verifye|Retounen sou kat la|Enprime oswa anrejistre kòm PDF",
    "haw|Pehea e hoʻohana ai i kēia ʻaoʻao|Kou wahi a me kāu ʻōlelo|E koho i ʻōlelo aʻoaʻo|Ke kumu ma ka ʻōlelo Pelekānia|Ua like ka manaʻo|E hōʻike i kahi pilikia|E koho i kalana|E ʻimi|E nānā i kou maopopo|E hoʻolohe|E hoʻohui i ka unuhi|E nānā i nā unuhi|E hoʻouna no ka loiloi|E hoʻi i ka palapala ʻāina|E paʻi a i ʻole e mālama ma ke ʻano he PDF",
    "hi|इस पेज का उपयोग कैसे करें|आपका क्षेत्र और भाषा|चेतावनी चुनें|मूल अंग्रेज़ी पाठ|अर्थ समान है|समस्या बताएँ|काउंटी चुनें|खोजें|अपनी समझ जाँचें|सुनें|अनुवाद जोड़ें|अनुवाद देखें|समीक्षा के लिए भेजें|नक्शे पर लौटें|प्रिंट करें या PDF के रूप में सहेजें",
    "hmn|Kev siv nplooj ntawv no|Koj cheeb tsam thiab koj hom lus|Xaiv ib lo lus ceeb toom|Cov ntawv Askiv qub|Lub ntsiab lus zoo ib yam|Qhia qhov teeb meem|Xaiv ib lub cheeb nroog|Tshawb nrhiav|Kuaj seb koj puas nkag siab|Mloog|Ntxiv ib qho lus txhais|Saib cov lus txhais|Xa mus rau luag tshuaj xyuas|Rov mus rau daim ntawv qhia|Luam tawm lossis khaws ua PDF",
    "it|Come usare questa pagina|La tua zona e la tua lingua|Scegli un avviso|Originale in inglese|Il significato è lo stesso|Segnala un problema|Scegli una contea|Cerca|Verifica la comprensione|Ascolta|Aggiungi una traduzione|Sfoglia le traduzioni|Invia per la revisione|Torna alla mappa|Stampa o salva come PDF",
    "ja|このページの使い方|地域と言語|警報を選択|英語の原文|意味が一致している|問題を報告|郡を選択|検索|理解度を確認|音声で聞く|翻訳を追加|翻訳一覧を見る|確認を依頼|地図に戻る|印刷または PDF で保存",
    "ko|이 페이지 사용법|내 지역 및 언어|경보 선택|영어 원문|의미가 같습니다|문제 신고|카운티 선택|검색|이해도 확인|듣기|번역 추가|번역 둘러보기|검토 요청|지도로 돌아가기|인쇄 또는 PDF로 저장",
    "mh|Wāween kōjerbale peij in|Jikin im kajin eo am|Kālet juon kōjjeļā|Jeje eo jinoin ilo kajin Pālle|Ejja juon wōt meļeļe eo|Kōjjeļā kōn juon apañ|Kālet juon county|Kabuk|Etale am meļeļe|Roñjake|Kobaik juon ukōt|Lale ukōt ko|Jilkintok ñan etale|Rọ̄ọl ñan māp eo|Būriin ak kōjparoke āinwōt PDF",
    "nv|Díí naaltsoos bee naʼanishí|Nihikéyah dóó nizaad|Haneʼ tʼááłáʼígíí|Bilagáana bizaad|Tʼáá ákótʼéego ání|Ádahwiisʼáanii baa náhólneʼ|County tʼááłáʼígíí|Bíkanítá|Níł bééhózinísh?|Yíítsʼą́ą́ʼ|Saad bee áńdaalneʼ łáʼ baa níłʼį́|Saad bee áńdaalneʼ yíníłtaʼ|Baa áháyą́ą́ biniiyé náʼííłʼaah|Kéyah beʼelyaaígíí bikʼijįʼ|Naaltsoos bikááʼ áníléí dóóʼ daatsʼí PDF",
    "pt|Como usar esta página|Sua área e seu idioma|Escolha um alerta|Original em inglês|O sentido é o mesmo|Informar um problema|Escolha um condado|Pesquisar|Verificar se entendeu|Ouvir|Adicionar uma tradução|Ver traduções|Enviar para revisão|Voltar ao mapa|Imprimir ou salvar como PDF",
    "ru|Как пользоваться этой страницей|Ваш район и язык|Выберите оповещение|Оригинал на английском|Смысл совпадает|Сообщить о проблеме|Выберите округ|Найти|Проверить понимание|Прослушать|Добавить перевод|Посмотреть переводы|Отправить на проверку|Вернуться к карте|Распечатать или сохранить в PDF",
    "sm|Auala e faaaogā ai lenei itulau|Lou nofoaga ma lau gagana|Filifili se lapataʻiga|Uluaʻi tusitusiga i le gagana Peretania|E tutusa le uiga|Lipoti se faafitauli|Filifili se itumalo|Suʻe|Siaki lou malamalama|Faalogo|Faaopoopo se faaliliuga|Vaʻai i faaliliuga|Auina atu mo le siakiina|Toe foʻi i le faafanua|Lolomi pe teu o se PDF",
    "so|Sida loo isticmaalo boggan|Deegaankaaga iyo luqaddaada|Dooro digniin|Qoraalka asalka ah ee Ingiriisiga|Macnuhu waa isku mid|Soo sheeg dhibaato|Dooro degmo|Raadi|Hubi fahamkaaga|Dhegayso|Ku dar turjumaad|Eeg turjumaadaha|U dir in la hubiyo|Ku noqo khariidadda|Daabac ama u kaydi PDF ahaan",
    "tl|Paano gamitin ang pahinang ito|Ang iyong lugar at wika|Pumili ng babala|Orihinal na teksto sa Ingles|Pareho ang kahulugan|Mag-ulat ng problema|Pumili ng county|Maghanap|Suriin ang iyong pagkaunawa|Makinig|Magdagdag ng salin|Tingnan ang mga salin|Ipadala para masuri|Bumalik sa mapa|I-print o i-save bilang PDF",
    "ur|یہ صفحہ کیسے استعمال کریں|آپ کا علاقہ اور زبان|انتباہ منتخب کریں|اصل انگریزی متن|مطلب ایک ہی ہے|مسئلہ بتائیں|کاؤنٹی منتخب کریں|تلاش کریں|اپنی سمجھ جانچیں|سنیں|ترجمہ شامل کریں|تراجم دیکھیں|جائزے کے لیے بھیجیں|نقشے پر واپس جائیں|پرنٹ کریں یا PDF کے طور پر محفوظ کریں",
    "vi|Cách dùng trang này|Khu vực và ngôn ngữ của bạn|Chọn cảnh báo|Bản gốc tiếng Anh|Ý nghĩa giống nhau|Báo lỗi|Chọn quận|Tìm kiếm|Kiểm tra mức độ hiểu|Nghe|Thêm bản dịch|Xem các bản dịch|Gửi để xem xét|Quay lại bản đồ|In hoặc lưu dưới dạng PDF"
  ];
  const result = {};
  for (const row of rows) {
    const [code, ...labels] = row.split("|");
    // If a label is missing, use the normal fallback instead of mislabelling a control.
    if (labels.length !== keys.length || labels.some(label => !label.trim())) continue;
    result[code] = Object.fromEntries(keys.map((key, i) => [key, labels[i]]));
  }
  return result;
})();
