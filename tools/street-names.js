// Streets with made-up names, about forms, keys and errors, in the language of each country, and how a number goes with
// them. The names of the same place in both scripts are in the same order.
//
// None of them was in OpenStreetMap, in the countries of its language, on 2026-12-26.
//
// Some languages only have a few plain names, such as "Example Street" or "Test Street". They are the ones that we could
// not write better: be, fo, hy, ka, km, lo, mn, mt, my, so, tg, tk and uz.

const list = (names) => names.split("|");

export const STREETS = {
  ar: {
    write: "{n} {street}",
    names: list(
      "شارع الزر الأزرق|شارع البيانات التجريبية|ميدان النموذج|شارع المفتاح المفقود|شارع الفاصلة المنقوطة|شارع مؤشر الفأرة|" +
        "شارع العنوان الخيالي|شارع المتغيرات|شارع رسالة الخطأ",
    ),
  },
  az: {
    write: "{street} {n}",
    names: list(
      "Mavi Düymə küçəsi|Test Məlumatları küçəsi|İtmiş Düymə küçəsi|Nöqtəli Vergül küçəsi|Uydurma küçəsi|" +
        "Dəyişən küçəsi|Nümunə küçəsi",
    ),
  },
  be: {
    write: "{street}, {n}",
    names: list("вул. Прыкладная|вул. Тэставая|вул. Выдуманая"),
    latin: list("vul. Prykladnaja|vul. Testavaja|vul. Vydumanaja"),
  },
  bg: {
    write: "{street} {n}",
    names: list(
      "ул. „Синият бутон“|ул. „Тестови данни“|пл. „Формуляр“|ул. „Изгубеният клавиш“|ул. „Точка и запетая“|" +
        "ул. „Курсор“|ул. „Измислена“|ул. „Променлива“|ул. „Съобщение за грешка“",
    ),
    latin: list(
      "ul. Siniyat buton|ul. Testovi danni|pl. Formulyar|ul. Izgubeniyat klavish|ul. Tochka i zapetaya|" +
        "ul. Kursor|ul. Izmislena|ul. Promenliva|ul. Saobshtenie za greshka",
    ),
  },
  bs: {
    write: "{street} {n}",
    names: list(
      "Ulica plavog dugmeta|Ulica testnih podataka|Trg obrazaca|Put izgubljene tipke|Ulica tačke sa zarezom|" +
        "Izmišljena ulica|Ulica varijabli|Ulica poruke o grešci",
    ),
  },
  ca: {
    write: "{street}, {n}",
    names: list(
      "Carrer del Botó Blau|Avinguda de les Dades Falses|Plaça del Formulari|Carrer de la Tecla Perduda|" +
        "Carrer del Punt i Coma|Carrer Inventat|Carrer de la Variable|Carrer de l'Exemple",
    ),
  },
  cs: {
    write: "{street} {n}",
    names: list(
      "Modrého tlačítka|Testovacích dat|Náměstí formulářů|Ztracené klávesy|Středníková|Kurzorová|Smyšlená|Proměnná|" +
        "Chybového hlášení|Ukázkových dat",
    ),
  },
  da: {
    write: "{street} {n}",
    names: list(
      "Blåknapsgade|Testdatavej|Formularpladsen|Semikolongade|Markørvej|Den Opdigtede Vej|Variabelvej|" +
        "Fejlmeddelelsesvej|Eksempeldatavej",
    ),
  },
  de: {
    write: "{street} {n}",
    names: list(
      "Straße des blauen Knopfes|Allee der falschen Daten|Platz des Formulars|Weg der verlorenen Taste|" +
        "Testdatenstraße|Strichpunktweg|Platzhalterstraße|Mauszeigerweg|Fantasieadressenweg|Variablenallee|" +
        "Fehlermeldungsgasse",
    ),
  },
  el: {
    write: "{street} {n}",
    names: list(
      "Οδός Γαλάζιου Κουμπιού|Οδός Δοκιμαστικών Δεδομένων|Πλατεία Φόρμας|Οδός Χαμένου Πλήκτρου|Οδός Άνω Τελείας|" +
        "Οδός Δρομέα|Οδός Φανταστική|Οδός Μεταβλητής|Οδός Παραδείγματος",
    ),
    latin: list(
      "Odos Galaziou Koumpiou|Odos Dokimastikon Dedomenon|Plateia Formas|Odos Chamenou Pliktrou|Odos Ano Teleias|" +
        "Odos Dromea|Odos Fantastiki|Odos Metavlitis|Odos Paradeigmatos",
    ),
  },
  en: {
    write: "{n} {street}",
    names: list(
      "Example Data Street|Blue Button Road|Lost Key Lane|Test Data Lane|Semicolon Street|Placeholder Road|" +
        "Imaginary Address Road|Variable Name Way|Error Message Avenue|Empty Form Square|Mouse Cursor Court",
    ),
  },
  es: {
    write: "{street} {n}",
    names: list(
      "Calle del Botón Azul|Avenida de los Datos Falsos|Plaza del Formulario|Calle de la Tecla Perdida|" +
        "Avenida del Punto y Coma|Calle Sin Nombre Real|Paseo de la Variable|Calle de los Datos de Prueba|" +
        "Calle del Mensaje de Error|Travesía del Cursor",
    ),
  },
  et: {
    write: "{street} {n}",
    names: list(
      "Näidisandmete tänav|Sinise Nupu tänav|Vormiväljak|Semikooloni tänav|Kursori tee|Väljamõeldud tänav|" +
        "Muutuja tänav|Veateate tänav",
    ),
  },
  fa: {
    write: "{street}، پلاک {n}",
    names: list(
      "خیابان دکمه آبی|خیابان داده‌های آزمایشی|میدان فرم|خیابان کلید گمشده|خیابان نقطه ویرگول|خیابان نشانگر|" +
        "خیابان خیالی|خیابان متغیر|خیابان پیام خطا",
    ),
  },
  fi: {
    write: "{street} {n}",
    names: list(
      "Sinisennapinkatu|Testidatantie|Lomakeaukio|Puolipisteenkatu|Kursorinkuja|Keksitynosoitteentie|" +
        "Muuttujankatu|Virheilmoituksentie|Esimerkkitiedonkatu",
    ),
  },
  fo: { write: "{street} {n}", names: list("Dømisgøta|Royndargøta") },
  fr: {
    write: "{n} {street}",
    names: list(
      "rue du Bouton Bleu|avenue des Données Fictives|place du Formulaire|rue de la Touche Perdue|" +
        "rue du Point-Virgule|boulevard du Curseur|rue de l'Adresse Inventée|chemin de la Variable|" +
        "rue du Message d'Erreur|allée du Jeu d'Essai",
    ),
  },
  he: {
    write: "{street} {n}",
    names: list(
      "רחוב הכפתור הכחול|רחוב נתוני הבדיקה|כיכר הטופס|רחוב המקש האבוד|רחוב נקודה ופסיק|רחוב הסמן|" +
        "רחוב הכתובת הדמיונית|רחוב המשתנים|רחוב הודעת השגיאה",
    ),
    latin: list(
      "Rehov HaKaftor HaKahol|Rehov Netunei HaBdika|Kikar HaTofes|Rehov HaMakash HaAvud|Rehov Nekuda VePsik|" +
        "Rehov HaSaman|Rehov HaKtovet HaDimyonit|Rehov HaMishtanim|Rehov Hodaat HaShgia",
    ),
  },
  hr: {
    write: "{street} {n}",
    names: list(
      "Ulica plavog gumba|Ulica testnih podataka|Trg obrazaca|Put izgubljene tipke|Ulica točke sa zarezom|" +
        "Izmišljena ulica|Ulica varijabli|Ulica poruke o pogrešci|Put pokazivača",
    ),
  },
  hu: {
    write: "{street} {n}.",
    names: list(
      "Kék Gomb utca|Tesztadat utca|Űrlap tér|Elveszett Billentyű utca|Pontosvessző utca|Kurzor köz|" +
        "Kitalált utca|Változó utca|Hibaüzenet utca|Mintaadat út",
    ),
  },
  hy: {
    write: "{street} {n}",
    names: list("Օրինակի փողոց|Փորձնական փողոց|Երևակայական փողոց"),
    latin: list("Orinaki poghots|Pordznakan poghots|Yerevakayakan poghots"),
  },
  id: {
    write: "{street} No. {n}",
    names: list(
      "Jalan Tombol Biru|Jalan Data Uji|Jalan Formulir Kosong|Jalan Tuts Hilang|Jalan Titik Koma|Gang Kursor|" +
        "Jalan Alamat Fiktif|Jalan Variabel|Jalan Pesan Kesalahan",
    ),
  },
  is: {
    write: "{street} {n}",
    names: list(
      "Bláhnappsgata|Prófunargata|Eyðublaðatorg|Semikommustígur|Bendilsvegur|Ímyndunarvegur|Dæmagata|Villuboðagata",
    ),
  },
  it: {
    write: "{street} {n}",
    names: list(
      "Via del Bottone Blu|Viale dei Dati Finti|Piazza del Modulo Vuoto|Via del Tasto Perduto|" +
        "Via del Punto e Virgola|Via dell'Indirizzo Inventato|Via della Variabile|Corso del Cursore|" +
        "Via del Messaggio di Errore|Vicolo dei Dati di Prova",
    ),
  },
  ka: {
    write: "{street} {n}",
    names: list("ნიმუშის ქუჩა|სატესტო ქუჩა|მაგალითის ქუჩა"),
    latin: list("Nimushis Kucha|Satesto Kucha|Magalitis Kucha"),
  },
  km: { write: "{n} {street}", names: list("ផ្លូវគំរូ|ផ្លូវសាកល្បង|ផ្លូវឧទាហរណ៍") },
  ko: {
    write: "{street} {n}",
    names: list(
      "파란버튼로|테스트데이터로|빈양식길|잃어버린키길|세미콜론로|커서길|가상주소로|변수로|오류메시지길|예시데이터로",
    ),
    writeLatin: "{n} {street}",
    latin: list(
      "Paranbeoteun-ro|Teseuteudeiteo-ro|Binyangsik-gil|Irheobeorinki-gil|Semikollon-ro|Keoseo-gil|" +
        "Gasangjuso-ro|Byeonsu-ro|Oryumesiji-gil|Yesideiteo-ro",
    ),
  },
  lo: { write: "{street} {n}", names: list("ຖະໜົນຕົວຢ່າງ|ຖະໜົນທົດລອງ|ຖະໜົນທົດສອບ") },
  lt: {
    write: "{street} {n}",
    names: list(
      "Mėlynojo Mygtuko g.|Bandomųjų Duomenų g.|Kabliataškio g.|Žymeklio g.|Išgalvotoji g.|Kintamojo g.|" +
        "Klaidos Pranešimo g.|Pavyzdžio g.",
    ),
  },
  lv: {
    write: "{street} {n}",
    names: list(
      "Zilās Pogas iela|Testa Datu iela|Semikola iela|Kursora iela|Izdomātā iela|Mainīgā iela|" +
        "Kļūdas Paziņojuma iela|Parauga iela",
    ),
  },
  mk: {
    write: "{street} бр. {n}",
    names: list(
      "ул. Сино Копче|ул. Пробни Податоци|ул. Точка и Запирка|ул. Измислена|ул. Порака за Грешка|ул. Примерна",
    ),
    writeLatin: "{street} br. {n}",
    latin: list(
      "ul. Sino Kopche|ul. Probni Podatoci|ul. Tochka i Zapirka|ul. Izmislena|ul. Poraka za Greshka|ul. Primerna",
    ),
  },
  mn: {
    write: "{street} {n}",
    names: list("Жишээ гудамж|Туршилтын гудамж|Загвар гудамж"),
    latin: list("Jishee gudamj|Turshiltyn gudamj|Zagvar gudamj"),
  },
  ms: {
    write: "{n}, {street}",
    names: list(
      "Jalan Butang Biru|Jalan Data Ujian|Jalan Borang Kosong|Jalan Kekunci Hilang|Jalan Koma Bertitik|" +
        "Lorong Kursor|Jalan Alamat Rekaan|Jalan Pemboleh Ubah|Jalan Mesej Ralat",
    ),
  },
  mt: { write: "{n}, {street}", names: list("Triq il-Buttuna l-Blu|Triq l-Eżempju|Triq il-Prova") },
  my: { write: "အမှတ် {n}၊ {street}", names: list("နမူနာလမ်း|စမ်းသပ်လမ်း|ဥပမာလမ်း") },
  nl: {
    write: "{street} {n}",
    names: list(
      "Blauweknopstraat|Nepdatalaan|Formulierplein|Verlorentoetsweg|Puntkommastraat|Verzonnenadresweg|" +
        "Variabelenlaan|Cursorpad|Foutmeldingstraat|Voorbeeldgegevensstraat",
    ),
  },
  no: {
    write: "{street} {n}",
    names: list(
      "Blåknappgata|Testdataveien|Skjemaplassen|Semikolongata|Markørveien|Den oppdiktede veien|Variabelveien|" +
        "Feilmeldingsveien|Eksempeldataveien",
    ),
  },
  pl: {
    write: "{street} {n}",
    names: list(
      "ul. Niebieskiego Przycisku|ul. Danych Testowych|pl. Formularza|ul. Zgubionego Klawisza|ul. Średnikowa|" +
        "ul. Kursora|ul. Zmyślona|ul. Zmiennej|ul. Komunikatu o Błędzie|ul. Przykładowych Danych",
    ),
  },
  pt: {
    write: "{street}, {n}",
    names: list(
      "Rua do Botão Azul|Avenida dos Dados Falsos|Praça do Formulário|Rua da Tecla Perdida|" +
        "Rua do Ponto e Vírgula|Rua Inventada|Rua da Variável|Travessa do Cursor|Rua da Mensagem de Erro|" +
        "Rua dos Dados de Exemplo",
    ),
  },
  ro: {
    write: "{street} nr. {n}",
    names: list(
      "Strada Butonului Albastru|Strada Datelor de Test|Piața Formularului|Strada Tastei Pierdute|" +
        "Strada Punctului și Virgulei|Strada Cursorului|Strada Inventată|Strada Variabilei|" +
        "Strada Mesajului de Eroare|Strada Datelor Fictive",
    ),
  },
  ru: {
    write: "{street}, д. {n}",
    names: list(
      "ул. Синей Кнопки|ул. Тестовых Данных|пл. Пустой Формы|ул. Потерянной Клавиши|ул. Точки с Запятой|" +
        "пер. Курсора|ул. Вымышленная|ул. Переменных|ул. Сообщения об Ошибке|ул. Пробных Записей",
    ),
    writeLatin: "{street}, d. {n}",
    latin: list(
      "ul. Siney Knopki|ul. Testovykh Dannykh|pl. Pustoy Formy|ul. Poteryannoy Klavishi|ul. Tochki s Zapyatoy|" +
        "per. Kursora|ul. Vymyshlennaya|ul. Peremennykh|ul. Soobshcheniya ob Oshibke|ul. Probnykh Zapisey",
    ),
  },
  sk: {
    write: "{street} {n}",
    names: list(
      "Modrého tlačidla|Testovacích údajov|Námestie formulárov|Strateného klávesu|Bodkočiarková|Kurzorová|" +
        "Vymyslená|Premenná|Chybového hlásenia|Ukážkových údajov",
    ),
  },
  sl: {
    write: "{street} {n}",
    names: list(
      "Ulica modrega gumba|Ulica testnih podatkov|Trg obrazcev|Pot izgubljene tipke|Ulica podpičja|" +
        "Izmišljena ulica|Ulica spremenljivk|Ulica sporočila o napaki",
    ),
  },
  so: { write: "{street} {n}", names: list("Jidka Tusaalaha|Jidka Tijaabada") },
  sq: {
    write: "{street}, nr. {n}",
    names: list(
      "Rruga e Butonit Blu|Rruga e Provës|Sheshi i Formularit|Rruga e Pikëpresjes|Rruga e Kursorit|" +
        "Rruga e Trilluar|Rruga e Shembullit",
    ),
  },
  sr: {
    write: "{street} {n}",
    names: list(
      "Улица плавог дугмета|Улица пробних података|Трг образаца|Пут изгубљеног тастера|Улица тачке и зареза|" +
        "Измишљена улица|Улица променљивих|Улица поруке о грешци",
    ),
    latin: list(
      "Ulica plavog dugmeta|Ulica probnih podataka|Trg obrazaca|Put izgubljenog tastera|Ulica tačke i zareza|" +
        "Izmišljena ulica|Ulica promenljivih|Ulica poruke o grešci",
    ),
  },
  sv: {
    write: "{street} {n}",
    names: list(
      "Blåknappsgatan|Testdatavägen|Formulärtorget|Semikolongatan|Muspekarvägen|Påhittade gatan|Variabelgatan|" +
        "Felmeddelandegatan|Exempeldatagatan|Tangentgränd",
    ),
  },
  tg: {
    write: "{street}, {n}",
    names: list("кӯчаи Намунавӣ|кӯчаи Озмоишӣ|кӯчаи Мисол"),
    latin: list("kuchai Namunavi|kuchai Ozmoishi|kuchai Misol"),
  },
  th: {
    write: "{n} {street}",
    names: list(
      "ถนนปุ่มสีน้ำเงิน|ถนนข้อมูลทดสอบ|ถนนแบบฟอร์ม|ถนนแป้นพิมพ์ที่หายไป|ถนนอัฒภาค|ถนนเคอร์เซอร์|ถนนในจินตนาการ|" +
        "ถนนตัวแปร|ถนนข้อความผิดพลาด|ถนนข้อมูลตัวอย่าง",
    ),
  },
  tk: { write: "{street} {n}", names: list("Mysal köçesi|Nusga köçesi|Synag köçesi") },
  tr: {
    write: "{street} No: {n}",
    names: list(
      "Mavi Düğme Sokak|Test Verisi Caddesi|Form Meydanı|Kayıp Tuş Sokak|Noktalı Virgül Sokak|İmleç Caddesi|" +
        "Hayali Adres Sokak|Değişken Sokak|Hata Mesajı Sokak|Örnek Veri Caddesi",
    ),
  },
  uk: {
    write: "{street}, {n}",
    names: list(
      "вул. Синьої Кнопки|вул. Тестових Даних|пл. Порожньої Форми|вул. Загубленої Клавіші|вул. Крапки з Комою|" +
        "пров. Курсора|вул. Вигадана|вул. Змінних|вул. Повідомлення про Помилку",
    ),
    latin: list(
      "vul. Synoi Knopky|vul. Testovykh Danykh|pl. Porozhnoi Formy|vul. Zahublenoi Klavishi|" +
        "vul. Krapky z Komoiu|prov. Kursora|vul. Vyhadana|vul. Zminnykh|vul. Povidomlennia pro Pomylku",
    ),
  },
  uz: { write: "{street}, {n}", names: list("Sinov ma’lumotlari ko‘chasi|Sinov ko‘chasi|Misol ko‘chasi") },
  vi: {
    write: "{n} {street}",
    names: list(
      "đường Nút Xanh|đường Dữ Liệu Thử|quảng trường Biểu Mẫu|đường Phím Thất Lạc|đường Dấu Chấm Phẩy|" +
        "đường Con Trỏ|đường Địa Chỉ Ảo|đường Biến Số|đường Báo Lỗi",
    ),
  },
  zh: {
    write: "{street}{n}号",
    names: list("蓝色按钮路|测试数据路|表单大道|丢失按键街|分号路|光标路|虚构地址路|变量路|错误提示路|示例数据街"),
    writeLatin: "{n} {street}",
    latin: list(
      "Lanse Anniu Road|Ceshi Shuju Road|Biaodan Avenue|Diushi Anjian Street|Fenhao Road|Guangbiao Road|" +
        "Xugou Dizhi Road|Bianliang Road|Cuowu Tishi Road|Shili Shuju Street",
    ),
  },
  zhHant: {
    write: "{street}{n}號",
    names: list("藍色按鈕路|測試資料路|表單大道|遺失按鍵街|分號路|游標路|虛構地址路|變數路|錯誤訊息路|範例資料街"),
    writeLatin: "No. {n}, {street}",
    latin: list(
      "Lanse Anniu Road|Ceshi Ziliao Road|Biaodan Avenue|Yishi Anjian Street|Fenhao Road|Youbiao Road|" +
        "Xugou Dizhi Road|Bianshu Road|Cuowu Xunxi Road|Fanli Ziliao Street",
    ),
  },
};

// Switzerland and Liechtenstein write no ß.
STREETS.deSwiss = { ...STREETS.de, names: STREETS.de.names.map((name) => name.replaceAll("ß", "ss")) };
// Montenegro writes them in Latin letters.
STREETS.srLatin = { write: STREETS.sr.write, names: STREETS.sr.latin };
