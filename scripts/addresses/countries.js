// What the sources do not say about each country: the languages of its streets, and where its data needs care.

// "ar/en" has the streets in Arabic, and in English for those who want the address in Latin letters. With "ru/ru" these
// are the same streets, transcribed. The names of the languages are those of tools/street-names.js.
const COUNTRIES_OF = {
  en:
    "AG AI AS AU BB BD BM BS BT BW BZ CA CC CK CX DM ER ET FJ FK FM GB GD GG GH GI GM GU GY IE IM IN JE JM KE KI KN KY " +
    "LC LK LR LS MH MP MS MU MV MW NA NF NG NP NR NU NZ PG PH PK PN PW RW SB SC SG SH SL SS SZ TC TK TO TT TV TZ UG US " +
    "VC VG VI VU WS ZA ZM ZW",
  es: "AR BO CL CO CR CU DO EC ES GQ GT HN MX NI PA PE PR PY SV UY VE",
  fr: "BE BF BI BJ BL CD CF CG CI CM DJ FR GA GF GN GP HT KM LU MC MF MG ML MQ NC NE PF PM RE SN TD TG WF YT",
  pt: "AO BR CV GW MZ PT ST TL",
  nl: "AW BQ CW NL SR SX",
  de: "AT DE",
  deSwiss: "CH LI",
  it: "IT SM VA",
  da: "DK GL",
  no: "NO SJ",
  sv: "AX SE",
  ro: "MD RO",
  sq: "AL XK",
  ms: "BN MY",
  az: "AZ",
  bs: "BA",
  ca: "AD",
  cs: "CZ",
  et: "EE",
  fi: "FI",
  fo: "FO",
  hr: "HR",
  hu: "HU",
  id: "ID",
  is: "IS",
  lt: "LT",
  lv: "LV",
  mt: "MT",
  pl: "PL",
  sk: "SK",
  sl: "SI",
  so: "SO",
  srLatin: "ME",
  tk: "TM",
  tr: "TR",
  uz: "UZ",
  vi: "VN",
  "ar/en": "AE BH EG EH IQ JO KW LY OM PS QA SA SD SY YE",
  "ar/fr": "DZ LB MA MR TN",
  "be/be": "BY",
  "bg/bg": "BG",
  "el/el": "CY GR",
  "fa/en": "AF IR",
  "he/he": "IL",
  "hy/hy": "AM",
  "ja/ja": "JP",
  "ka/ka": "GE",
  "km/en": "KH",
  "ko/ko": "KP KR",
  "lo/en": "LA",
  "mk/mk": "MK",
  "mn/mn": "MN",
  "my/en": "MM",
  "ru/ru": "KG KZ RU",
  "sr/sr": "RS",
  "tg/tg": "TJ",
  "th/en": "TH",
  "uk/uk": "UA",
  "zh/zh": "CN",
  "zhHant/en": "HK",
  "zhHant/pt": "MO",
  "zhHant/zhHant": "TW",
};

export const LANGUAGES = Object.fromEntries(
  Object.entries(COUNTRIES_OF).flatMap(([languages, countries]) =>
    countries.split(" ").map((country) => [country, languages.split("/")]),
  ),
);

// Nobody lives there, or they are no longer a country.
export const LEFT_OUT = "AN AQ BV CS GS HM IO TF UM".split(" ");

// The regions with another language, by the code that GeoNames gives them.
export const REGION_LANGUAGES = {
  BE: { VLG: "nl" },
  CA: { 10: "fr" },
  CH: { FR: "fr", GE: "fr", JU: "fr", NE: "fr", TI: "it", VD: "fr", VS: "fr" },
};

// The codes of GeoNames for the names in each language, the best first.
const NAME_LANGUAGES = {
  deSwiss: ["de"],
  no: ["no", "nb"],
  srLatin: [],
  zh: ["zh-CN", "zh-Hans", "zh"],
  zhHant: ["zh-hant", "zh-Hant", "zh-TW", "zh-HK", "zh"],
};
export const nameLanguages = (language) => NAME_LANGUAGES[language] ?? [language];

// The writing of the names that are not in Latin letters.
export const SCRIPTS = {
  ar: /\p{Script=Arabic}/u,
  be: /\p{Script=Cyrillic}/u,
  bg: /\p{Script=Cyrillic}/u,
  el: /\p{Script=Greek}/u,
  fa: /\p{Script=Arabic}/u,
  he: /\p{Script=Hebrew}/u,
  hy: /\p{Script=Armenian}/u,
  ja: /\p{Script=Han}/u,
  ka: /\p{Script=Georgian}/u,
  km: /\p{Script=Khmer}/u,
  ko: /\p{Script=Hangul}/u,
  lo: /\p{Script=Lao}/u,
  mk: /\p{Script=Cyrillic}/u,
  mn: /\p{Script=Cyrillic}/u,
  my: /\p{Script=Myanmar}/u,
  ru: /\p{Script=Cyrillic}/u,
  sr: /\p{Script=Cyrillic}/u,
  tg: /\p{Script=Cyrillic}/u,
  th: /\p{Script=Thai}/u,
  uk: /\p{Script=Cyrillic}/u,
  zh: /\p{Script=Han}/u,
  zhHant: /\p{Script=Han}/u,
};

// The postcodes of South Korea have five digits since 2015, those of Israel seven since 2013 and those of Paraguay six.
// The rules of libaddressinput still have the old ones.
export const POSTCODES = { IL: "\\d{7}", KR: "\\d{5}", PY: "\\d{6}" };

// The place of the region is for the code of the territory in those that use the post of the United States.
export const LIKE_STATES = ["AS", "FM", "GU", "MH", "MP", "PW", "VI"];

// The regions of GeoNames that make each one of libaddressinput.
export const GROUPS = {
  KY: { "GRAND CAYMAN": "00 10346796 10375968 10375969 10375970 10375971", "LITTLE CAYMAN": "10375972" },
  KN: { NEVIS: "04 05 07 10 12", "ST. KITTS": "01 02 03 06 08 09 11 13 15" },
  HK: { 九龍: "KKC KKT KSS KWT KYT", 香港島: "HCW HEA HSO HWC", 新界: "NIS NKT NNO NSK NST NTM NTP NTW NYL" },
};

// What has another name since those lists were made.
export const RENAMED = {
  "Escaldes Engordany": "Escaldes-Engordany",
  "D.F.": "CDMX",
  桃園縣: "桃園市",
  "Taoyuan County": "Taoyuan City",
};

// Names in English that nobody would write in an address.
export const PLAIN_NAMES = {
  "Îles Australes or Archipel des Australes": "Îles Australes",
  "Xi’an": "Xi'an",
  Xian: "Xi'an",
  "Abu Dhabi Island and Internal Islands City": "Abu Dhabi",
  "Qir Moav": "Al Karak",
  "Stantsiya Novyy Afon": "New Athos",
  "Three Castles": "Khomeyni Shahr",
};

// Towns that both GeoNames and Wikidata call by the name of another place, by the name that GeoNames has for them.
export const CORRECTED = {
  CZ: { Karviná: "Karviná" },
  ES: { "A Coruña": "A Coruña", "Gasteiz / Vitoria": "Vitoria-Gasteiz", Palma: "Palma" },
  GE: { Tqibuli: "ტყიბული" },
  LY: { "Bani Walid": "بني وليد", "Al Khums": "الخمس", "Al Ajaylat": "العجيلات", "Al Bayḑā’": "البيضاء" },
  MA: { Mohammedia: "المحمدية" },
  MM: { Thandwe: "သံတွဲမြို့" },
  RS: { "Novi Pazar": "Нови Пазар", "Sremska Mitrovica": "Сремска Митровица", Valjevo: "Ваљево", Zaječar: "Зајечар" },
  YE: { Dhamār: "ذمار" },
};

// The kind of town that ends its name in China and Taiwan, where GeoNames leaves it out. In a city with districts it is
// 區, and the others are here.
export const KINDS = { 彰化: "市", 南投: "市", 馬公: "市", 北港: "鎮", 金城: "鎮" };

// Those of companies and post boxes, by their numbers.
export const NOT_FOR_STREETS = {
  AU: /^[189]|^5[89]|^6[89]|01$/,
  CH: /01$/,
  FI: /1$/,
  NZ: /^(?!10)\d\d[456]\d$/,
  SE: /[89]\d$/,
  SK: /[2-9]\d$/,
};

// Wikidata has old or wrong postcodes there.
export const NOT_IN_WIKIDATA = ["BD", "CA", "CL", "GB", "GG", "ID", "IM", "JE", "PY"];

// One postcode for all the territory, which GeoNames does not have. The first two are in the list of La Poste,
// https://datanova.laposte.fr/datasets/laposte-hexasmal, and the other in the rules of libaddressinput.
export const ONLY_POSTCODE = { BL: "97133", MF: "97150", SH: "STHL 1ZZ" };

// Each town has one postcode for its streets, the first, and more for companies and post boxes.
export const FIRST_POSTCODE = ["IS", "SI"];

// GeoNames has the first part of these postcodes. The rest is that of the examples of libaddressinput.
export const FROM_EXAMPLES = ["GG", "IM", "JE"];
