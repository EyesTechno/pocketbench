import { parseJson } from "./parse-json.js";

export default {
  name: { en: "JSON formatter", es: "Formatear JSON" },
  about: { en: "Check JSON and make it readable or compact", es: "Comprueba un JSON y hazlo legible o compacto" },
  category: "data",
  file: "data.json",
  fields: [
    { id: "text", type: "textarea", label: { en: "JSON", es: "JSON" }, example: '{"name":"Ada","tags":["math","code"]}' },
    { id: "indent", type: "select", label: { en: "Style", es: "Estilo" }, options: { 2: { en: "2 spaces", es: "2 espacios" }, 4: { en: "4 spaces", es: "4 espacios" }, 0: { en: "Compact", es: "Compacto" } }, value: "2" },
  ],
  run: ({ text, indent }) => JSON.stringify(parseJson(text), null, Number(indent)),
};
