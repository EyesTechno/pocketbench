import { fromBase64, toBase64, toBase64Url, utf8 } from "./bytes.js";
import { fail } from "./fail.js";

export default {
  name: { en: "Base64", es: "Base64" },
  about: {
    en: "Encode text as Base64, or decode it",
    es: "Codifica texto en Base64 o descodifícalo",
  },
  category: "encode",
  fields: [
    {
      id: "text",
      type: "textarea",
      exact: true,
      label: { en: "Text", es: "Texto" },
      example: "Hello, world",
    },
    {
      id: "mode",
      type: "select",
      label: { en: "Action", es: "Acción" },
      options: { encode: { en: "Encode", es: "Codificar" }, decode: { en: "Decode", es: "Descodificar" } },
    },
    {
      id: "url",
      type: "checkbox",
      label: { en: "Safe for URLs", es: "Apto para URL" },
    },
  ],

  run({ text, mode, url }) {
    if (mode === "encode") return url ? toBase64Url(utf8(text)) : toBase64(utf8(text));
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(fromBase64(text));
    } catch {
      throw fail("This is not Base64 text.", "Esto no es texto en Base64.");
    }
  },
};
