import { fail } from "./fail.js";
import { toBase64, toHex } from "./bytes.js";

export default {
  name: { en: "Random keys and secrets", es: "Claves y secretos aleatorios" },
  about: { en: "Random bytes for API keys and session secrets, like openssl rand", es: "Bytes aleatorios para claves de API y secretos de sesión, como openssl rand" },
  category: "security",
  again: true,
  fields: [{ id: "size", type: "number", label: { en: "Bytes (32 is right for most uses)", es: "Bytes (32 sirve para casi todo)" }, value: "32", min: 1, max: 1024, step: 1 }],
  run({ size }) {
    const count = Number(size);
    if (!Number.isInteger(count) || count < 1 || count > 1024) throw fail("Choose from 1 to 1024 bytes.", "Elige entre 1 y 1024 bytes.");
    const bytes = crypto.getRandomValues(new Uint8Array(count)), base64 = toBase64(bytes);
    return [
      { label: { en: "Hexadecimal", es: "Hexadecimal" }, value: toHex(bytes) },
      { label: { en: "The same in Base64", es: "Lo mismo en Base64" }, value: base64 },
      { label: { en: "The same, safe for URLs", es: "Lo mismo, apto para URL" }, value: base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") },
    ];
  },
};
