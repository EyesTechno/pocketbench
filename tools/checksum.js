import { utf8 } from "./bytes.js";
import { crc32, md5 } from "./rolling.js";

function hashOf(create, bytes) {
  const hash = create();
  hash.add(bytes);
  return hash.end();
}

export default {
  name: { en: "MD5 and CRC-32", es: "MD5 y CRC-32" },
  about: {
    en: "Checksums of a text, to compare files and cache keys",
    es: "Sumas de comprobación de un texto, para comparar archivos y claves de caché",
  },
  category: "security",
  fields: [
    {
      id: "text",
      type: "textarea",
      exact: true,
      label: {
        en: "Text (line breaks count as LF, except in a file you open)",
        es: "Texto (los saltos de línea cuentan como LF, salvo en un archivo que abras)",
      },
      example: "Hello, world",
    },
  ],

  run({ text }, lang) {
    const bytes = utf8(text);
    return [
      { label: { en: "MD5", es: "MD5" }, value: hashOf(md5, bytes) },
      { label: { en: "CRC-32", es: "CRC-32" }, value: hashOf(crc32, bytes) },
      {
        label: { en: "Keep in mind", es: "Ten en cuenta" },
        value: {
          en:
            "They find accidental changes only. For passwords or signatures they are not safe: use SHA-256 to " +
            "protect against tampering.",
          es:
            "Solo detectan cambios accidentales. No son seguros para contraseñas ni firmas: usa SHA-256 para " +
            "protegerte de manipulaciones.",
        }[lang],
      },
    ];
  },
};
