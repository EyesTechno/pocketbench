import { findRepeated, noteRepeated } from "./json-repeated.js";
import { isJson, parseJson } from "./parse-json.js";
import { parseYaml } from "./yaml-parse.js";
import { writeYaml } from "./yaml-write.js";

// Every JSON is also YAML, so what is JSON goes to YAML.
const isToYaml = ({ text, mode }) => (mode === "auto" ? isJson(text) : mode === "yaml");

export default {
  name: { en: "YAML and JSON", es: "YAML y JSON" },
  about: {
    en: "Convert YAML to JSON, or JSON to YAML",
    es: "Convierte YAML en JSON, o JSON en YAML",
  },
  category: "data",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "YAML or JSON", es: "YAML o JSON" },
      example:
        "name: deploy\ncountry: no # stays as text\nsteps:\n  - run: |\n      npm ci\n      npm test\n    retry: 2",
    },
    {
      id: "mode",
      type: "select",
      label: { en: "Convert", es: "Convertir" },
      options: {
        auto: { en: "Automatic", es: "Automático" },
        json: { en: "YAML to JSON", es: "YAML a JSON" },
        yaml: { en: "JSON to YAML", es: "JSON a YAML" },
      },
    },
  ],

  run(values, lang) {
    const { text } = values;
    const label = { en: "Result", es: "Resultado" };
    if (isToYaml(values)) {
      const yaml = { label, value: `${writeYaml(parseJson(text))}\n`, file: "data.yaml" };
      return [yaml, ...noteRepeated(findRepeated(text), lang)];
    }
    const documents = parseYaml(text);
    const many = documents.length > 1;
    return [
      {
        label: many
          ? {
              en: `List of ${documents.length} documents`,
              es: `Lista de ${documents.length} documentos`,
            }
          : label,
        value: JSON.stringify(many ? documents : (documents[0] ?? null), null, 2),
        file: "data.json",
      },
    ];
  },
};
