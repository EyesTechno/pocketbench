import { digest, toBase64, toHex, utf8 } from "./bytes.js";

export default {
  name: { en: "SHA hashes", es: "Hashes SHA" },
  about: {
    en: "SHA-256, SHA-384, SHA-512 and SHA-1 of a text, also as an integrity attribute",
    es: "SHA-256, SHA-384, SHA-512 y SHA-1 de un texto, también como atributo integrity",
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
    {
      id: "format",
      type: "select",
      label: { en: "Format", es: "Formato" },
      options: {
        hex: { en: "Hexadecimal", es: "Hexadecimal" },
        base64: { en: "Base64", es: "Base64" },
        sri: { en: "Integrity attribute (SRI)", es: "Atributo integrity (SRI)" },
      },
    },
  ],

  run({ text, format }) {
    // Browsers do not accept SHA-1 in an integrity attribute.
    const algorithms = ["SHA-256", "SHA-384", "SHA-512", ...(format === "sri" ? [] : ["SHA-1"])];
    return Promise.all(
      algorithms.map(async (algorithm) => {
        const bytes = await digest(algorithm, utf8(text));
        const value = format === "hex" ? toHex(bytes) : toBase64(bytes);
        return {
          label: { en: algorithm, es: algorithm },
          value: format === "sri" ? `${algorithm.replace("-", "").toLowerCase()}-${value}` : value,
        };
      }),
    );
  },
};
