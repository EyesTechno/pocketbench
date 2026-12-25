const natural = new Intl.Collator(undefined, { numeric: true });
const SORTS = {
  keep: null,
  az: natural.compare,
  za: (a, b) => natural.compare(b, a),
  code: (a, b) => { // By code point, like sort in the C locale. Plain < compares halves of emoji.
    const x = [...a], y = [...b], i = x.findIndex((c, at) => c !== y[at]);
    return i < 0 ? x.length - y.length : i >= y.length ? 1 : x[i].codePointAt(0) - y[i].codePointAt(0);
  },
  short: (a, b) => a.length - b.length,
};

export default {
  name: { en: "Line tools", es: "Ordenar líneas" },
  about: { en: "Sort lines, remove or count repeated ones and clean up spaces", es: "Ordena líneas, quita o cuenta las repetidas y limpia espacios" },
  category: "text",
  fields: [
    { id: "text", type: "textarea", label: { en: "Lines", es: "Líneas" }, example: "item 10\nitem 2\n\nitem 2\nitem 1 " },
    { id: "sort", type: "select", label: { en: "Order", es: "Orden" }, options: { keep: { en: "As they are", es: "Como están" }, az: { en: "A to Z, 2 before 10", es: "De la A a la Z, 2 antes que 10" }, za: { en: "Z to A", es: "De la Z a la A" }, code: { en: "By character code", es: "Por código de carácter" }, short: { en: "Shortest first", es: "Las más cortas primero" }, reverse: { en: "Upside down", es: "Al revés" } }, value: "az" },
    { id: "repeated", type: "select", label: { en: "Repeated lines", es: "Líneas repetidas" }, options: { keep: { en: "Keep them", es: "Dejarlas" }, once: { en: "Keep the first one", es: "Dejar la primera" }, count: { en: "Count them, most frequent first", es: "Contarlas, las más frecuentes primero" }, only: { en: "Show only the repeated ones", es: "Mostrar solo las repetidas" } }, value: "once" },
    { id: "ignoreCase", type: "checkbox", label: { en: "Treat capital and small letters as the same", es: "No distinguir mayúsculas" } },
    { id: "trim", type: "checkbox", label: { en: "Remove spaces around each line", es: "Quitar los espacios alrededor de cada línea" }, value: true },
    { id: "blank", type: "checkbox", label: { en: "Remove blank lines", es: "Quitar las líneas en blanco" }, value: true },
  ],
  run({ text, sort, repeated, ignoreCase, trim, blank }) {
    const all = text.replace(/\r?\n$/, "").split(/\r?\n/);
    let lines = trim ? all.map((line) => line.trim()) : all;
    if (blank) lines = lines.filter((line) => line.trim());
    const groups = new Map();
    if (repeated !== "keep") {
      for (const line of lines) { const key = ignoreCase ? line.toLowerCase() : line, group = groups.get(key); if (group) group.count++; else groups.set(key, { line, count: 1 }); }
      if (repeated === "only") for (const [key, group] of groups) if (group.count === 1) groups.delete(key);
      lines = [...groups.values()].map((group) => group.line);
    }
    if (sort === "reverse") lines.reverse(); else if (SORTS[sort]) lines.sort(SORTS[sort]);
    if (repeated === "count") {
      const counts = new Map([...groups.values()].map(({ line, count }) => [line, count])), width = [...counts.values()].reduce((max, n) => Math.max(max, String(n).length), 0);
      lines = lines.sort((a, b) => counts.get(b) - counts.get(a)).map((line) => `${String(counts.get(line)).padStart(width)}  ${line}`);
    }
    return [{ label: { en: `${lines.length} of ${all.length} lines`, es: `${lines.length} de ${all.length} líneas` }, value: lines.join("\n") }];
  },
};
