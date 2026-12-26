import { fail } from "./fail.js";
import { parseCsv } from "./csv-parse.js";

const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const widthOf = (text) => [...letters.segment(text)].length;

const NUMBER = /^[-+−]?[$€£]?\d[\d.,\s]*[%$€£]?$/;
const NARROWEST = 3; // For the dashes under the titles.

// In a table, | separates cells and a line break ends the row.
const escapeCell = (cell) =>
  cell
    .trim()
    .replace(/\\(?=\||$)/g, "\\\\")
    .replaceAll("|", "\\|")
    .replace(/\r?\n/g, "<br>");

// Where the cells of a column go: "left", "right" or "center".
function sideOf(cells, align) {
  if (align === "center") return "center";
  const isNumeric = cells.length > 0 && cells.every((cell) => NUMBER.test(cell));
  return align === "auto" && isNumeric ? "right" : "left";
}

function pad(cell, { side, size }) {
  const free = Math.max(0, size - widthOf(cell));
  const left = { left: 0, right: free, center: Math.floor(free / 2) }[side];
  return " ".repeat(left) + cell + " ".repeat(free - left);
}

// The dashes under the title, with a colon at the side where the cells go.
function rule({ side, size }) {
  if (side === "center") return `:${"-".repeat(Math.max(1, size - 2))}:`;
  if (side === "right") return `${"-".repeat(Math.max(2, size - 1))}:`;
  return "-".repeat(Math.max(3, size));
}

export default {
  name: { en: "Markdown table", es: "Tabla de Markdown" },
  about: {
    en: "Turn CSV or cells copied from a spreadsheet into a Markdown table",
    es: "Convierte un CSV o celdas copiadas de una hoja de cálculo en una tabla de Markdown",
  },
  category: "data",
  file: "table.md",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "CSV or copied cells", es: "CSV o celdas copiadas" },
      example: "Name,Born,Known for\nAda,1815,Notes on the engine\nGrace,1906,COBOL",
    },
    {
      id: "align",
      type: "select",
      label: { en: "Align", es: "Alinear" },
      options: {
        auto: { en: "Numbers to the right", es: "Números a la derecha" },
        none: { en: "Everything as usual", es: "Todo como siempre" },
        center: { en: "Everything in the centre", es: "Todo al centro" },
      },
    },
    {
      id: "compact",
      type: "checkbox",
      label: { en: "Without padding", es: "Sin espacios de relleno" },
    },
  ],

  run({ text, align, compact }) {
    const rows = parseCsv(text).map(({ cells }) => cells.map(escapeCell));
    if (!rows.length) throw fail("There are no rows.", "No hay filas.");
    const [titles, ...others] = rows;
    const count = rows.reduce((most, row) => Math.max(most, row.length), 0);
    const columns = Array.from({ length: count }, (_, i) => {
      const cells = others.map((row) => row[i]).filter(Boolean);
      const widest = rows.reduce((most, row) => Math.max(most, widthOf(row[i] || "")), NARROWEST);
      return { side: sideOf(cells, align), size: compact ? 0 : widest };
    });
    const writeLine = (cells) => `| ${cells.join(" | ")} |`;
    const writeRow = (row) => writeLine(columns.map((column, i) => pad(row[i] || "", column)));
    return [writeRow(titles), writeLine(columns.map(rule)), ...others.map(writeRow)].join("\n");
  },
};
