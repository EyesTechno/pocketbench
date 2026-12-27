import { digest, countBits, fromBase64, toBase64 } from "./bytes.js";
import { fail } from "./fail.js";

const TYPES = [
  "ssh-rsa",
  "ssh-dss",
  "ssh-ed25519",
  "ssh-ed448",
  "ecdsa-sha2-nistp256",
  "ecdsa-sha2-nistp384",
  "ecdsa-sha2-nistp521",
  "sk-ssh-ed25519@openssh.com",
  "sk-ecdsa-sha2-nistp256@openssh.com",
];

// The type, the key in Base64 and a comment. Before them there may be options (authorized_keys) or a host
// (known_hosts).
const KEY = new RegExp(`(?:^|\\s)(${TYPES.join("|").replaceAll(".", "\\.")})\\s+([\\w+/]+={0,2})(?:\\s+(.*))?$`);
const NAMES = { "ssh-rsa": "RSA", "ssh-dss": "DSA", "ssh-ed25519": "Ed25519", "ssh-ed448": "Ed448" };
const MOST = 200;
const SAFE_RSA = 2048;

const TEXT = {
  en: {
    bits: (n) => `${n} bits`,
    card: "needs a physical security key",
    good: "Good.",
    dsa: "DSA is no longer safe and OpenSSH does not accept it. Create an Ed25519 key.",
    short: "Too short: use at least 2048 bits, or better, an Ed25519 key.",
    fair: "Fine for now. For a new key, Ed25519 is shorter and faster.",
  },
  es: {
    bits: (n) => `${n} bits`,
    card: "necesita una llave de seguridad física",
    good: "Bien.",
    dsa: "DSA ya no es seguro y OpenSSH no lo acepta. Crea una clave Ed25519.",
    short: "Demasiado corta: usa al menos 2048 bits o, mejor, una clave Ed25519.",
    fair: "Vale por ahora. Para una clave nueva, Ed25519 es más corta y rápida.",
  },
};

// Inside, each part has its length in four bytes and then its content.
function split(bytes) {
  const parts = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  for (let at = 0; at < bytes.length;) {
    if (at + 4 > bytes.length) throw new Error("cut");
    const end = at + 4 + view.getUint32(at);
    if (end > bytes.length) throw new Error("cut");
    parts.push(bytes.subarray(at + 4, end));
    at = end;
  }
  return parts;
}

function sizeOf(type, parts) {
  if (type === "ssh-rsa") return countBits(parts[2]);
  if (type === "ssh-dss") return countBits(parts[1]);
  if (type === "ssh-ed448") return 456;
  return Number(type.match(/nistp(\d+)/)?.[1] || 256);
}

function describeType(type, words) {
  if (type.startsWith("sk-")) return `${type.includes("ed25519") ? "Ed25519" : "ECDSA"}, ${words.card}`;
  return NAMES[type] || "ECDSA";
}

function adviseOn(type, bits, words) {
  if (type === "ssh-dss") return words.dsa;
  if (type !== "ssh-rsa") return words.good;
  return bits < SAFE_RSA ? words.short : words.fair;
}

// Undefined if the line is not a key.
function parseKey(line) {
  const [, type, encoded, comment] = line.match(KEY) || [];
  if (!type) return;
  try {
    const bytes = fromBase64(encoded);
    const parts = split(bytes);
    const isRight = parts.length >= 2 && new TextDecoder().decode(parts[0]) === type;
    if (isRight && (type !== "ssh-rsa" || parts.length === 3)) return { type, bytes, parts, comment };
  } catch {
    // Not Base64, or cut.
  }
}

async function describeKey({ type, bytes, parts, comment }, prefix, words) {
  const bits = sizeOf(type, parts);
  const hash = await digest("SHA-256", bytes);
  const part = (en, es, value) => ({ label: { en: prefix + en, es: prefix + es }, value });
  return [
    part("Fingerprint", "Huella", `SHA256:${toBase64(hash).replace(/=+$/, "")}`),
    part("Type", "Tipo", `${describeType(type, words)}, ${words.bits(bits)}`),
    ...(comment ? [part("Comment", "Comentario", comment)] : []),
    part("Is it safe?", "¿Es segura?", adviseOn(type, bits, words)),
  ];
}

export default {
  name: { en: "SSH public keys", es: "Claves públicas SSH" },
  about: {
    en: "Fingerprint, type and size of SSH keys, as ssh-keygen shows them",
    es: "Huella, tipo y tamaño de claves SSH, como las muestra ssh-keygen",
  },
  category: "security",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Public keys, one per line", es: "Claves públicas, una por línea" },
      example: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl github.com",
    },
  ],

  async run({ text }, lang) {
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)) {
      throw fail(
        "This is a private key. Never share it: paste the one in the .pub file.",
        "Esto es una clave privada. No la compartas nunca: pega la del archivo .pub.",
      );
    }
    const lines = text
      .split("\n")
      .map((line, i) => ({ text: line.trim(), number: i + 1 }))
      .filter((line) => line.text && !line.text.startsWith("#"));
    if (!lines.length) throw fail("Paste a public key.", "Pega una clave pública.");
    if (lines.length > MOST) throw fail(`Paste at most ${MOST} keys.`, `Pega como mucho ${MOST} claves.`);
    const keys = lines.map((line) => {
      const key = parseKey(line.text);
      if (key) return key;
      throw fail(
        `Line ${line.number} is not a valid SSH public key.`,
        `La línea ${line.number} no es una clave pública SSH válida.`,
      );
    });
    const parts = await Promise.all(
      keys.map((key, i) => describeKey(key, keys.length > 1 ? `${i + 1}. ` : "", TEXT[lang])),
    );
    return parts.flat();
  },
};
