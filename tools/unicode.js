import { fail } from "./fail.js";

// Short names from the Unicode standard for characters that cannot be seen or look like a plain space.
const NAMES = { 0x09: "TAB", 0x0a: "LF", 0x0d: "CR", 0x20: "SPACE", 0x7f: "DEL", 0x85: "NEL", 0xa0: "NBSP", 0xad: "SOFT HYPHEN", 0x34f: "CGJ", 0x61c: "ALM", 0x180e: "MVS", 0x1680: "OGHAM SPACE", 0x2000: "EN QUAD", 0x2001: "EM QUAD", 0x2002: "EN SPACE", 0x2003: "EM SPACE", 0x2004: "1/3 EM SPACE", 0x2005: "1/4 EM SPACE", 0x2006: "1/6 EM SPACE", 0x2007: "FIGURE SPACE", 0x2008: "PUNCTUATION SPACE", 0x2009: "THIN SPACE", 0x200a: "HAIR SPACE", 0x200b: "ZWSP", 0x200c: "ZWNJ", 0x200d: "ZWJ", 0x200e: "LRM", 0x200f: "RLM", 0x2028: "LINE SEPARATOR", 0x2029: "PARAGRAPH SEPARATOR", 0x202a: "LRE", 0x202b: "RLE", 0x202c: "PDF", 0x202d: "LRO", 0x202e: "RLO", 0x202f: "NNBSP", 0x205f: "MATH SPACE", 0x2060: "WORD JOINER", 0x2066: "LRI", 0x2067: "RLI", 0x2068: "FSI", 0x2069: "PDI", 0x3000: "IDEOGRAPHIC SPACE", 0x3164: "HANGUL FILLER", 0xfeff: "BOM" };
const CATEGORIES = ["Lu", "Ll", "Lt", "Lm", "Lo", "Mn", "Mc", "Me", "Nd", "Nl", "No", "Pc", "Pd", "Ps", "Pe", "Pi", "Pf", "Po", "Sm", "Sc", "Sk", "So", "Zs", "Zl", "Zp", "Cc", "Cf", "Cs", "Co", "Cn"].map((name) => [name, new RegExp(`^\\p{${name}}$`, "u")]);
const HIDDEN = /[\p{Cc}\p{Zs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u, SPACE = /[\p{Zs}\p{Zl}\p{Zp}]/u;
// These need their joiners: emoji such as 👨‍👩‍👧, and scripts such as Persian or Hindi.
const PICTURE = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f\u20e3]/u, JOINING = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Mongolian}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Khmer}]/u;
const ALPHABETS = ["Latin", "Cyrillic", "Greek", "Armenian", "Cherokee"].map((name) => [name, new RegExp(`\\p{Script=${name}}`, "u")]);
const LIMIT = 1000;

const hex = (n, size) => n.toString(16).toUpperCase().padStart(size, "0");
const codeOf = (c) => `U+${hex(c.codePointAt(0), 4)}`;
const nameOf = (c) => {
  const code = c.codePointAt(0);
  return NAMES[code] || (code >= 0xe0020 && code < 0xe007f ? `TAG ${String.fromCharCode(code - 0xe0000)}` : code >= 0xfe00 && code < 0xfe10 ? `VS${code - 0xfe00 + 1}` : "");
};

// Whether a hidden character does its normal job where it is.
function belongs(all, i, flag) {
  const c = all[i], before = all[i - 1] ?? "", after = all[i + 1] ?? "";
  if (/[ \n\r\t]/.test(c)) return true;
  if (c === "\ufe0f" || c === "\ufe0e") return /[\p{Extended_Pictographic}\d#*]/u.test(before);
  if (c === "\u200d" && PICTURE.test(before) && /\p{Extended_Pictographic}/u.test(after)) return true;
  if (c === "\u200d" || c === "\u200c") return JOINING.test(before);
  return flag;
}

function hidden(all) {
  const found = [];
  let line = 1, column = 0, flag = false;
  all.forEach((c, i) => {
    column++;
    // Flags such as Scotland's are a black flag followed by hidden letters.
    flag = c === "🏴" || (flag && c >= "\u{e0020}" && c <= "\u{e007f}" && all[i - 1] !== "\u{e007f}");
    if (HIDDEN.test(c) && !belongs(all, i, flag && c !== "🏴")) found.push({ i, c, line, column });
    if (c === "\n") { line++; column = 0; }
  });
  return found;
}

function mixed(text) {
  const out = new Set();
  for (const [word] of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    const used = ALPHABETS.map(([name, test]) => [name, [...new Set(word)].filter((c) => test.test(c))]).filter(([, list]) => list.length).sort(([, a], [, b]) => b.length - a.length);
    if (used.length > 1) out.add(`${word}: ${used.slice(1).map(([name, list]) => `${name} ${list.map((c) => `${c} ${codeOf(c)}`).join(", ")}`).join("; ")}`);
  }
  return [...out];
}

export default {
  name: { en: "Unicode inspector", es: "Inspector Unicode" },
  about: { en: "Find invisible characters and see the code of each one", es: "Encuentra caracteres invisibles y mira el código de cada uno" },
  category: "text",
  fields: [{ id: "text", type: "textarea", exact: true, label: { en: "Text", es: "Texto" }, example: "pass\u200bword\u00a0= “p\u0430ypal” 👩‍💻" }],
  run({ text }) {
    if (!text) throw fail("Type or paste some text.", "Escribe o pega un texto.");
    const all = [...text], found = hidden(all), strange = new Set(found.map(({ i }) => i)), words = mixed(text);
    const rows = all.slice(0, LIMIT).map((c) => {
      const lone = !c.isWellFormed(), category = CATEGORIES.find(([, test]) => test.test(c))[0];
      const shown = HIDDEN.test(c) || lone ? nameOf(c) || "?" : /\p{M}/u.test(c) ? `◌${c}` : c;
      return `${codeOf(c).padEnd(9)} ${category}  ${(lone ? "" : [...new TextEncoder().encode(c)].map((b) => hex(b, 2)).join(" ")).padEnd(12)} ${shown}`;
    });
    if (all.length > LIMIT) rows.push(`… +${all.length - LIMIT}`);
    const places = found.slice(0, LIMIT).map(({ c, line, column }) => `${line}:${column}  ${codeOf(c)}  ${nameOf(c)}`.trimEnd());
    if (found.length > LIMIT) places.push(`… +${found.length - LIMIT}`);
    const clean = all.map((c, i) => (!strange.has(i) ? c : SPACE.test(c) ? " " : "")).join("");
    const parts = [
      [{ en: "Hidden characters (line:column)", es: "Caracteres ocultos (línea:columna)" }, places.join("\n")],
      [{ en: "Words that mix alphabets", es: "Palabras que mezclan alfabetos" }, words.join("\n")],
      [{ en: "Text without hidden characters", es: "Texto sin caracteres ocultos" }, found.length ? clean : ""],
      [{ en: "Composed form (NFC)", es: "Forma compuesta (NFC)" }, text.normalize("NFC") === text ? "" : text.normalize("NFC")],
      [{ en: "Each character: code, category, UTF-8", es: "Cada carácter: código, categoría, UTF-8" }, rows.join("\n")],
    ];
    return parts.filter(([, value]) => value).map(([label, value]) => ({ label, value }));
  },
};
