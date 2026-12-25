import { fail } from "./fail.js";
import { parseJson } from "./parse-json.js";
import { parsePath, queryPath } from "./json-path-query.js";

// RFC 9535 writes these characters in its own way inside quotes.
const SPECIAL = { "\b": "\\b", "\t": "\\t", "\n": "\\n", "\f": "\\f", "\r": "\\r", "'": "\\'", "\\": "\\\\" };
const step = (key) => (typeof key === "number" ? `[${key}]` : `['${key.replace(/[\0-\x1f'\\]/g, (c) => SPECIAL[c] || `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)}']`);

function pointer(root, text) {
  if (text.startsWith("#")) { try { text = decodeURIComponent(text.slice(1)); } catch { throw fail("There is a % that is not followed by a valid code.", "Hay un % sin un código válido detrás."); } }
  if (/~(?![01])/.test(text)) throw fail("In a JSON Pointer, ~ is written ~0.", "En un JSON Pointer, ~ se escribe ~0.");
  const path = [];
  let value = root;
  for (const part of text.split("/").slice(1)) {
    const name = part.replaceAll("~1", "/").replaceAll("~0", "~"), list = Array.isArray(value);
    const found = value !== null && typeof value === "object" && (list ? /^(0|[1-9]\d*)$/.test(name) && Number(name) < value.length : Object.hasOwn(value, name));
    if (!found) return [];
    path.push(list ? Number(name) : name); value = value[name];
  }
  return [{ value, path }];
}

export default {
  name: { en: "JSON path", es: "Ruta en un JSON" },
  about: { en: "Take values out of a JSON document with JSONPath or JSON Pointer", es: "Saca valores de un JSON con JSONPath o JSON Pointer" },
  category: "data",
  file: "values.json",
  fields: [
    { id: "text", type: "textarea", label: { en: "JSON", es: "JSON" }, example: '{"books":[{"title":"Emma","price":8},{"title":"Dune","price":12},{"title":"Ulysses","price":9}]}' },
    { id: "path", type: "text", label: { en: "Path, such as $.books[0].title or /books/0/title", es: "Ruta, como $.books[0].title o /books/0/title" }, example: "$.books[?@.price < 10].title" },
  ],
  run({ text, path }) {
    const root = parseJson(text), input = path.trim();
    const found = /^#?(\/|$)/.test(input) ? pointer(root, input) : queryPath(root, parsePath(/^\$/.test(input) ? input : /^[.[]/.test(input) ? `$${input}` : `$.${input}`));
    if (!found.length) throw fail("Nothing matches this path.", "Nada coincide con esta ruta.");
    return [
      { label: { en: `Values: ${found.length}`, es: `Valores: ${found.length}` }, value: JSON.stringify(found.length === 1 ? found[0].value : found.map(({ value }) => value), null, 2) },
      { label: { en: "Exact paths", es: "Rutas exactas" }, value: found.map(({ path: keys }) => `$${keys.map(step).join("")}`).join("\n"), file: "paths.txt" },
      { label: { en: "As JSON Pointer", es: "Como JSON Pointer" }, value: found.map(({ path: keys }) => keys.map((key) => `/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`).join("") || '""').join("\n"), file: "pointers.txt" },
    ];
  },
};
