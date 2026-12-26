import { fail } from "./fail.js";
import { parsePath } from "./json-path-parse.js";
import { queryPath } from "./json-path-query.js";
import { isTree, parseJson, toPointer } from "./parse-json.js";

// RFC 9535 writes these characters in its own way inside quotes.
const SPECIAL = { "\b": "\\b", "\t": "\\t", "\n": "\\n", "\f": "\\f", "\r": "\\r", "'": "\\'", "\\": "\\\\" };

function escapeCharacter(character) {
  return SPECIAL[character] || `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`;
}

// Writes a path as RFC 9535 does, such as $['books'][0].
function writePath(keys) {
  const steps = keys.map((key) => {
    return typeof key === "number" ? `[${key}]` : `['${key.replace(/[\0-\x1f'\\]/g, escapeCharacter)}']`;
  });
  return `$${steps.join("")}`;
}

// The ways to write a path start with $, but people often leave it out: books[0], .books or ["books"].
function completePath(text) {
  if (text.startsWith("$")) return text;
  return /^[.[]/.test(text) ? `$${text}` : `$.${text}`;
}

// In an address, a JSON Pointer goes after # with % codes.
function decodePointer(text) {
  if (!text.startsWith("#")) return text;
  try {
    return decodeURIComponent(text.slice(1));
  } catch {
    throw fail("There is a % that is not followed by a valid code.", "Hay un % sin un código válido detrás.");
  }
}

// Finds the value of a JSON Pointer (RFC 6901). Returns a list, as queryPath does.
function queryPointer(root, input) {
  const text = decodePointer(input);
  if (/~(?![01])/.test(text)) throw fail("In a JSON Pointer, ~ is written ~0.", "En un JSON Pointer, ~ se escribe ~0.");
  const path = [];
  let value = root;
  for (const part of text.split("/").slice(1)) {
    const name = part.replaceAll("~1", "/").replaceAll("~0", "~");
    if (!isTree(value)) return [];
    const isList = Array.isArray(value);
    const isThere = isList ? /^(0|[1-9]\d*)$/.test(name) && Number(name) < value.length : Object.hasOwn(value, name);
    if (!isThere) return [];
    path.push(isList ? Number(name) : name);
    value = value[name];
  }
  return [{ value, path }];
}

export default {
  name: { en: "JSON path", es: "Ruta en un JSON" },
  about: {
    en: "Take values out of a JSON document with JSONPath or JSON Pointer",
    es: "Saca valores de un JSON con JSONPath o JSON Pointer",
  },
  category: "data",
  file: "values.json",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "JSON", es: "JSON" },
      example: '{"books":[{"title":"Emma","price":8},{"title":"Dune","price":12},{"title":"Ulysses","price":9}]}',
    },
    {
      id: "path",
      type: "text",
      label: {
        en: "Path, such as $.books[0].title or /books/0/title",
        es: "Ruta, como $.books[0].title o /books/0/title",
      },
      example: "$.books[?@.price < 10].title",
    },
  ],

  run({ text, path }) {
    const root = parseJson(text);
    const input = path.trim();
    const isPointer = /^#?(\/|$)/.test(input);
    const found = isPointer ? queryPointer(root, input) : queryPath(root, parsePath(completePath(input)));
    if (!found.length) throw fail("Nothing matches this path.", "Nada coincide con esta ruta.");
    const paths = found.map((node) => node.path);
    return [
      {
        label: { en: `Values: ${found.length}`, es: `Valores: ${found.length}` },
        value: JSON.stringify(found.length === 1 ? found[0].value : found.map(({ value }) => value), null, 2),
      },
      {
        label: { en: "Exact paths", es: "Rutas exactas" },
        value: paths.map(writePath).join("\n"),
        file: "paths.txt",
      },
      {
        label: { en: "As JSON Pointer", es: "Como JSON Pointer" },
        value: paths.map((keys) => toPointer(keys) || '""').join("\n"),
        file: "pointers.txt",
      },
    ];
  },
};
