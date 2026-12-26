// Chooses the name of a place in a language.
import { nameLanguages, PLAIN_NAMES, SCRIPTS } from "./countries.js";

// Without accents, spaces nor signs, to compare names from different lists.
export const plain = (name) =>
  name
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase()
    .replaceAll("ı", "i");

// GeoNames often says which name is the best. If not, it is that of Wikidata.
const rank = ({ isBest, isShort, isOfWikidata }) => (isBest ? 4 : 0) + (isOfWikidata ? 2 : 0) + (isShort ? 0 : 1);

// The vowels of Arabic and Hebrew, which nobody writes in an address, and marks that cannot be seen.
const EXTRA = /[\u0591-\u05c7\u0640\u064b-\u0652\u200b\u200e\u200f]/g;
// The first is in the Uzbek names, and the other has two ways of writing it in Taiwan.
const SAME = { "`": "‘", 臺: "台" };
// Words for the kind of place, such as "municipality of".
const NOT_NAMES = new RegExp(
  "^(?:Departamento del? |[IVX]+ (?=Región )|استان |Delegación |Општина |ولاية |محافظة |بلدية |เทศบาลนคร|เทศบาลเมือง|(?:Mestna o|O)bčina |Kota (?!Bharu|Kinabalu|Kuala)|Raionul )" +
    "|^Ciudad de (?!México|Guatemala|Panamá)" +
    "| (?:Sheng|Shi|\\w+zizhiqu)$|[ _](?:Village|Hamlet|Upazila|Shahri|Fshat|vald|сум|хот)$",
);
const OTHER_SCRIPT = /[^\p{Script=Latin}\P{L}]/u;
// Some have the country or the region after a comma.
const AFTER_COMMA = /[,،] .*$/;
export const clean = (name) =>
  name
    .replace(/[\ufb50-\ufefc]+/g, (letters) => letters.normalize("NFKC")) // Arabic letters in their old codes.
    .replace(EXTRA, "")
    .replace(AFTER_COMMA, "")
    .replace(NOT_NAMES, "")
    .trim()
    .replace(/^County /, "Co. ")
    .replace(/ (?:Область|Край|Вобласць)/, (kind) => kind.toLowerCase())
    .replace(/[`臺]/g, (sign) => SAME[sign]);

// Hāthazāri is Hathazari. The marks are only to say how the name was in another script.
const TRANSCRIBED = /[\u0304\u0323\u0327\u032e\u0331\u0307\u0310]/g;
export const simplify = (name) =>
  name
    .normalize("NFD")
    .replace(TRANSCRIBED, "")
    .normalize("NFC")
    .replace(/[‘’ʻʼ]/g, "");

function finish(language, name) {
  if (language === "en") return PLAIN_NAMES[name] ?? simplify(clean(name));
  // GeoNames has some names of Hong Kong and Macao with the letter of mainland China.
  return language === "zhHant" ? clean(name).replaceAll("门", "門") : clean(name);
}

// The best of the names in that language. In Latin letters, a place that has none is called as in GeoNames.
export function nameIn(language, { id, name }, names) {
  const script = SCRIPTS[language];
  for (const code of nameLanguages(language)) {
    const found = (names.get(id) ?? []).filter((entry) => entry.language === code);
    const fits = found.filter(
      (entry) => (script ? script.test(entry.name) : !OTHER_SCRIPT.test(entry.name)) && !/[/|;=()]/.test(entry.name),
    );
    const [best] = fits.toSorted((a, b) => rank(b) - rank(a) || (b.name === name) - (a.name === name));
    if (best) return finish(language, best.name);
  }
  if (script) return undefined;
  return finish(language, name);
}

export const allNames = ({ id, name }, names) =>
  new Set([name, ...(names.get(id) ?? []).map((entry) => entry.name)].map(plain));
