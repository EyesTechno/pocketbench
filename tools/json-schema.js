import { withRepeated } from "./json-repeated.js";
import { shape } from "./json-shape.js";
import { parseJson } from "./parse-json.js";
import { same } from "./texts.js";

// Writes the schema of a shape, as json-shape.js gives it.
function describe({ kinds, fields, items }) {
  const types = [...kinds];
  if (fields) types.push("object");
  if (items) types.push("array");
  types.sort();
  const schema = {};
  if (types.length) schema.type = types.length > 1 ? types : types[0];
  if (fields) {
    schema.properties = Object.fromEntries(fields.map((field) => [field.key, describe(field.shape)]));
    const required = fields.filter(({ optional }) => !optional).map(({ key }) => key);
    if (required.length) schema.required = required;
  }
  const ofItems = items ? describe(items) : {};
  if (Object.keys(ofItems).length) schema.items = ofItems;
  return schema;
}

export default {
  name: { en: "JSON Schema maker", es: "Crear un JSON Schema" },
  about: {
    en: "Write a JSON Schema from an example document",
    es: "Escribe un JSON Schema a partir de un ejemplo",
  },
  category: "data",
  file: "schema.json",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Example JSON", es: "JSON de ejemplo" },
      example:
        '{"id":7,"name":"Ada","posts":[{"title":"Hello","likes":3},{"title":"Bye","likes":null},{"title":"Again"}]}',
    },
    {
      id: "each",
      type: "checkbox",
      label: {
        en: "The JSON is a list of examples of the same thing",
        es: "El JSON es una lista de ejemplos de lo mismo",
      },
    },
  ],

  run({ text, each }, lang) {
    const data = parseJson(text);
    const schema = describe(shape(each && Array.isArray(data) ? data : [data]));
    const value = JSON.stringify({ $schema: "https://json-schema.org/draft/2020-12/schema", ...schema }, null, 2);
    return withRepeated({ label: same("JSON Schema"), value, file: "schema.json" }, text, lang);
  },
};
