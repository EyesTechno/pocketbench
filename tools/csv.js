import { fail } from "./fail.js";
import { parseCsv } from "./csv-parse.js";
import { withRepeated } from "./json-repeated.js";
import { ordered } from "./key-order.js";
import { isRecord, looksLikeJson, parseJson } from "./parse-json.js";
import { same } from "./texts.js";

// The value of a cell as a number or true and false, if it looks like one.
function readType(cell) {
  if (cell === "true" || cell === "false") return cell === "true";
  // Only when nothing is lost: 007, 1.50 and very long IDs stay as text.
  return /^-?\d/.test(cell) && String(Number(cell)) === cell ? Number(cell) : cell;
}

function toJson(text, separator, header, types) {
  const rows = parseCsv(text, separator);
  const value = types ? readType : (cell) => cell;
  if (!header) return rows.map((row) => row.cells.map(value));
  if (!rows.length) return [];
  const names = rows[0].cells.map((name, i) => name.trim() || `column${i + 1}`);
  const repeated = names.find((name, i) => names.indexOf(name) !== i);
  if (repeated !== undefined) {
    throw fail(`The column "${repeated}" appears twice.`, `La columna "${repeated}" está repetida.`);
  }
  return rows.slice(1).map(({ line, cells }) => {
    if (cells.length > names.length) {
      throw fail(
        `Line ${line} has ${cells.length} values for ${names.length} columns.`,
        `La línea ${line} tiene ${cells.length} valores para ${names.length} columnas.`,
      );
    }
    return ordered(new Map(names.map((name, i) => [name, value(cells[i] ?? "")])));
  });
}

function toText(value) {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}

function toCsv(text, separator, header) {
  const data = parseJson(text);
  const list = isRecord(data) ? [data] : data;
  const records = Array.isArray(list) && list.every(isRecord);
  if (!Array.isArray(list) || !(records || list.every(Array.isArray))) {
    throw fail(
      "The JSON must be a list of objects or a list of lists.",
      "El JSON debe ser una lista de objetos o una lista de listas.",
    );
  }
  const writeCell = (value) => {
    const plain = toText(value);
    const needsQuotes = plain.includes(separator) || /["\r\n]|^\s|\s$/.test(plain);
    return needsQuotes ? `"${plain.replaceAll('"', '""')}"` : plain;
  };

  const names = records ? [...new Set(list.flatMap(Object.keys))] : [];
  const rows = records ? list.map((item) => names.map((name) => (Object.hasOwn(item, name) ? item[name] : ""))) : list;
  // A row with a single empty value needs quotes, or it would read as a blank line.
  return (records && header ? [names, ...rows] : rows)
    .map((row) => row.map(writeCell).join(separator) || '""')
    .join("\n");
}

const isToCsv = ({ text, mode }) => (mode === "auto" ? looksLikeJson(text) : mode === "csv");

export default {
  name: { en: "CSV and JSON", es: "CSV y JSON" },
  about: {
    en: "Convert CSV to JSON, or JSON to CSV",
    es: "Convierte CSV en JSON, o JSON en CSV",
  },
  category: "data",
  file: (values) => (isToCsv(values) ? "data.csv" : "data.json"),
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "CSV or JSON", es: "CSV o JSON" },
      example: 'name,born,note\nAda,1815,"math, code"\nGrace,1906,',
    },
    {
      id: "mode",
      type: "select",
      label: { en: "Convert", es: "Convertir" },
      options: {
        auto: { en: "Automatic", es: "Automático" },
        json: { en: "CSV to JSON", es: "CSV a JSON" },
        csv: { en: "JSON to CSV", es: "JSON a CSV" },
      },
    },
    {
      id: "separator",
      type: "select",
      label: { en: "Separator", es: "Separador" },
      options: {
        auto: { en: "Automatic", es: "Automático" },
        ",": { en: "Comma", es: "Coma" },
        ";": { en: "Semicolon", es: "Punto y coma" },
        "\t": { en: "Tab", es: "Tabulador" },
        "|": { en: "Vertical bar", es: "Barra vertical" },
      },
    },
    {
      id: "header",
      type: "checkbox",
      label: {
        en: "The first row has the column names",
        es: "La primera fila tiene los nombres de las columnas",
      },
      value: true,
    },
    {
      id: "types",
      type: "checkbox",
      label: {
        en: "Read numbers, true and false as such",
        es: "Leer números, true y false como tales",
      },
      value: true,
    },
  ],

  run(values, lang) {
    const { text, separator, header, types } = values;
    if (isToCsv(values)) {
      const value = toCsv(text, separator === "auto" ? "," : separator, header);
      return withRepeated({ label: same("CSV"), value, file: "data.csv" }, text, lang);
    }
    return JSON.stringify(toJson(text, separator === "auto" ? "" : separator, header, types), null, 2);
  },
};
