import { fail } from "./fail.js";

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

const STYLES = {
  camelCase: (list) => list.map((word, i) => (i ? upper(word) : word)).join(""),
  PascalCase: (list) => list.map(upper).join(""),
  snake_case: (list) => list.join("_"),
  "kebab-case": (list) => list.join("-"),
  CONSTANT_CASE: (list) => list.join("_").toUpperCase(),
  "dot.case": (list) => list.join("."),
  "Title Case": (list) => list.map(upper).join(" "),
  "Sentence case": (list) => upper(list.join(" ")),
};

export default {
  name: { en: "Case converter", es: "Convertir nombres" },
  about: {
    en: "Write names in camelCase, snake_case, kebab-case and others",
    es: "Escribe nombres en camelCase, snake_case, kebab-case y otros",
  },
  category: "text",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Names, one per line", es: "Nombres, uno por línea" },
      example: "parseHTTPResponse\nuser profile image",
    },
  ],

  run({ text }) {
    const lines = text.split("\n").map(words);
    if (!lines.some((list) => list.length)) {
      throw fail("Type at least one letter or number.", "Escribe al menos una letra o un número.");
    }
    return Object.entries(STYLES).map(([name, write]) => ({
      label: { en: name, es: name },
      value: lines.map(write).join("\n"),
    }));
  },
};
