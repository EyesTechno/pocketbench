import { fail } from "./fail.js";
import { writeJwk, writePem } from "./key-formats.js";
import { fingerprint, writePrivateKey, writePublicKey } from "./ssh-write.js";

const RSA = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", publicExponent: Uint8Array.of(1, 0, 1) };

const KINDS = {
  ed25519: { name: "Ed25519" },
  p256: { name: "ECDSA", namedCurve: "P-256" },
  p384: { name: "ECDSA", namedCurve: "P-384" },
  rsa2048: { ...RSA, modulusLength: 2048 },
  rsa3072: { ...RSA, modulusLength: 3072 },
  rsa4096: { ...RSA, modulusLength: 4096 },
};

// The names that ssh looks for.
const FILES = { ed25519: "id_ed25519", p256: "id_ecdsa", p384: "id_ecdsa" };

const PUBLIC = { en: "Public key", es: "Clave pública" };
const PRIVATE = { en: "Private key: never share it", es: "Clave privada: no la compartas" };

async function createKeys(kind) {
  try {
    return await crypto.subtle.generateKey(KINDS[kind], true, ["sign", "verify"]);
  } catch {
    throw fail(
      "This browser cannot create this kind of key. Update it, or choose another one.",
      "Este navegador no puede crear este tipo de clave. Actualízalo o elige otro.",
    );
  }
}

async function describeSsh({ publicKey, privateKey }, kind, comment) {
  if (/\p{Cc}/u.test(comment)) throw fail("Write the comment in one line.", "Escribe el comentario en una línea.");
  const [publicJwk, privateJwk] = await Promise.all([publicKey, privateKey].map(writeJwk));
  const file = FILES[kind] ?? "id_rsa";
  return [
    { label: PUBLIC, value: writePublicKey(publicJwk, comment), file: `${file}.pub` },
    { label: PRIVATE, value: writePrivateKey(privateJwk, comment), file },
    { label: { en: "Fingerprint", es: "Huella" }, value: await fingerprint(publicJwk) },
  ];
}

async function describePem({ publicKey, privateKey }) {
  return [
    { label: PUBLIC, value: await writePem("spki", "PUBLIC KEY", publicKey), file: "public.pem" },
    { label: PRIVATE, value: await writePem("pkcs8", "PRIVATE KEY", privateKey), file: "private.pem" },
  ];
}

export default {
  name: { en: "Key pair generator", es: "Generar par de claves" },
  about: {
    en: "Create a public and a private key for SSH, or in PEM to sign tokens",
    es: "Crea una clave pública y una privada para SSH, o en PEM para firmar tokens",
  },
  category: "security",
  again: true,
  fields: [
    {
      id: "format",
      type: "select",
      label: { en: "Use", es: "Uso" },
      options: {
        ssh: { en: "SSH: servers, GitHub", es: "SSH: servidores, GitHub" },
        pem: { en: "PEM: JWT, OpenSSL, code", es: "PEM: JWT, OpenSSL, código" },
      },
    },
    {
      id: "kind",
      type: "select",
      label: { en: "Kind of key", es: "Tipo de clave" },
      options: {
        ed25519: { en: "Ed25519 (recommended)", es: "Ed25519 (recomendada)" },
        p256: { en: "ECDSA P-256 (ES256)", es: "ECDSA P-256 (ES256)" },
        p384: { en: "ECDSA P-384 (ES384)", es: "ECDSA P-384 (ES384)" },
        rsa2048: { en: "RSA 2048 bits", es: "RSA de 2048 bits" },
        rsa3072: { en: "RSA 3072 bits", es: "RSA de 3072 bits" },
        rsa4096: { en: "RSA 4096 bits (takes seconds)", es: "RSA de 4096 bits (tarda segundos)" },
      },
    },
    {
      id: "comment",
      type: "text",
      when: ({ format }) => format === "ssh",
      label: { en: "Comment, such as your computer (optional)", es: "Comentario, como tu ordenador (opcional)" },
    },
  ],

  async run({ format, kind, comment }) {
    const keys = await createKeys(kind);
    return format === "ssh" ? describeSsh(keys, kind, comment.trim()) : describePem(keys);
  },
};
