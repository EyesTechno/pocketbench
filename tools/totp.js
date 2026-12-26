import { fail } from "./fail.js";
import { readDate } from "./read-date.js";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const same = (name) => ({ en: name, es: name });

function base32(text) {
  const clean = text.toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, ""), bytes = [];
  let bits = 0, value = 0;
  for (const c of clean) {
    const digit = ALPHABET.indexOf(c);
    if (digit < 0) throw fail("The secret is not Base32: it only has letters and the digits 2 to 7.", "El secreto no está en Base32: solo lleva letras y los números del 2 al 7.");
    value = (value << 5) | digit; bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((value >> bits) & 255); value &= (1 << bits) - 1; }
  }
  if (!bytes.length) throw fail("Type a secret.", "Escribe un secreto.");
  return Uint8Array.from(bytes);
}

async function code(key, counter, digits) {
  const message = new DataView(new ArrayBuffer(8));
  message.setBigUint64(0, BigInt(counter));
  const mac = new DataView(await crypto.subtle.sign("HMAC", key, message));
  // The last four bits say where to read the number (RFC 4226).
  const at = mac.getUint8(mac.byteLength - 1) & 15;
  return String((mac.getUint32(at) & 0x7fffffff) % 10 ** digits).padStart(digits, "0");
}

export default {
  name: { en: "Two-step codes (TOTP)", es: "Códigos de dos pasos (TOTP)" },
  about: { en: "The code an authenticator app shows for a secret, to test your sign-in", es: "El código que muestra una aplicación de autenticación, para probar tu inicio de sesión" },
  category: "security",
  // The code of a fixed moment does not change.
  live: ({ time }) => !time.trim(),
  fields: [
    { id: "text", type: "text", label: { en: "Secret in Base32, or otpauth:// address", es: "Secreto en Base32, o dirección otpauth://" }, example: "JBSWY3DPEHPK3PXP" },
    { id: "digits", type: "select", label: { en: "Digits", es: "Cifras" }, options: { 6: same("6"), 7: same("7"), 8: same("8") }, value: "6" },
    { id: "period", type: "number", label: { en: "Seconds each code lasts", es: "Segundos que dura cada código" }, value: "30", min: 1, max: 3600, step: 1 },
    { id: "algorithm", type: "select", label: { en: "Hash", es: "Hash" }, options: { "SHA-1": same("SHA-1"), "SHA-256": same("SHA-256"), "SHA-512": same("SHA-512") }, value: "SHA-1" },
    { id: "time", type: "text", label: { en: "At this moment (optional): timestamp in seconds or ISO date", es: "En este momento (opcional): marca de tiempo en segundos o fecha ISO" } },
  ],
  async run({ text, time, ...options }) {
    let secret = text.trim();
    if (/^otpauth:/i.test(secret)) {
      let url;
      try { url = new URL(secret); } catch { throw fail("The otpauth:// address is not valid.", "La dirección otpauth:// no es válida."); }
      if (!/^otpauth:\/\/totp\//i.test(secret)) throw fail("Only codes based on time (totp) are supported.", "Solo se admiten códigos basados en la hora (totp).");
      const get = (name) => url.searchParams.get(name);
      secret = get("secret") || "";
      // What the address says wins over the fields. By default: SHA-1, 6 digits and 30 seconds.
      options = { digits: get("digits") || "6", period: get("period") || "30", algorithm: (get("algorithm") || "SHA1").toUpperCase().replace(/^SHA-?/, "SHA-") };
    }
    const digits = Number(options.digits), period = Number(options.period);
    if (![6, 7, 8].includes(digits)) throw fail("The code has 6, 7 or 8 digits.", "El código tiene 6, 7 u 8 cifras.");
    if (!Number.isInteger(period) || period < 1 || period > 3600) throw fail("Each code lasts from 1 to 3600 seconds.", "Cada código dura entre 1 y 3600 segundos.");
    if (!["SHA-1", "SHA-256", "SHA-512"].includes(options.algorithm)) throw fail("The hash must be SHA-1, SHA-256 or SHA-512.", "El hash debe ser SHA-1, SHA-256 o SHA-512.");
    const moment = time.trim(), now = !moment ? Date.now() / 1000 : /^\d+(?:\.\d+)?$/.test(moment) ? Number(moment) : readDate(moment) / 1000;
    if (!(now >= 0 && now < 1e12)) throw fail("The moment is not valid.", "El momento no es válido.");
    const key = await crypto.subtle.importKey("raw", base32(secret), { name: "HMAC", hash: options.algorithm }, false, ["sign"]);
    const counter = Math.floor(now / period), [current, next] = await Promise.all([counter, counter + 1].map((n) => code(key, n, digits)));
    return [
      { label: { en: "Code", es: "Código" }, value: current },
      { label: { en: "Seconds left", es: "Segundos que quedan" }, value: String(Math.ceil((counter + 1) * period - now)) },
      { label: { en: "Next code", es: "Código siguiente" }, value: next },
    ];
  },
};
