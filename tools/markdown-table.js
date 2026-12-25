import { fail } from "./fail.js";
import { parseCsv } from "./csv-parse.js";

const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const width = (text) => { let n = 0; for (const _ of letters.segment(text)) n++; return n; };

export default {
  name: { en: "Markdown table", es: "Tabla de Markdown" },
  about: { en: "Turn CSV or cells copied from a spreadsheet into a Markdown table", es: "Convierte un CSV o celdas copiadas de una hoja de cálculo en una tabla de Markdown" },
  category: "data",
  file: "table.md",
  fields: [
    { id: "text", type: "textarea", label: { en: "CSV or copied cells", es: "CSV o celdas copiadas" }, example: "Name,Born,Known for\nAda,1815,Notes on the engine\nGrace,1906,COBOL" },
    { id: "align", type: "select", label: { en: "Align", es: "Alinear" }, options: { auto: { en: "Numbers to the right", es: "Números a la derecha" }, none: { en: "Everything as usual", es: "Todo como siempre" }, center: { en: "Everything in the centre", es: "Todo al centro" } } },
    { id: "compact", type: "checkbox", label: { en: "Without padding", es: "Sin espacios de relleno" } },
  ],
  run({ text, align, compact }) {
    const rows = parseCsv(text).map(({ cells }) => cells.map((cell) => cell.trim().replace(/\\(?=\||$)/g, "\\\\").replaceAll("|", "\\|").replace(/\r?\n/g, "<br>")));
    if (!rows.length) throw fail("There are no rows.", "No hay filas.");
    const columns = rows.reduce((max, row) => Math.max(max, row.length), 0);
    const plan = Array.from({ length: columns }, (_, i) => {
      const cells = rows.slice(1).map((row) => row[i] || "").filter(Boolean);
      const right = align === "auto" && cells.length > 0 && cells.every((cell) => /^[-+−]?[$€£]?\d[\d.,\s]*[%$€£]?$/.test(cell));
      return { right, center: align === "center", size: compact ? 0 : rows.reduce((max, row) => Math.max(max, width(row[i] || "")), 3) };
    });
    const pad = (cell, { right, center, size }) => {
      const free = Math.max(0, size - width(cell)), left = right ? free : center ? Math.floor(free / 2) : 0;
      return " ".repeat(left) + cell + " ".repeat(free - left);
    };
    const line = (row) => `| ${plan.map((column, i) => pad(row[i] || "", column)).join(" | ")} |`;
    const rule = plan.map(({ right, center, size }) => (center ? `:${"-".repeat(Math.max(1, size - 2))}:` : right ? `${"-".repeat(Math.max(2, size - 1))}:` : "-".repeat(Math.max(3, size))));
    return [line(rows[0]), `| ${rule.join(" | ")} |`, ...rows.slice(1).map(line)].join("\n");
  },
};
