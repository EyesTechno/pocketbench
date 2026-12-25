import { shape } from "./json-shape.js";
import { parseJson } from "./parse-json.js";

const describe = (s) => {
  const types = [...s.kinds, ...(s.fields ? ["object"] : []), ...(s.items ? ["array"] : [])].sort(), out = {};
  if (types.length) out.type = types.length > 1 ? types : types[0];
  if (s.fields) {
    out.properties = Object.fromEntries(s.fields.map(({ key, shape: field }) => [key, describe(field)]));
    const required = s.fields.filter((field) => !field.optional).map(({ key }) => key);
    if (required.length) out.required = required;
  }
  if (s.items) { const items = describe(s.items); if (Object.keys(items).length) out.items = items; }
  return out;
};

export default {
  name: { en: "JSON Schema maker", es: "Crear un JSON Schema" },
  about: { en: "Write a JSON Schema from an example document", es: "Escribe un JSON Schema a partir de un ejemplo" },
  category: "data",
  file: "schema.json",
  fields: [
    { id: "text", type: "textarea", label: { en: "Example JSON", es: "JSON de ejemplo" }, example: '{"id":7,"name":"Ada","posts":[{"title":"Hello","likes":3},{"title":"Bye","likes":null},{"title":"Again"}]}' },
    { id: "each", type: "checkbox", label: { en: "The JSON is a list of examples of the same thing", es: "El JSON es una lista de ejemplos de lo mismo" } },
  ],
  run({ text, each }) {
    const data = parseJson(text);
    return JSON.stringify({ $schema: "https://json-schema.org/draft/2020-12/schema", ...describe(shape(each && Array.isArray(data) ? data : [data])) }, null, 2);
  },
};
