import { fail } from "./fail.js";
import { toBase64, toBase64Url, toHex } from "./bytes.js";

const FORMATS = {
  hex: { en: "Hexadecimal", es: "Hexadecimal" },
  base64: { en: "Base64", es: "Base64" },
  url: { en: "Base64, safe for URLs", es: "Base64, apto para URL" },
};

export default {
  name: { en: "Random keys and secrets", es: "Claves y secretos aleatorios" },
  about: {
    en: "Random bytes for API keys and session secrets, like openssl rand",
    es: "Bytes aleatorios para claves de API y secretos de sesión, como openssl rand",
  },
  category: "generate",
  again: true,
  fields: [
    {
      id: "size",
      type: "number",
      label: { en: "Bytes (32 is right for most uses)", es: "Bytes (32 sirve para casi todo)" },
      value: "32",
      min: 1,
      max: 1024,
      step: 1,
    },
    {
      id: "format",
      type: "select",
      label: { en: "Format to copy", es: "Formato para copiar" },
      options: FORMATS,
    },
  ],

  run({ size, format }) {
    const count = Number(size);
    if (!Number.isInteger(count) || count < 1 || count > 1024) {
      throw fail("Choose from 1 to 1024 bytes.", "Elige entre 1 y 1024 bytes.");
    }
    const bytes = crypto.getRandomValues(new Uint8Array(count));
    const base64 = toBase64(bytes);
    const texts = { hex: toHex(bytes), base64, url: toBase64Url(bytes) };
    // The chosen one comes first, because the page copies the first result.
    return Object.keys(FORMATS)
      .sort((a, b) => (b === format) - (a === format))
      .map((id, i) => ({
        label: i ? { en: `The same in ${FORMATS[id].en}`, es: `Lo mismo en ${FORMATS[id].es}` } : FORMATS[id],
        value: texts[id],
      }));
  },
};
