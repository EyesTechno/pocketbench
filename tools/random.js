import { fail } from "./fail.js";

// A fair number from 0 and below the limit: values that would favour the first ones are drawn again.
export function below(limit) {
  const top = 2 ** 32 - (2 ** 32 % limit);
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value);
  while (value[0] >= top);
  return value[0] % limit;
}

export const pick = (list) => list[below(list.length)];
export const digits = (length) => Array.from({ length }, () => below(10)).join("");

// Reads the "How many" field.
export function amount(count, most) {
  const total = Number(count);
  if (!Number.isInteger(total) || total < 1 || total > most) {
    throw fail(`Choose from 1 to ${most}.`, `Elige entre 1 y ${most}.`);
  }
  return total;
}

// As many as asked for, all different. `create` gets how many times in a row it has repeated one.
export function distinct(total, create) {
  const list = new Set();
  for (let again = 0; list.size < total;) {
    const size = list.size;
    list.add(create(again));
    again = list.size === size ? again + 1 : 0;
  }
  return [...list];
}

// How strong something is with that many bits.
export function strength(bits, lang) {
  let level = { en: "strong", es: "fuerte" };
  if (bits < 75) level = { en: "fair", es: "aceptable" };
  if (bits < 50) level = { en: "weak", es: "débil" };
  return { label: { en: "Strength", es: "Fortaleza" }, value: `${bits} bits: ${level[lang]}` };
}

// The names, streets and words of a language. Unless you choose one, that of the page.
export const LANGUAGE = {
  id: "language",
  type: "select",
  label: { en: "Language", es: "Idioma" },
  options: {
    auto: { en: "English, like this page", es: "Español, como esta página" },
    en: { en: "English", es: "Inglés" },
    es: { en: "Spanish", es: "Español" },
  },
};

export const languageOf = (language, lang) => (language === "en" || language === "es" ? language : lang);

export const howMany = (most, value = "10") => ({
  id: "count",
  type: "number",
  label: { en: "How many", es: "Cuántos" },
  value,
  min: 1,
  max: most,
  step: 1,
});

// Rows of plain texts, all with the same columns.
const cell = (text) => (/[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);
export const toCsv = (rows) =>
  [Object.keys(rows[0]), ...rows.map(Object.values)].map((row) => row.map(cell).join(",")).join("\n");
export const toJson = (rows) => JSON.stringify(rows, null, 2);
