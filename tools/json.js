import { fail } from "./fail.js";

export default {
  name: { en: "JSON formatter", es: "Formatear JSON" },
  about: { en: "Check JSON and make it readable or compact", es: "Comprueba un JSON y hazlo legible o compacto" },
  fields: [
    { id: "text", type: "textarea", label: { en: "JSON", es: "JSON" }, example: '{"name":"Ada","tags":["math","code"]}' },
    { id: "indent", type: "select", label: { en: "Style", es: "Estilo" }, options: { 2: { en: "2 spaces", es: "2 espacios" }, 4: { en: "4 spaces", es: "4 espacios" }, 0: { en: "Compact", es: "Compacto" } }, value: "2" },
  ],
  run({ text, indent }) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw fail(`Not valid JSON: ${e.message}`, `No es un JSON válido: ${e.message}`); }
    return JSON.stringify(data, null, Number(indent));
  },
};
