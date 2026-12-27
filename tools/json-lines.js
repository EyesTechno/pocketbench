import { fail } from "./fail.js";
import { findRepeated, noteRepeated } from "./json-repeated.js";
import { isJson, parseJson } from "./parse-json.js";

// A list in several lines, or alone in its line. Lines can also be lists, such as [1,2] and then [3,4].
function isList(text) {
  const [first, ...others] = text.trim().split("\n");
  return first.startsWith("[") && (!others.length || !isJson(first));
}

export default {
  name: { en: "JSON Lines", es: "JSON Lines" },
  about: {
    en: "Join JSON Lines (NDJSON) logs into one list, or split a list into lines",
    es: "Une registros JSON Lines (NDJSON) en una lista, o separa una lista en líneas",
  },
  category: "data",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "JSON Lines or a JSON list", es: "JSON Lines o una lista JSON" },
      example: '{"level":"info","msg":"Started"}\n{"level":"error","msg":"No space left"}',
    },
    {
      id: "mode",
      type: "select",
      label: { en: "Convert", es: "Convertir" },
      options: {
        auto: { en: "Automatic", es: "Automático" },
        list: { en: "Lines to a list", es: "Líneas a una lista" },
        lines: { en: "A list to lines", es: "Una lista a líneas" },
      },
    },
  ],

  run({ text, mode }, lang) {
    const label = { en: "Result", es: "Resultado" };
    if (mode === "auto" ? isList(text) : mode === "lines") {
      const data = parseJson(text);
      if (!Array.isArray(data)) throw fail("The JSON must be a list.", "El JSON debe ser una lista.");
      if (!data.length) throw fail("The list is empty.", "La lista está vacía.");
      const result = { label, value: data.map((item) => JSON.stringify(item)).join("\n"), file: "data.jsonl" };
      return [result, ...noteRepeated(findRepeated(text), lang)];
    }
    const list = [];
    const repeated = [];
    const lines = text.replace(/^\uFEFF/, "").split("\n");
    for (const [i, line] of lines.entries()) {
      if (!line.trim()) continue;
      try {
        list.push(parseJson(line));
        repeated.push(...findRepeated(line).map(({ key }) => ({ key, line: i + 1 })));
      } catch (error) {
        throw fail(`Line ${i + 1}: ${error.text.en}`, `Línea ${i + 1}: ${error.text.es}`);
      }
    }
    return [{ label, value: JSON.stringify(list, null, 2), file: "data.json" }, ...noteRepeated(repeated, lang)];
  },
};
