import { fail } from "./fail.js";

const encode = {
  value: encodeURIComponent,
  // Escapes that are already there, and the brackets of an IPv6 address, stay as they are.
  address: (text) =>
    encodeURI(text)
      .replace(/%25(?=[0-9a-f]{2})/gi, "%")
      .replace(/^([a-z][a-z0-9+.-]*:\/\/(?:[^/?#]*@)?)%5B([0-9a-f:.]+)%5D/i, "$1[$2]"),
  form: (text) => new URLSearchParams([["", text]]).toString().slice(1),
};

const decode = {
  value: decodeURIComponent,
  address: decodeURI,
  form: (text) => decodeURIComponent(text.replaceAll("+", " ")),
};

export default {
  name: { en: "URL encoder", es: "Codificar URL" },
  about: {
    en: "Encode text for a web address with %20 and the like, or decode it",
    es: "Codifica texto para una dirección web con %20 y similares, o descodifícalo",
  },
  category: "encode",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Text", es: "Texto" },
      example: "coffee & cake: 50% off",
    },
    {
      id: "mode",
      type: "select",
      label: { en: "Action", es: "Acción" },
      options: { encode: { en: "Encode", es: "Codificar" }, decode: { en: "Decode", es: "Descodificar" } },
    },
    {
      id: "kind",
      type: "select",
      label: { en: "The text is", es: "El texto es" },
      options: {
        value: { en: "One value of an address", es: "Un valor de una dirección" },
        form: { en: "A form value (spaces as +)", es: "Un valor de formulario (espacios como +)" },
        address: {
          en: "A whole address (keeps / ? & =)",
          es: "Una dirección completa (conserva / ? & =)",
        },
      },
    },
  ],

  run({ text, mode, kind }) {
    if (mode === "encode") {
      if (!text.isWellFormed()) {
        throw fail(
          "The text has half of a character, such as a cut emoji.",
          "El texto tiene medio carácter, como un emoji cortado.",
        );
      }
      return encode[kind](text);
    }
    try {
      return decode[kind](text);
    } catch {
      throw fail(
        "There is a % that is not followed by a valid code. A plain % is written %25.",
        "Hay un % sin un código válido detrás. Un % normal se escribe %25.",
      );
    }
  },
};
