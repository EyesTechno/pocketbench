import { utf8 } from "./bytes.js";
import { fail } from "./fail.js";

// Short names from the Unicode standard for characters that cannot be seen or look like a plain space.
const NAMES = {
  0x09: "TAB",
  0x0a: "LF",
  0x0d: "CR",
  0x20: "SPACE",
  0x7f: "DEL",
  0x85: "NEL",
  0xa0: "NBSP",
  0xad: "SOFT HYPHEN",
  0x34f: "CGJ",
  0x61c: "ALM",
  0x180e: "MVS",
  0x1680: "OGHAM SPACE",
  0x2000: "EN QUAD",
  0x2001: "EM QUAD",
  0x2002: "EN SPACE",
  0x2003: "EM SPACE",
  0x2004: "1/3 EM SPACE",
  0x2005: "1/4 EM SPACE",
  0x2006: "1/6 EM SPACE",
  0x2007: "FIGURE SPACE",
  0x2008: "PUNCTUATION SPACE",
  0x2009: "THIN SPACE",
  0x200a: "HAIR SPACE",
  0x200b: "ZWSP",
  0x200c: "ZWNJ",
  0x200d: "ZWJ",
  0x200e: "LRM",
  0x200f: "RLM",
  0x2028: "LINE SEPARATOR",
  0x2029: "PARAGRAPH SEPARATOR",
  0x202a: "LRE",
  0x202b: "RLE",
  0x202c: "PDF",
  0x202d: "LRO",
  0x202e: "RLO",
  0x202f: "NNBSP",
  0x205f: "MATH SPACE",
  0x2060: "WORD JOINER",
  0x2066: "LRI",
  0x2067: "RLI",
  0x2068: "FSI",
  0x2069: "PDI",
  0x3000: "IDEOGRAPHIC SPACE",
  0x3164: "HANGUL FILLER",
  0xfeff: "BOM",
};

const CATEGORIES = "Lu Ll Lt Lm Lo Mn Mc Me Nd Nl No Pc Pd Ps Pe Pi Pf Po Sm Sc Sk So Zs Zl Zp Cc Cf Cs Co Cn"
  .split(" ")
  .map((name) => ({ name, pattern: new RegExp(`^\\p{${name}}$`, "u") }));

const HIDDEN = /[\p{Cc}\p{Zs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u;
const SPACE = /[\p{Zs}\p{Zl}\p{Zp}]/u;
// These need their joiners: emoji such as 👨‍👩‍👧, and scripts such as Persian or Hindi.
const PICTURE = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f\u20e3]/u;
const JOINED_SCRIPTS =
  "Arabic Syriac Mongolian Devanagari Bengali Gurmukhi Gujarati Oriya Tamil Telugu Kannada Malayalam Sinhala Khmer";
const JOINING = new RegExp(`[${JOINED_SCRIPTS.replace(/\w+ ?/g, (name) => `\\p{Script=${name.trim()}}`)}]`, "u");

// The ones with letters that look the same.
const ALPHABETS = ["Latin", "Cyrillic", "Greek", "Armenian", "Cherokee"].map((name) => ({
  name,
  pattern: new RegExp(`\\p{Script=${name}}`, "u"),
}));

const JOINER = "\u200d";
const NON_JOINER = "\u200c";
const AS_TEXT = "\ufe0e";
const AS_PICTURE = "\ufe0f";
const BLACK_FLAG = "🏴";
const FIRST_TAG = 0xe0020;
const LAST_TAG = 0xe007f;
const LIMIT = 1000;

const hex = (number, size) => number.toString(16).toUpperCase().padStart(size, "0");
const codeOf = (character) => `U+${hex(character.codePointAt(0), 4)}`;

function nameOf(character) {
  const code = character.codePointAt(0);
  if (NAMES[code]) return NAMES[code];
  if (code >= FIRST_TAG && code < LAST_TAG) return `TAG ${String.fromCharCode(code - 0xe0000)}`;
  // Variation selectors, which choose among the forms of the character before.
  return code >= 0xfe00 && code < 0xfe10 ? `VS${code - 0xfe00 + 1}` : "";
}

// Whether a hidden character does its normal job where it is.
function isInPlace(characters, i) {
  const character = characters[i];
  const before = characters[i - 1] ?? "";
  const after = characters[i + 1] ?? "";
  if (/[ \n\r\t]/.test(character)) return true;
  if (character === AS_PICTURE || character === AS_TEXT) return /[\p{Extended_Pictographic}\d#*]/u.test(before);
  if (character === JOINER && PICTURE.test(before) && /\p{Extended_Pictographic}/u.test(after)) return true;
  return (character === JOINER || character === NON_JOINER) && JOINING.test(before);
}

// The places of the hidden characters that should not be there, as { i, character, line, column }.
function findHidden(characters) {
  const found = [];
  let line = 1;
  let column = 0;
  // Flags such as Scotland's are a black flag followed by hidden letters, which end with a mark.
  let isInFlag = false;
  characters.forEach((character, i) => {
    column++;
    const code = character.codePointAt(0);
    const isTag = isInFlag && code >= FIRST_TAG && code <= LAST_TAG;
    if (HIDDEN.test(character) && !isTag && !isInPlace(characters, i)) found.push({ i, character, line, column });
    isInFlag = character === BLACK_FLAG || (isTag && code !== LAST_TAG);
    if (character === "\n") {
      line++;
      column = 0;
    }
  });
  return found;
}

// The words with letters of several alphabets, with the ones that seem out of place.
function findMixedWords(text) {
  const found = new Set();
  for (const [word] of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    const letters = [...new Set(word)];
    const used = ALPHABETS.map(({ name, pattern }) => ({
      name,
      letters: letters.filter((letter) => pattern.test(letter)),
    })).filter((alphabet) => alphabet.letters.length);
    if (used.length < 2) continue;
    const [, ...others] = used.sort((a, b) => b.letters.length - a.letters.length);
    const list = others.map((alphabet) => {
      const codes = alphabet.letters.map((letter) => `${letter} ${codeOf(letter)}`);
      return `${alphabet.name} ${codes.join(", ")}`;
    });
    found.add(`${word}: ${list.join("; ")}`);
  }
  return [...found];
}

function show(character) {
  if (HIDDEN.test(character) || !character.isWellFormed()) return nameOf(character) || "?";
  // An accent alone goes on a circle.
  return /\p{M}/u.test(character) ? `◌${character}` : character;
}

// "U+00F1    Ll  C3 B1        ñ"
function describe(character) {
  const { name } = CATEGORIES.find(({ pattern }) => pattern.test(character));
  const bytes = character.isWellFormed() ? Array.from(utf8(character), (byte) => hex(byte, 2)) : [];
  return `${codeOf(character).padEnd(9)} ${name}  ${bytes.join(" ").padEnd(12)} ${show(character)}`;
}

// The first items, one per line, and how many more there are.
function writeList(items, write) {
  const lines = items.slice(0, LIMIT).map(write);
  if (items.length > LIMIT) lines.push(`… +${items.length - LIMIT}`);
  return lines.join("\n");
}

export default {
  name: { en: "Unicode inspector", es: "Inspector Unicode" },
  about: {
    en: "Find invisible characters and see the code of each one",
    es: "Encuentra caracteres invisibles y mira el código de cada uno",
  },
  category: "text",
  fields: [
    {
      id: "text",
      type: "textarea",
      exact: true,
      label: { en: "Text", es: "Texto" },
      example: "pass\u200bword\u00a0= “p\u0430ypal” 👩‍💻",
    },
  ],

  run({ text }) {
    if (!text) throw fail("Type or paste some text.", "Escribe o pega un texto.");
    const characters = [...text];
    const hidden = findHidden(characters);
    const places = new Set(hidden.map(({ i }) => i));
    const clean = characters.map((character, i) => {
      if (!places.has(i)) return character;
      return SPACE.test(character) ? " " : "";
    });
    const composed = text.normalize("NFC");
    const writePlace = ({ character, line, column }) =>
      `${line}:${column}  ${codeOf(character)}  ${nameOf(character)}`.trimEnd();
    const parts = [
      {
        label: { en: "Hidden characters (line:column)", es: "Caracteres ocultos (línea:columna)" },
        value: writeList(hidden, writePlace),
      },
      {
        label: { en: "Words that mix alphabets", es: "Palabras que mezclan alfabetos" },
        value: findMixedWords(text).join("\n"),
      },
      {
        label: { en: "Text without hidden characters", es: "Texto sin caracteres ocultos" },
        value: hidden.length ? clean.join("") : "",
      },
      {
        label: { en: "Composed form (NFC)", es: "Forma compuesta (NFC)" },
        value: composed === text ? "" : composed,
      },
      {
        label: {
          en: "Each character: code, category, UTF-8",
          es: "Cada carácter: código, categoría, UTF-8",
        },
        value: writeList(characters, describe),
      },
    ];
    return parts.filter(({ value }) => value);
  },
};
