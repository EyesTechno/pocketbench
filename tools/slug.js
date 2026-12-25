import { fail } from "./fail.js";

// Letters that have no accent to remove.
const LETTERS = { ß: "ss", ẞ: "ss", æ: "ae", Æ: "ae", œ: "oe", Œ: "oe", ø: "o", Ø: "o", đ: "d", Đ: "d", ð: "d", Ð: "d", þ: "th", Þ: "th", ł: "l", Ł: "l", ħ: "h", Ħ: "h", ı: "i", ŋ: "n", Ŋ: "n" };

export default {
  name: { en: "Slug maker", es: "Crear slugs" },
  about: { en: "Turn titles into short names for web addresses and files", es: "Convierte títulos en nombres para direcciones web y archivos" },
  category: "text",
  fields: [
    { id: "text", type: "textarea", label: { en: "Titles, one per line", es: "Títulos, uno por línea" }, example: "¿Cómo está el café?\nWhat's new in version 2.0" },
    { id: "separator", type: "select", label: { en: "Between words", es: "Entre palabras" }, options: { "-": { en: "Hyphen -", es: "Guion -" }, _: { en: "Underscore _", es: "Guion bajo _" } } },
    { id: "max", type: "number", label: { en: "Longest length (0 for no limit)", es: "Longitud máxima (0 para no limitar)" }, value: 0, min: 0, step: 1 },
    { id: "ascii", type: "checkbox", label: { en: "Only letters a to z and numbers", es: "Solo letras de la a a la z y números" }, value: true },
  ],
  run({ text, separator, max, ascii }) {
    const limit = Number(max);
    if (!Number.isInteger(limit) || limit < 0) throw fail("The length must be a whole number, 0 or more.", "La longitud debe ser un número entero, 0 o más.");
    const slug = (title) => {
      let words = title.replace(/['’]/g, "");
      if (ascii) words = words.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\0-\x7f]/gu, (c) => LETTERS[c] ?? " ");
      const list = words.normalize("NFC").toLowerCase().match(ascii ? /[a-z0-9]+/g : /[\p{L}\p{M}\p{N}]+/gu) || [], whole = list.join(separator);
      if (!limit || whole.length <= limit) return whole;
      // Cuts between words, unless the first one is already too long.
      let short = "";
      for (const word of list) { const next = short ? short + separator + word : word; if (next.length > limit) break; short = next; }
      return short || Array.from(list[0]).reduce((cut, c) => (cut.done || cut.text.length + c.length > limit ? { ...cut, done: true } : { text: cut.text + c }), { text: "" }).text;
    };
    const out = text.split("\n").map(slug);
    if (!out.some(Boolean)) throw ascii && /[\p{L}\p{N}]/u.test(text)
      ? fail("There are no letters a to z here. Clear the last option to keep other alphabets.", "Aquí no hay letras de la a a la z. Desmarca la última opción para conservar otros alfabetos.")
      : fail("Type at least one letter or number.", "Escribe al menos una letra o un número.");
    return out.join("\n");
  },
};
