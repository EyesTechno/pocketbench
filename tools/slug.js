import { fail } from "./fail.js";

// Letters that have no accent to remove, of European and African languages and of Azerbaijani.
const LETTERS = {
  ß: "ss",
  æ: "ae",
  œ: "oe",
  ø: "o",
  đ: "d",
  ð: "d",
  þ: "th",
  ł: "l",
  ħ: "h",
  ı: "i",
  ŋ: "n",
  ŧ: "t",
  ĸ: "q",
  ə: "e",
  ɓ: "b",
  ɗ: "d",
  ɖ: "d",
  ƙ: "k",
  ƴ: "y",
  ƒ: "f",
  ɣ: "g",
  ɛ: "e",
  ɔ: "o",
  ʋ: "v",
};

// Does not end a word: an apostrophe, the point of col·lecció and what only says where a line can or cannot break.
const INSIDE_WORD = /['’\u00ad\u200c\u200d\u2060\ufeff]|(?<=l)·(?=l)/gi;

// The words of a title in small letters.
function wordsOf(title, isAscii) {
  let text = title.replace(INSIDE_WORD, "");
  if (isAscii) {
    text = text
      // Letters that look like an apostrophe, as in Hawaiʻi.
      .replace(/[ʻʼ]/g, "")
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^\0-\x7f]/gu, (letter) => LETTERS[letter.toLowerCase()] ?? " ");
  }
  const small = text.normalize("NFC").toLowerCase();
  return small.match(isAscii ? /[a-z0-9]+/g : /[\p{L}\p{M}\p{N}]+/gu) || [];
}

// Adds parts while they fit in the limit.
function joinWhileFits(parts, separator, limit) {
  let joined = "";
  for (const part of parts) {
    const next = joined ? joined + separator + part : part;
    if (next.length > limit) break;
    joined = next;
  }
  return joined;
}

function toSlug(title, { separator, limit, isAscii }) {
  const words = wordsOf(title, isAscii);
  const whole = words.join(separator);
  if (!limit || whole.length <= limit) return whole;
  // Cuts between words, unless the first one is already too long.
  return joinWhileFits(words, separator, limit) || joinWhileFits(words[0], "", limit);
}

export default {
  name: { en: "Slug maker", es: "Crear slugs" },
  about: {
    en: "Turn titles into short names for web addresses and files",
    es: "Convierte títulos en nombres para direcciones web y archivos",
  },
  category: "text",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Titles, one per line", es: "Títulos, uno por línea" },
      example: "¿Cómo está el café?\nWhat's new in version 2.0",
    },
    {
      id: "separator",
      type: "select",
      label: { en: "Between words", es: "Entre palabras" },
      options: { "-": { en: "Hyphen -", es: "Guion -" }, _: { en: "Underscore _", es: "Guion bajo _" } },
    },
    {
      id: "max",
      type: "number",
      label: { en: "Longest length (0 for no limit)", es: "Longitud máxima (0 para no limitar)" },
      value: 0,
      min: 0,
      step: 1,
    },
    {
      id: "ascii",
      type: "checkbox",
      label: {
        en: "Only letters a to z and numbers",
        es: "Solo letras de la a a la z y números",
      },
      value: true,
    },
  ],

  run({ text, separator, max, ascii }) {
    const limit = Number(max);
    if (!Number.isInteger(limit) || limit < 0) {
      throw fail("The length must be a whole number, 0 or more.", "La longitud debe ser un número entero, 0 o más.");
    }
    const slugs = text.split("\n").map((title) => toSlug(title, { separator, limit, isAscii: ascii }));
    if (slugs.some(Boolean)) return slugs.join("\n");
    if (ascii && /[\p{L}\p{N}]/u.test(text)) {
      throw fail(
        "There are no letters a to z here. Clear the last option to keep other alphabets.",
        "Aquí no hay letras de la a a la z. Desmarca la última opción para conservar otros alfabetos.",
      );
    }
    throw fail("Type at least one letter or number.", "Escribe al menos una letra o un número.");
  },
};
