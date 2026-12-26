import { fail } from "./fail.js";
import { readDate } from "./read-date.js";
import { same } from "./texts.js";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const ALGORITHMS = ["SHA-1", "SHA-256", "SHA-512"];
const LONGEST = 3600;

function base32(text) {
  const clean = text.toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
  const bytes = [];
  let bits = 0;
  let value = 0;
  for (const letter of clean) {
    const digit = ALPHABET.indexOf(letter);
    if (digit < 0) {
      throw fail(
        "The secret is not Base32: it only has letters and the digits 2 to 7.",
        "El secreto no está en Base32: solo lleva letras y los números del 2 al 7.",
      );
    }
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >> bits) & 255);
      value &= (1 << bits) - 1;
    }
  }
  if (!bytes.length) throw fail("Type a secret.", "Escribe un secreto.");
  return Uint8Array.from(bytes);
}

async function codeOf(key, counter, digits) {
  const message = new DataView(new ArrayBuffer(8));
  message.setBigUint64(0, BigInt(counter));
  const signature = new DataView(await crypto.subtle.sign("HMAC", key, message));
  // The last four bits say where to read the number (RFC 4226).
  const at = signature.getUint8(signature.byteLength - 1) & 15;
  return String((signature.getUint32(at) & 0x7fffffff) % 10 ** digits).padStart(digits, "0");
}

// What an otpauth:// address says. By default: SHA-1, 6 digits and 30 seconds.
function readAddress(text) {
  let address;
  try {
    address = new URL(text);
  } catch {
    throw fail("The otpauth:// address is not valid.", "La dirección otpauth:// no es válida.");
  }
  if (!/^otpauth:\/\/totp\//i.test(text)) {
    throw fail("Only codes based on time (totp) are supported.", "Solo se admiten códigos basados en la hora (totp).");
  }
  const get = (name) => address.searchParams.get(name);
  return {
    secret: get("secret") || "",
    digits: get("digits") || "6",
    period: get("period") || "30",
    algorithm: (get("algorithm") || "SHA1").toUpperCase().replace(/^SHA-?/, "SHA-"),
  };
}

function check({ digits, period, algorithm }) {
  if (![6, 7, 8].includes(digits)) throw fail("The code has 6, 7 or 8 digits.", "El código tiene 6, 7 u 8 cifras.");
  if (!Number.isInteger(period) || period < 1 || period > LONGEST) {
    throw fail("Each code lasts from 1 to 3600 seconds.", "Cada código dura entre 1 y 3600 segundos.");
  }
  if (!ALGORITHMS.includes(algorithm)) {
    throw fail("The hash must be SHA-1, SHA-256 or SHA-512.", "El hash debe ser SHA-1, SHA-256 o SHA-512.");
  }
}

// The seconds since 1970 of a moment that someone typed, or of now.
function readMoment(text) {
  let seconds;
  if (!text) seconds = Date.now() / 1000;
  else if (/^\d+(?:\.\d+)?$/.test(text)) seconds = Number(text);
  else seconds = readDate(text) / 1000;
  if (!(seconds >= 0 && seconds < 1e12)) {
    throw fail(
      "Write the moment as 1766700000 or 2026-12-31T10:00:00Z, or leave it empty for now.",
      "Escribe el momento como 1766700000 o 2026-12-31T10:00:00Z, o déjalo vacío para usar el actual.",
    );
  }
  return seconds;
}

export default {
  name: { en: "Two-step codes (TOTP)", es: "Códigos de dos pasos (TOTP)" },
  about: {
    en: "The code an authenticator app shows for a secret, to test your sign-in",
    es: "El código que muestra una aplicación de autenticación, para probar tu inicio de sesión",
  },
  category: "security",
  // The code of a fixed moment does not change.
  live: ({ time }) => !time.trim(),
  fields: [
    {
      id: "text",
      type: "text",
      label: {
        en: "Secret in Base32, or otpauth:// address",
        es: "Secreto en Base32, o dirección otpauth://",
      },
      example: "JBSWY3DPEHPK3PXP",
    },
    {
      id: "digits",
      type: "select",
      label: { en: "Digits", es: "Cifras" },
      options: { 6: same("6"), 7: same("7"), 8: same("8") },
      value: "6",
    },
    {
      id: "period",
      type: "number",
      label: { en: "Seconds each code lasts", es: "Segundos que dura cada código" },
      value: "30",
      min: 1,
      max: LONGEST,
      step: 1,
    },
    {
      id: "algorithm",
      type: "select",
      label: { en: "Hash", es: "Hash" },
      options: Object.fromEntries(ALGORITHMS.map((name) => [name, same(name)])),
      value: "SHA-1",
    },
    {
      id: "time",
      type: "text",
      label: {
        en: "At this moment (optional): timestamp in seconds or ISO date",
        es: "En este momento (opcional): marca de tiempo en segundos o fecha ISO",
      },
    },
  ],

  async run({ text, time, ...fields }) {
    const input = text.trim();
    // What the address says wins over the fields.
    const options = /^otpauth:/i.test(input) ? readAddress(input) : { secret: input, ...fields };
    const { secret, algorithm } = options;
    const digits = Number(options.digits);
    const period = Number(options.period);
    check({ digits, period, algorithm });
    const now = readMoment(time.trim());
    const hmac = { name: "HMAC", hash: algorithm };
    const key = await crypto.subtle.importKey("raw", base32(secret), hmac, false, ["sign"]);
    const counter = Math.floor(now / period);
    return [
      { label: { en: "Code", es: "Código" }, value: await codeOf(key, counter, digits) },
      {
        label: { en: "Seconds left", es: "Segundos que quedan" },
        value: String(Math.ceil((counter + 1) * period - now)),
      },
      { label: { en: "Next code", es: "Código siguiente" }, value: await codeOf(key, counter + 1, digits) },
    ];
  },
};
