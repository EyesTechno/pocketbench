import { digest, fromBase64, toBase64, toBase64Url, utf8 } from "./bytes.js";
import { fail } from "./fail.js";

// What the browser can read. The hash is only needed to import: it is not part of the key.
const KINDS = [
  { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
  { name: "ECDSA", namedCurve: "P-256" },
  { name: "ECDSA", namedCurve: "P-384" },
  { name: "ECDSA", namedCurve: "P-521" },
  { name: "Ed25519" },
  { name: "X25519" },
];

function usesOf(kind, isPrivate) {
  if (kind.name === "X25519") return isPrivate ? ["deriveBits"] : [];
  return [isPrivate ? "sign" : "verify"];
}

// The members that make the thumbprint, in this order (RFC 7638 and RFC 8037).
const MEMBERS = { RSA: ["e", "kty", "n"], EC: ["crv", "kty", "x", "y"], OKP: ["crv", "kty", "x"] };
const PUBLIC = ["kty", "crv", "n", "e", "x", "y"];
const PRIVATE = ["d", "p", "q", "dp", "dq", "qi", "oth"];

const unsupported = () =>
  fail(
    "The browser cannot read this key. It must be RSA, EC (P-256, P-384 or P-521), Ed25519 or X25519.",
    "El navegador no puede leer esta clave. Debe ser RSA, EC (P-256, P-384 o P-521), Ed25519 o X25519.",
  );

async function load(format, data, isPrivate) {
  for (const kind of KINDS) {
    try {
      return await crypto.subtle.importKey(format, data, kind, true, usesOf(kind, isPrivate));
    } catch {
      // It may be the next kind.
    }
  }
  throw unsupported();
}

async function writePem(format, type, key) {
  const body = toBase64(new Uint8Array(await crypto.subtle.exportKey(format, key)));
  return `-----BEGIN ${type}-----\n${body.match(/.{1,64}/g).join("\n")}\n-----END ${type}-----`;
}

const writeJson = (value) => JSON.stringify(value, null, 2);

// The members of a key that have one of these names, in the same order as the names.
function pick(key, names) {
  const present = names.filter((name) => key[name] !== undefined);
  return Object.fromEntries(present.map((name) => [name, key[name]]));
}

async function thumbprint(jwk) {
  const members = JSON.stringify(pick(jwk, MEMBERS[jwk.kty]));
  return toBase64Url(await digest("SHA-256", utf8(members)));
}

function readJwk(text) {
  let jwk;
  try {
    jwk = JSON.parse(text);
  } catch {
    throw fail("This is not valid JSON.", "Esto no es un JSON válido.");
  }
  if (Array.isArray(jwk.keys)) {
    throw fail(
      "This is a set of keys (JWKS): paste only one of them.",
      "Esto es un conjunto de claves (JWKS): pega solo una.",
    );
  }
  if (jwk.kty === "oct") {
    throw fail(
      "This is a shared secret (oct): it has no PEM form.",
      "Esto es un secreto compartido (oct): no tiene forma PEM.",
    );
  }
  if (!Object.hasOwn(MEMBERS, jwk.kty ?? "")) throw unsupported();
  // Rules about its use would stop the browser from reading it.
  return pick(jwk, [...PUBLIC, ...PRIVATE]);
}

// Returns whether the key is private, and its bytes.
function readPem(text) {
  const [match, type, body] = text.match(/-----BEGIN ([A-Z0-9 ]+)-----([^-]*)-----END /) || [];
  if (!match) {
    throw fail(
      "Paste a key that starts with -----BEGIN, or a JWK.",
      "Pega una clave que empiece por -----BEGIN, o un JWK.",
    );
  }
  if (type === "CERTIFICATE") {
    throw fail(
      "This is a certificate: open it with the certificate reader.",
      "Esto es un certificado: ábrelo con Leer certificados.",
    );
  }
  if (type === "ENCRYPTED PRIVATE KEY" || /DEK-Info/.test(text)) {
    throw fail(
      "This key has a password. Remove it first with openssl pkey.",
      "Esta clave tiene contraseña. Quítasela antes con openssl pkey.",
    );
  }
  if (type !== "PUBLIC KEY" && type !== "PRIVATE KEY") {
    throw fail(
      `Convert “${type}” first with openssl pkey: the browser only reads PUBLIC KEY and PRIVATE KEY.`,
      `Convierte antes «${type}» con openssl pkey: el navegador solo lee PUBLIC KEY y PRIVATE KEY.`,
    );
  }
  try {
    return { isPrivate: type === "PRIVATE KEY", bytes: fromBase64(body) };
  } catch {
    throw fail("The key is not valid Base64.", "La clave no es Base64 válido.");
  }
}

async function convertJwk(jwk) {
  const publicKey = await load("jwk", pick(jwk, MEMBERS[jwk.kty]), false);
  const parts = [
    {
      label: { en: "Public key (PEM)", es: "Clave pública (PEM)" },
      value: await writePem("spki", "PUBLIC KEY", publicKey),
    },
  ];
  if (jwk.d !== undefined) {
    const privateKey = await load("jwk", jwk, true);
    parts.push({
      label: { en: "Private key (PEM): never share it", es: "Clave privada (PEM): no la compartas" },
      value: await writePem("pkcs8", "PRIVATE KEY", privateKey),
    });
  }
  return parts;
}

function describeJwk(jwk, isPrivate) {
  // The kind of the key goes first, as people write it.
  const names = new Set(["kty", ...MEMBERS[jwk.kty]]);
  const parts = [
    { label: { en: "Public key (JWK)", es: "Clave pública (JWK)" }, value: writeJson(pick(jwk, [...names])) },
  ];
  if (isPrivate) {
    parts.push({
      label: { en: "Private key (JWK): never share it", es: "Clave privada (JWK): no la compartas" },
      value: writeJson(jwk),
    });
  }
  return parts;
}

const EXAMPLE = [
  "-----BEGIN PUBLIC KEY-----",
  "MCowBQYDK2VwAyEA11qYAYKxCrfVS/7TyWQHOg7hcvPapiMlrwIaaPcHURo=",
  "-----END PUBLIC KEY-----",
].join("\n");

export default {
  name: { en: "Convert keys: PEM and JWK", es: "Convertir claves: PEM y JWK" },
  about: {
    en: "Turn a PEM key into JWK, or a JWK into PEM, with its thumbprint",
    es: "Pasa una clave PEM a JWK, o un JWK a PEM, con su huella",
  },
  category: "security",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "PEM key or JWK", es: "Clave PEM o JWK" },
      example: EXAMPLE,
    },
  ],

  async run({ text }) {
    const input = text.trim();
    let jwk;
    let parts;
    if (input.startsWith("{")) {
      jwk = readJwk(input);
      parts = await convertJwk(jwk);
    } else {
      const { isPrivate, bytes } = readPem(input);
      const key = await load(isPrivate ? "pkcs8" : "spki", bytes, isPrivate);
      jwk = pick(await crypto.subtle.exportKey("jwk", key), [...PUBLIC, ...PRIVATE]);
      parts = describeJwk(jwk, isPrivate);
    }
    return [
      ...parts,
      { label: { en: "Thumbprint, useful as kid", es: "Huella, útil como kid" }, value: await thumbprint(jwk) },
    ];
  },
};
