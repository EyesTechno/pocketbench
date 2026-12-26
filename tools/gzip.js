import { fail } from "./fail.js";
import { same } from "./texts.js";

const isAction = (wanted) => (values) => values.action === wanted;

export default {
  name: { en: "Gzip and deflate", es: "Gzip y deflate" },
  about: {
    en: "Compress a text or a file and see how small it gets, or open what is compressed",
    es: "Comprime un texto o un archivo y mira cuánto ocupa, o abre lo que está comprimido",
  },
  category: "encode",
  fields: [
    {
      id: "action",
      type: "select",
      label: { en: "Action", es: "Acción" },
      options: {
        compress: { en: "Compress", es: "Comprimir" },
        open: { en: "Decompress", es: "Descomprimir" },
      },
    },
    {
      id: "text",
      type: "textarea",
      exact: true,
      label: {
        en: "Text (Base64 or hexadecimal to decompress)",
        es: "Texto (Base64 o hexadecimal para descomprimir)",
      },
      example: '{"items": [{"id": 1, "name": "one"}, {"id": 2, "name": "two"}, {"id": 3, "name": "three"}]}',
      when: ({ file }) => !file,
    },
    {
      id: "file",
      type: "file",
      label: { en: "Or a file (it stays on your device)", es: "O un archivo (no sale de tu dispositivo)" },
    },
    {
      id: "format",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: {
        gzip: same("gzip"),
        deflate: { en: "deflate (zlib)", es: "deflate (zlib)" },
        "deflate-raw": { en: "deflate, without zlib", es: "deflate, sin zlib" },
      },
      when: isAction("compress"),
    },
  ],

  async run({ action, file, text, format }, lang = "en") {
    if (!file && !text) throw fail("Choose a file or write a text.", "Elige un archivo o escribe un texto.");
    const { compress, open } = await import("./gzip-streams.js");
    return action === "open" ? open({ file, text }, lang) : compress({ file, text, format }, lang);
  },
};
