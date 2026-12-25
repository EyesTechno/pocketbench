import { fail } from "./fail.js";
import { fromBase64, toBase64 } from "./bytes.js";

const KEY = /(?:^|\s)((?:ssh-(?:rsa|dss|ed25519|ed448)|ecdsa-sha2-nistp(?:256|384|521)|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com))\s+([\w+/]+={0,2})(?:\s+(.*))?$/;
const TEXT = {
  en: { bits: (n) => `${n} bits`, card: "needs a physical security key", good: "Good.", dsa: "DSA is no longer safe and OpenSSH does not accept it. Create an Ed25519 key.", short: "Too short: use at least 2048 bits, or better, an Ed25519 key.", fair: "Fine for now. For a new key, Ed25519 is shorter and faster." },
  es: { bits: (n) => `${n} bits`, card: "necesita una llave de seguridad física", good: "Bien.", dsa: "DSA ya no es seguro y OpenSSH no lo acepta. Crea una clave Ed25519.", short: "Demasiado corta: usa al menos 2048 bits o, mejor, una clave Ed25519.", fair: "Vale por ahora. Para una clave nueva, Ed25519 es más corta y rápida." },
};

// Inside, each part has its length in four bytes and then its content.
function split(bytes) {
  const parts = [], view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  for (let at = 0; at < bytes.length;) {
    if (at + 4 > bytes.length) throw new Error("cut");
    const end = at + 4 + view.getUint32(at);
    if (end > bytes.length) throw new Error("cut");
    parts.push(bytes.subarray(at + 4, end)); at = end;
  }
  return parts;
}
function size(number) {
  const first = number.findIndex((b) => b);
  return first < 0 ? 0 : (number.length - first) * 8 - Math.clz32(number[first]) + 24;
}

export default {
  name: { en: "SSH public keys", es: "Claves públicas SSH" },
  about: { en: "Fingerprint, type and size of SSH keys, as ssh-keygen shows them", es: "Huella, tipo y tamaño de claves SSH, como las muestra ssh-keygen" },
  category: "security",
  fields: [{ id: "text", type: "textarea", label: { en: "Public keys, one per line", es: "Claves públicas, una por línea" }, example: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl github.com" }],
  async run({ text }, lang) {
    const t = TEXT[lang];
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)) throw fail("This is a private key. Never share it: paste the one in the .pub file.", "Esto es una clave privada. No la compartas nunca: pega la del archivo .pub.");
    const lines = text.split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
    if (!lines.length) throw fail("Paste a public key.", "Pega una clave pública.");
    if (lines.length > 200) throw fail("Paste at most 200 keys.", "Pega como mucho 200 claves.");
    const keys = await Promise.all(lines.map(async (line, i) => {
      // Before the key there may be options (authorized_keys) or a host (known_hosts).
      const match = line.match(KEY), wrong = () => fail(`Line ${i + 1} is not a valid SSH public key.`, `La línea ${i + 1} no es una clave pública SSH válida.`);
      if (!match) throw wrong();
      let bytes, parts;
      try { bytes = fromBase64(match[2]); parts = split(bytes); } catch { throw wrong(); }
      const type = match[1];
      if (parts.length < 2 || new TextDecoder().decode(parts[0]) !== type) throw wrong();
      if (type === "ssh-rsa" && parts.length !== 3) throw wrong();
      const bits = type === "ssh-rsa" ? size(parts[2]) : type === "ssh-dss" ? size(parts[1]) : type === "ssh-ed448" ? 456 : Number(type.match(/nistp(\d+)/)?.[1] || 256);
      const kind = type.startsWith("sk-") ? `${type.includes("ed25519") ? "Ed25519" : "ECDSA"}, ${t.card}` : { "ssh-rsa": "RSA", "ssh-dss": "DSA", "ssh-ed25519": "Ed25519", "ssh-ed448": "Ed448" }[type] || "ECDSA";
      const advice = type === "ssh-dss" ? t.dsa : type === "ssh-rsa" ? (bits < 2048 ? t.short : t.fair) : t.good;
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      return { name: match[3], kind: `${kind}, ${t.bits(bits)}`, print: `SHA256:${toBase64(hash).replace(/=+$/, "")}`, advice };
    }));
    return keys.flatMap(({ name, kind, print, advice }, i) => {
      const n = keys.length > 1 ? `${i + 1}. ` : "";
      return [
        { label: { en: `${n}Fingerprint`, es: `${n}Huella` }, value: print },
        { label: { en: `${n}Type`, es: `${n}Tipo` }, value: kind },
        ...(name ? [{ label: { en: `${n}Comment`, es: `${n}Comentario` }, value: name }] : []),
        { label: { en: `${n}Is it safe?`, es: `${n}¿Es segura?` }, value: advice },
      ];
    });
  },
};
