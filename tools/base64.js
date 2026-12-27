import { fromBase64, toBase64, toBase64Url, utf8 } from "./bytes.js";
import { fail } from "./fail.js";
import { IN_UTF16, readUtf16 } from "./utf16.js";

function readBase64(text) {
  // The address of an image or a file, which another tool opens.
  if (/^\s*data:/i.test(text)) throw notText();
  try {
    return fromBase64(text);
  } catch {
    throw fail(
      "This is not Base64. To turn a text into Base64, choose Encode.",
      "Esto no es Base64. Para pasar un texto a Base64, elige Codificar.",
    );
  }
}

const notText = () =>
  fail(
    "This Base64 is a file, not a text. Open it with Base64 to image or file.",
    "Este Base64 es un archivo, no un texto. Ábrelo con Base64 a imagen o archivo.",
  );

function readText(bytes) {
  const wide = readUtf16(bytes);
  if (wide !== null) return [{ label: IN_UTF16, value: wide }];
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw notText();
  }
}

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
    return readText(readBase64(text));
  },
};
