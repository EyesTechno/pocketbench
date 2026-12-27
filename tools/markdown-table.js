import { fail } from "./fail.js";
import { parseCsv } from "./csv-parse.js";
import { readRows, writeRows } from "./markdown-rows.js";

const NUMBER = /^[-+−]?[$€£]?\d[\d.,\s]*[%$€£]?$/;

// In a table, | separates cells and a line break ends the row.
const escapeCell = (cell) =>
  cell
    .trim()
    .replace(/\\(?=\||$)/g, "\\\\")
    .replaceAll("|", "\\|")
    .replace(/\r?\n/g, "<br>");

const readCsv = (text) => ({ rows: parseCsv(text).map(({ cells }) => cells.map(escapeCell)) });

// Where the cells of a column go: "left", "right" or "center".
function sideOf(cells, align) {
  if (align === "center") return "center";
  const isNumeric = cells.length > 0 && cells.every((cell) => NUMBER.test(cell));
  return align === "auto" && isNumeric ? "right" : "left";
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
      label: { en: "CSV, copied cells or a table to tidy up", es: "CSV, celdas copiadas o una tabla que ordenar" },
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
    const { rows, sides: written = [] } = readRows(text) ?? readCsv(text);
    if (!rows.length) throw fail("There are no rows.", "No hay filas.");
    const count = rows.reduce((most, row) => Math.max(most, row.length), 0);
    const sides = Array.from({ length: count }, (_, i) => {
      const cells = rows.slice(1).map((row) => row[i]);
      const side = sideOf(cells.filter(Boolean), align);
      // A table to tidy up says where its columns go.
      return side === "left" ? (written[i] ?? side) : side;
    });
    return writeRows(rows, sides, compact ? 0 : undefined);
  },
};
