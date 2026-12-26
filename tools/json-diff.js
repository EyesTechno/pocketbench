import { fail } from "./fail.js";
import { isLongNumber, isTree, parseJson, toPointer } from "./parse-json.js";

export function same(a, b) {
  if (!isTree(a) || !isTree(b)) return a === b || (isLongNumber(a) && isLongNumber(b) && a.rawJSON === b.rawJSON);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && same(a[key], b[key]));
}

// Fills `patch` with RFC 6902 operations and `list` with lines that keep the old values. In a patch each place counts
// after the operations before it, and in the list, as in the first document: `path` and `seen`.
function compare(a, b, path, seen, patch, list) {
  const show = (value) => JSON.stringify(value);
  const at = (key) => path + toPointer([key]);
  const was = (key) => seen + toPointer([key]);
  const removed = (key, value, index = key) => {
    patch.push({ op: "remove", path: at(index) });
    list.push(`- ${was(key)}: ${show(value)}`);
  };
  const added = (key, value) => {
    patch.push({ op: "add", path: at(key), value });
    list.push(`+ ${was(key)}: ${show(value)}`);
  };
  if (Array.isArray(a) && Array.isArray(b)) {
    // Items that match at both ends are skipped, so one insertion is one change.
    let start = 0;
    let endA = a.length;
    let endB = b.length;
    while (start < endA && start < endB && same(a[start], b[start])) start++;
    while (endA > start && endB > start && same(a[endA - 1], b[endB - 1])) {
      endA--;
      endB--;
    }
    const both = Math.min(endA, endB);
    for (let i = start; i < both; i++) compare(a[i], b[i], at(i), was(i), patch, list);
    for (let i = both; i < endA; i++) removed(i, a[i], both);
    for (let i = both; i < endB; i++) added(i, b[i]);
  } else if (isTree(a) && isTree(b) && !Array.isArray(a) && !Array.isArray(b)) {
    for (const key of Object.keys(a)) {
      if (Object.hasOwn(b, key)) compare(a[key], b[key], at(key), was(key), patch, list);
      else removed(key, a[key]);
    }
    for (const key of Object.keys(b)) if (!Object.hasOwn(a, key)) added(key, b[key]);
  } else if (!same(a, b)) {
    patch.push({ op: "replace", path, value: b });
    list.push(`~ ${seen || "(root)"}: ${show(a)} → ${show(b)}`);
  }
}

function read(text, en, es) {
  try {
    return parseJson(text);
  } catch (error) {
    throw fail(`${en}: ${error.text.en}`, `${es}: ${error.text.es}`);
  }
}

export default {
  name: { en: "JSON diff", es: "Comparar JSON" },
  about: {
    en: "See what changed between two JSON documents, ignoring the order of keys",
    es: "Mira qué cambia entre dos JSON, sin importar el orden de las claves",
  },
  layout: "compare",
  category: "data",
  fields: [
    {
      id: "before",
      type: "textarea",
      label: { en: "Before", es: "Antes" },
      example: '{"name":"Ada","born":1815,"tags":["math","code"]}',
    },
    {
      id: "after",
      type: "textarea",
      label: { en: "After", es: "Después" },
      example: '{"tags":["math","poetry","code"],"name":"Ada Lovelace"}',
    },
  ],

  run({ before, after }) {
    const patch = [];
    const list = [];
    compare(read(before, "Before", "Antes"), read(after, "After", "Después"), "", "", patch, list);
    if (!list.length) throw fail("Both have the same data.", "Los dos tienen los mismos datos.");
    return [
      { label: { en: "Changes", es: "Cambios" }, value: list.join("\n") },
      { label: { en: "JSON Patch (RFC 6902)", es: "JSON Patch (RFC 6902)" }, value: JSON.stringify(patch, null, 2) },
    ];
  },
};
