import { fromBase64, toBase64, toHex, utf8 } from "./bytes.js";
import { fail } from "./fail.js";
import { same } from "./texts.js";

const ALGORITHMS = ["SHA-256", "SHA-384", "SHA-512", "SHA-1"];

function readKey(key, format) {
  if (format === "text") return utf8(key);
  if (format === "hex") {
    const digits = key.replace(/\s/g, "");
    if (!/^([\da-f]{2})*$/i.test(digits)) {
      throw fail(
        "The key is not hexadecimal: use pairs of digits from 0 to f.",
        "La clave no es hexadecimal: usa pares de dígitos de 0 a f.",
      );
    }
    return Uint8Array.from(digits.match(/../g) || [], (pair) => parseInt(pair, 16));
  }
  try {
    return fromBase64(key);
  } catch {
    throw fail("The key is not Base64.", "La clave no está en Base64.");
  }
}

const CORRECT = { en: "Yes, the signature is correct.", es: "Sí, la firma es correcta." };

const WRONG = {
  en:
    "No. Check the key, its format, the hash and that the message is exactly the same, spaces and line " +
    "breaks included.",
  es:
    "No. Revisa la clave, su formato, el hash y que el mensaje sea exactamente igual, con sus espacios " +
    "y saltos de línea.",
};

// Base64 can be written with other signs in addresses, and without the = at the end.
const normalizeBase64 = (text) => text.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");

export default {
  name: { en: "HMAC signature", es: "Firma HMAC" },
  about: {
    en: "Sign a message with a key, or check the signature of a webhook",
    es: "Firma un mensaje con una clave o comprueba la firma de un webhook",
  },
  category: "security",
  fields: [
    {
      id: "text",
      type: "textarea",
      exact: true,
      label: {
        en: "Message (line breaks count as LF, except in a file you open)",
        es: "Mensaje (los saltos de línea cuentan como LF, salvo en un archivo que abras)",
      },
      example: "what do ya want for nothing?",
    },
    {
      id: "key",
      type: "text",
      label: { en: "Key", es: "Clave" },
      example: "Jefe",
    },
    {
      id: "format",
      type: "select",
      label: { en: "Key format", es: "Formato de la clave" },
      options: { text: { en: "Text", es: "Texto" }, hex: same("Hexadecimal"), base64: same("Base64") },
    },
    {
      id: "algorithm",
      type: "select",
      label: { en: "Hash", es: "Hash" },
      options: Object.fromEntries(ALGORITHMS.map((name) => [name, same(name)])),
    },
    {
      id: "expected",
      type: "text",
      label: {
        en: "Signature to check (optional)",
        es: "Firma que quieres comprobar (opcional)",
      },
    },
  ],

  async run({ text, key, format, algorithm, expected }, lang) {
    const bytes = readKey(key, format);
    if (!bytes.length) throw fail("Type a key.", "Escribe una clave.");
    const secret = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: algorithm }, false, ["sign"]);
    const signature = new Uint8Array(await crypto.subtle.sign("HMAC", secret, utf8(text)));
    const hex = toHex(signature);
    const base64 = toBase64(signature);
    // Webhooks often write the hash first, as in "sha256=...".
    const given = expected.trim().replace(/^sha-?\d+=/i, "");
    const isCorrect = given.toLowerCase() === hex || normalizeBase64(given) === normalizeBase64(base64);
    const results = [
      { label: same("Hexadecimal"), value: hex },
      { label: same("Base64"), value: base64 },
    ];
    if (given) {
      const answer = isCorrect ? CORRECT : WRONG;
      results.unshift({ label: { en: "Does it match?", es: "¿Coincide?" }, value: answer[lang] });
    }
    return results;
  },
};
