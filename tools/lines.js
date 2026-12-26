import { compareCodes } from "./texts.js";

const natural = new Intl.Collator(undefined, { numeric: true });

const SORTS = {
  az: natural.compare,
  za: (a, b) => natural.compare(b, a),
  code: compareCodes, // Like sort in the C locale.
  short: (a, b) => a.length - b.length,
};

// Joins the lines that are the same. Returns a list of { line, count } with the first of each.
function groupLines(lines, ignoreCase) {
  const groups = new Map();
  for (const line of lines) {
    const key = ignoreCase ? line.toLowerCase() : line;
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { line, count: 1 });
  }
  return [...groups.values()];
}

function sortGroups(groups, sort) {
  if (sort === "reverse") groups.reverse();
  else if (SORTS[sort]) groups.sort((a, b) => SORTS[sort](a.line, b.line));
}

function writeCounts(groups) {
  const width = groups.reduce((most, { count }) => Math.max(most, String(count).length), 0);
  const byCount = [...groups].sort((a, b) => b.count - a.count);
  return byCount.map(({ line, count }) => `${String(count).padStart(width)}  ${line}`);
}

export default {
  name: { en: "Line tools", es: "Ordenar líneas" },
  about: {
    en: "Sort lines, remove or count repeated ones and clean up spaces",
    es: "Ordena líneas, quita o cuenta las repetidas y limpia espacios",
  },
  category: "text",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Lines", es: "Líneas" },
      example: "item 10\nitem 2\n\nitem 2\nitem 1 ",
    },
    {
      id: "sort",
      type: "select",
      label: { en: "Order", es: "Orden" },
      options: {
        keep: { en: "As they are", es: "Como están" },
        az: { en: "A to Z, 2 before 10", es: "De la A a la Z, 2 antes que 10" },
        za: { en: "Z to A", es: "De la Z a la A" },
        code: { en: "By character code", es: "Por código de carácter" },
        short: { en: "Shortest first", es: "Las más cortas primero" },
        reverse: { en: "Upside down", es: "Al revés" },
      },
      value: "az",
    },
    {
      id: "repeated",
      type: "select",
      label: { en: "Repeated lines", es: "Líneas repetidas" },
      options: {
        keep: { en: "Keep them", es: "Dejarlas" },
        once: { en: "Keep the first one", es: "Dejar la primera" },
        count: {
          en: "Count them, most frequent first",
          es: "Contarlas, las más frecuentes primero",
        },
        only: { en: "Show only the repeated ones", es: "Mostrar solo las repetidas" },
      },
      value: "once",
    },
    {
      id: "ignoreCase",
      type: "checkbox",
      label: {
        en: "Treat capital and small letters as the same",
        es: "No distinguir mayúsculas",
      },
    },
    {
      id: "trim",
      type: "checkbox",
      label: {
        en: "Remove spaces around each line",
        es: "Quitar los espacios alrededor de cada línea",
      },
      value: true,
    },
    {
      id: "blank",
      type: "checkbox",
      label: { en: "Remove blank lines", es: "Quitar las líneas en blanco" },
      value: true,
    },
  ],

  run({ text, sort, repeated, ignoreCase, trim, blank }) {
    const all = text.replace(/\r?\n$/, "").split(/\r?\n/);
    let lines = trim ? all.map((line) => line.trim()) : all;
    if (blank) lines = lines.filter((line) => line.trim());
    let groups = repeated === "keep" ? lines.map((line) => ({ line, count: 1 })) : groupLines(lines, ignoreCase);
    if (repeated === "only") groups = groups.filter(({ count }) => count > 1);
    sortGroups(groups, sort);
    const result = repeated === "count" ? writeCounts(groups) : groups.map(({ line }) => line);
    return [
      {
        label: {
          en: `${result.length} of ${all.length} lines`,
          es: `${result.length} de ${all.length} líneas`,
        },
        value: result.join("\n"),
      },
    ];
  },
};
