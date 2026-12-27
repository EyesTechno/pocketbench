import { noteRepeated, toLines } from "./json-repeated.js";
import { parseLooseJson } from "./loose-json-parse.js";
import { parseJson } from "./parse-json.js";

export default {
  name: { en: "Fix JSON", es: "Arreglar JSON" },
  about: {
    en: "Turn JSON5, JavaScript objects or Python dictionaries into strict JSON",
    es: "Convierte JSON5, objetos de JavaScript o diccionarios de Python en JSON estricto",
  },
  category: "data",
  file: "data.json",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Almost JSON", es: "Casi JSON" },
      example:
        "{\n  // Comments, single quotes and loose commas\n  name: 'Ada',\n  tags: ['math', 'code',],\n  " +
        "active: True,\n}",
    },
  ],

  run({ text }, lang) {
    const { json, repeated } = parseLooseJson(text);
    const value = JSON.stringify(parseJson(json), null, 2);
    const notes = noteRepeated(toLines(text, repeated), lang);
    return notes.length ? [{ label: { en: "JSON", es: "JSON" }, value, file: "data.json" }, ...notes] : value;
  },
};
