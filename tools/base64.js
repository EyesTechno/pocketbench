import { fail } from "./fail.js";

export default {
  name: { en: "Base64", es: "Base64" },
  about: { en: "Encode text as Base64, or decode it", es: "Codifica texto en Base64 o descodifícalo" },
  category: "encode",
  fields: [
    { id: "text", type: "textarea", exact: true, label: { en: "Text", es: "Texto" }, example: "Hello, world" },
    { id: "mode", type: "select", label: { en: "Action", es: "Acción" }, options: { encode: { en: "Encode", es: "Codificar" }, decode: { en: "Decode", es: "Descodificar" } } },
    { id: "url", type: "checkbox", label: { en: "Safe for URLs", es: "Apto para URL" } },
  ],
  run({ text, mode, url }) {
    if (mode === "encode") {
      const code = btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(""));
      return url ? code.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : code;
    }
    try {
      const bytes = Uint8Array.from(atob(text.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch { throw fail("This is not Base64 text.", "Esto no es texto en Base64."); }
  },
};
