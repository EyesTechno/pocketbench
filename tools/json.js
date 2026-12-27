import { findRepeated } from "./json-repeated.js";
import { ordered } from "./key-order.js";
import { isTree, parseJson } from "./parse-json.js";

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!isTree(value)) return value;
  const keys = Object.keys(value).sort();
  return ordered(new Map(keys.map((key) => [key, sortKeys(value[key])])));
}

const MOST_NOTES = 20;

// JSON lets an object have the same key twice, but almost every program keeps only the last value.
function warnAbout(repeated, lang) {
  const write = {
    en: ({ key, line }) => `Line ${line}: "${key}" is repeated, and only its last value is here.`,
    es: ({ key, line }) => `Línea ${line}: "${key}" está repetida, y aquí solo queda su último valor.`,
  }[lang];
  const others = repeated.length - MOST_NOTES;
  const rest = { en: `And ${others} more.`, es: `Y ${others} más.` }[lang];
  return [...repeated.slice(0, MOST_NOTES).map(write), ...(others > 0 ? [rest] : [])].join("\n");
}

export default {
  name: { en: "JSON formatter", es: "Formatear JSON" },
  about: {
    en: "Check JSON and make it readable or compact",
    es: "Comprueba un JSON y hazlo legible o compacto",
  },
  category: "data",
  file: "data.json",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "JSON", es: "JSON" },
      example: '{"name":"Ada","tags":["math","code"]}',
    },
    {
      id: "indent",
      type: "select",
      label: { en: "Style", es: "Estilo" },
      options: {
        2: { en: "2 spaces", es: "2 espacios" },
        4: { en: "4 spaces", es: "4 espacios" },
        0: { en: "Compact", es: "Compacto" },
      },
      value: "2",
    },
    {
      id: "sort",
      type: "checkbox",
      label: { en: "Sort the keys", es: "Ordenar las claves" },
    },
  ],

  run({ text, indent, sort }, lang = "en") {
    const data = parseJson(text);
    const value = JSON.stringify(sort ? sortKeys(data) : data, null, Number(indent));
    const repeated = findRepeated(text);
    if (!repeated.length) return value;
    return [
      { label: { en: "JSON", es: "JSON" }, value, file: "data.json" },
      { label: { en: "Keep in mind", es: "Ten en cuenta" }, value: warnAbout(repeated, lang) },
    ];
  },
};
