import { fail } from "./fail.js";
import { fromBase64, toBase64, utf8 } from "./bytes.js";

const HEADER = /^(?:-H\s+)?["']?(?:(?:proxy-)?authorization["']?\s*:\s*)?["']?basic\s+([^\s:"']+)["',;]*$/i;

const readPair = (base64) => new TextDecoder("utf-8", { fatal: true }).decode(fromBase64(base64));

// The Base64 of a header, or of a text that is only its last part.
function findBase64(text) {
  const [, inHeader] = HEADER.exec(text) ?? [];
  if (inHeader || text.includes(":")) return inHeader;
  try {
    return readPair(text).includes(":") ? text : undefined;
  } catch {
    return undefined;
  }
}

export default {
  name: { en: "Basic auth header", es: "Cabecera Basic auth" },
  about: {
    en: "Write the Authorization header for a user and password, or read one",
    es: "Escribe la cabecera Authorization de un usuario y su contraseña, o lee una",
  },
  category: "web",
  fields: [
    {
      id: "text",
      type: "text",
      label: {
        en: "user:password, or a header to read",
        es: "usuario:contraseña, o una cabecera para leer",
      },
      example: "Aladdin:open sesame",
    },
  ],

  run({ text }, lang) {
    const base64 = findBase64(text.trim());
    if (base64) {
      let pair;
      try {
        pair = readPair(base64);
      } catch {
        throw fail(
          "The part after “Basic” is not valid Base64 text.",
          "Lo que va después de «Basic» no es texto válido en Base64.",
        );
      }
      const colon = pair.indexOf(":");
      if (colon < 0) {
        throw fail("There is no colon between user and password.", "Faltan los dos puntos entre usuario y contraseña.");
      }
      const show = (value) => value || { en: "(empty)", es: "(vacío)" }[lang];
      return [
        { label: { en: "User", es: "Usuario" }, value: show(pair.slice(0, colon)) },
        { label: { en: "Password", es: "Contraseña" }, value: show(pair.slice(colon + 1)) },
      ];
    }
    if (!text.includes(":")) {
      throw fail(
        "Put a colon between user and password. The user cannot contain one.",
        "Pon dos puntos entre usuario y contraseña. El usuario no puede llevarlos.",
      );
    }
    if (/\p{Cc}/u.test(text)) throw fail("Control characters are not allowed.", "No se admiten caracteres de control.");
    return [
      { label: { en: "Header", es: "Cabecera" }, value: `Authorization: Basic ${toBase64(utf8(text))}` },
      {
        label: { en: "Keep in mind", es: "Ten en cuenta" },
        value: {
          en: "This is encoded, not encrypted: anyone who sees it can read the password. Send it only over HTTPS.",
          es: "Está codificado, no cifrado: quien lo vea puede leer la contraseña. Envíalo solo por HTTPS.",
        }[lang],
      },
    ];
  },
};
