import { isLongNumber, parseJson } from "./parse-json.js";
import { parseYaml } from "./yaml-parse.js";

// Words that some YAML reader takes for true, false or null.
const RESERVED = /^(?:true|false|null|yes|no|on|off|y|n)$/i;
const quoted = (text) => JSON.stringify(text).replace(/[\x7f-\x9f\u2028\u2029\ufeff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
const scalar = (text) => (/^[\p{L}_/][\p{L}\p{M}\p{N}_ ./@+-]*$/u.test(text) && !text.endsWith(" ") && !RESERVED.test(text) ? text : quoted(text));
// YAML 1.1 readers take 1e+21 for text, but not 1.0e+21.
const plain = (value) => JSON.stringify(value).replace(/^(-?\d+)e/i, "$1.0e");
const isTree = (v) => v !== null && typeof v === "object" && !isLongNumber(v) && Object.keys(v).length > 0;

function block(text, pad) {
  // Text with several lines reads better as a block, if nothing in it would be lost.
  if (!/^[^\s][^]*\n/.test(text) || /[^\P{C}\n\t]|[\u2028\u2029]/u.test(text) || /\n\n$/.test(text) || /[ \t](?:\n|$)/.test(text)) return quoted(text);
  const end = text.endsWith("\n");
  return `|${end ? "" : "-"}\n${(end ? text.slice(0, -1) : text).split("\n").map((line) => (line ? pad + line : "")).join("\n")}`;
}

function write(value, depth) {
  const pad = "  ".repeat(depth);
  const child = (v) => (isTree(v) ? null : typeof v === "string" ? (v.includes("\n") ? block(v, `${pad}  `) : scalar(v)) : plain(v));
  if (Array.isArray(value)) return value.map((v) => `${pad}- ${child(v) ?? write(v, depth + 1).trimStart()}`).join("\n");
  return Object.keys(value).map((key) => {
    const v = value[key];
    return `${pad}${scalar(key)}:${isTree(v) ? `\n${write(v, depth + 1)}` : ` ${child(v)}`}`;
  }).join("\n");
}

export default {
  name: { en: "YAML and JSON", es: "YAML y JSON" },
  about: { en: "Convert YAML to JSON, or JSON to YAML", es: "Convierte YAML en JSON, o JSON en YAML" },
  category: "data",
  fields: [
    { id: "text", type: "textarea", label: { en: "YAML or JSON", es: "YAML o JSON" }, example: "name: deploy\ncountry: no # stays as text\nsteps:\n  - run: |\n      npm ci\n      npm test\n    retry: 2" },
    { id: "mode", type: "select", label: { en: "Convert", es: "Convertir" }, options: { json: { en: "YAML to JSON", es: "YAML a JSON" }, yaml: { en: "JSON to YAML", es: "JSON a YAML" } } },
  ],
  run({ text, mode }) {
    const label = { en: "Result", es: "Resultado" };
    if (mode === "yaml") {
      const data = parseJson(text);
      return [{ label, value: `${isTree(data) ? write(data, 0) : typeof data === "string" ? quoted(data) : plain(data)}\n`, file: "data.yaml" }];
    }
    const documents = parseYaml(text), many = documents.length > 1;
    return [{ label: many ? { en: `List of ${documents.length} documents`, es: `Lista de ${documents.length} documentos` } : label, value: JSON.stringify(many ? documents : documents[0] ?? null, null, 2), file: "data.json" }];
  },
};
