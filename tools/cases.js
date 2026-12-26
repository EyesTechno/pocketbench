import { fail } from "./fail.js";
import { same } from "./texts.js";

const upper = (word) => word.charAt(0).toUpperCase() + word.slice(1);

// XMLHttpRequest2 is xml, http, request2; userIDs is user, ids.
export const words = (text) =>
  (
    text
      .replace(/['’]/g, "")
      .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
      .replace(/(\p{Lu})(?=(?!\p{Lu}s(?!\p{Ll}))\p{Lu}\p{Ll})/gu, "$1 ")
      .match(/[\p{L}\p{M}\p{N}]+/gu) || []
  ).map((word) => word.toLowerCase());

const LETTER = "[\\p{L}\\p{M}\\p{N}]";
// The first letter of each word. The one after an apostrophe goes on with the word: don't, L’Oréal.
const WORD_START = new RegExp(`(?<!${LETTER}|${LETTER}['’])${LETTER}`, "gu");
const SENTENCE_START = new RegExp(`(?<=^[^\\p{L}\\p{N}]*|[.!?…]\\s+[^\\p{L}\\p{N}]*)${LETTER}`, "gu");
const toUpper = (text) => text.toUpperCase();

// A line with spaces is a text and keeps its punctuation. Without them it is a name, and its words come apart.
const plain = (line) => (/\S\s+\S/.test(line) ? line.toLowerCase() : words(line).join(" "));

const NAMES = {
  camelCase: (list) => list.map((word, i) => (i ? upper(word) : word)).join(""),
  PascalCase: (list) => list.map(upper).join(""),
  snake_case: (list) => list.join("_"),
  "kebab-case": (list) => list.join("-"),
  CONSTANT_CASE: (list) => list.join("_").toUpperCase(),
  "dot.case": (list) => list.join("."),
};

const TEXTS = {
  UPPERCASE: toUpper,
  lowercase: (line) => line.toLowerCase(),
  "Title Case": (line) => plain(line).replace(WORD_START, toUpper),
  "Sentence case": (line) => plain(line).replace(SENTENCE_START, toUpper),
};

const LABELS = {
  UPPERCASE: { en: "UPPERCASE", es: "MAYÚSCULAS" },
  lowercase: { en: "lowercase", es: "minúsculas" },
  "Title Case": { en: "Title Case", es: "Cada Palabra (Title Case)" },
  "Sentence case": { en: "Sentence case", es: "Como en una frase (Sentence case)" },
};

export default {
  name: { en: "Case converter", es: "Convertir mayúsculas y minúsculas" },
  about: {
    en: "Write a text in uppercase or lowercase, or a name in camelCase, snake_case and others",
    es: "Pasa un texto a mayúsculas o minúsculas, o un nombre a camelCase, snake_case y otros",
  },
  category: "text",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Text, or names, one per line", es: "Texto, o nombres, uno por línea" },
      example: "parseHTTPResponse\nuser profile image",
    },
  ],

  run({ text }) {
    const lines = text.split("\n");
    const names = lines.map(words);
    if (!names.some((list) => list.length)) {
      throw fail("Type at least one letter or number.", "Escribe al menos una letra o un número.");
    }
    const inStyles = (styles, from) =>
      Object.entries(styles).map(([name, write]) => ({
        label: LABELS[name] || same(name),
        value: from.map(write).join("\n"),
      }));
    return [...inStyles(NAMES, names), ...inStyles(TEXTS, lines)];
  },
};
