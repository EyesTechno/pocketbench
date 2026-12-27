import { fail } from "./fail.js";
import { fromBase64, utf8 } from "./bytes.js";
import { isLongNumber, isRecord, parseJson } from "./parse-json.js";
import { plainPem } from "./pem.js";

// Throws if the part is not an object in Base64.
function decode(part) {
  if (!/^[\w-]+$/.test(part)) throw new Error("not base64url");
  const data = parseJson(new TextDecoder("utf-8", { fatal: true }).decode(fromBase64(part)));
  if (!isRecord(data)) throw new Error("not an object");
  return data;
}

const TEXT = {
  en: {
    iat: "Issued",
    nbf: "Valid from",
    exp: "Expires",
    expired: "expired",
    future: "in the future",
    unverified:
      "Not verified. Anyone can write a token with these claims: check the signature on your server before " +
      "trusting it.",
    valid: "Correct: it was signed with this key.",
    invalid: "Not correct: the token was changed, or the key is another one.",
    unsigned: "This token is not signed. Do not trust it.",
  },
  es: {
    iat: "Emitido",
    nbf: "Válido desde",
    exp: "Caduca",
    expired: "caducado",
    future: "en el futuro",
    unverified:
      "Sin verificar. Cualquiera puede escribir un token con estos datos: comprueba la firma en tu servidor " +
      "antes de fiarte.",
    valid: "Correcta: se firmó con esta clave.",
    invalid: "Incorrecta: alguien cambió el token, o la clave es otra.",
    unsigned: "Este token no está firmado. No te fíes de él.",
  },
};

const KNOWN = /^((HS|RS|PS|ES)(256|384|512)|EdDSA|Ed25519)$/;
const CURVES = { ES256: "P-256", ES384: "P-384", ES512: "P-521" };

const hashOf = (alg) => `SHA-${alg.slice(2)}`;

// By the first two letters of the name in the token, as Web Crypto wants them.
const ALGORITHMS = {
  HS: (alg) => ({ name: "HMAC", hash: hashOf(alg) }),
  RS: (alg) => ({ name: "RSASSA-PKCS1-v1_5", hash: hashOf(alg) }),
  PS: (alg) => ({ name: "RSA-PSS", hash: hashOf(alg), saltLength: Number(alg.slice(2)) / 8 }),
  ES: (alg) => ({ name: "ECDSA", hash: hashOf(alg), namedCurve: CURVES[alg] }),
  Ed: () => ({ name: "Ed25519" }),
};

// The readers of keys return the format and the data for crypto.subtle.importKey.
function readJwk(text, kid) {
  let data;
  try {
    data = JSON.parse(text.trim()); // It also takes away the byte order mark of a file.
  } catch {
    throw fail("The key is not valid JSON.", "La clave no es un JSON válido.");
  }
  // A set of keys (JWKS): the token says which one it needs.
  const keys = Array.isArray(data.keys) ? data.keys : [data];
  const key = keys.length > 1 ? keys.find((other) => other?.kid !== undefined && other.kid === kid) : keys[0];
  if (!key) {
    throw fail("None of these keys has the kid of the token.", "Ninguna de estas claves tiene el kid del token.");
  }
  // Only the numbers matter: rules about its use would stop the browser from reading it. The private part is not
  // needed.
  const { kty, crv, n, e, x, y, k } = key;
  return ["jwk", { kty, crv, n, e, x, y, k }];
}

function readSecret(text, isBase64) {
  const secret = text.replace(/[\r\n]+$/, "");
  try {
    return ["raw", isBase64 ? fromBase64(secret) : utf8(secret)];
  } catch {
    throw fail("The secret is not Base64.", "El secreto no está en Base64.");
  }
}

function readPublicKey(pem, alg) {
  if (pem?.[1] !== "PUBLIC KEY") {
    throw fail(
      `${alg} needs a public key: PEM that starts with -----BEGIN PUBLIC KEY-----, or a JWK.`,
      `${alg} necesita una clave pública: PEM que empiece por -----BEGIN PUBLIC KEY-----, o un JWK.`,
    );
  }
  try {
    return ["spki", fromBase64(pem[2])];
  } catch {
    throw fail("The key is not valid Base64.", "La clave no es Base64 válido.");
  }
}

function readKey(text, isBase64, { alg, kid }) {
  if (/^\s*\{/.test(text)) return readJwk(text, kid);
  const isShared = alg.startsWith("HS");
  // A shared secret is used as it is written.
  const pem = (isShared ? text : plainPem(text)).match(/-----BEGIN ([A-Z0-9 ]+)-----([^-]*)-----END /);
  if (!isShared) return readPublicKey(pem, alg);
  // Accepting a public key as a secret is a known attack: anyone could sign with it.
  if (pem) {
    throw fail(
      `${alg} uses a shared secret, not a PEM key. If you expected a public key, do not trust this token.`,
      `${alg} usa un secreto compartido, no una clave PEM. Si esperabas una clave pública, no te fíes de este token.`,
    );
  }
  return readSecret(text, isBase64);
}

async function isSignedBy([header, payload, signature], { alg: written, kid }, key, isBase64) {
  const alg = String(written);
  if (!KNOWN.test(alg)) {
    const shown = alg.slice(0, 20);
    throw fail(`The signature ${shown} cannot be checked here.`, `La firma ${shown} no se puede comprobar aquí.`);
  }
  const algorithm = ALGORITHMS[alg.slice(0, 2)](alg);
  const [format, data] = readKey(key, isBase64, { alg, kid });
  const ready = await crypto.subtle.importKey(format, data, algorithm, false, ["verify"]).catch(() => {
    throw fail(`This key does not work with ${alg}.`, `Esta clave no sirve para ${alg}.`);
  });
  let bytes;
  try {
    bytes = fromBase64(signature);
  } catch {
    return false;
  }
  return crypto.subtle.verify(algorithm, ready, bytes, utf8(`${header}.${payload}`));
}

async function describeSignature(parts, header, key, isBase64, lang) {
  const words = TEXT[lang];
  if (header.alg === "none" || parts[2] === "") return words.unsigned;
  if (!key.trim()) return words.unverified;
  // A problem with the key should not hide the token.
  try {
    return (await isSignedBy(parts, header, key, isBase64)) ? words.valid : words.invalid;
  } catch (error) {
    if (!error.text) throw error;
    return error.text[lang];
  }
}

function toSeconds(value) {
  if (isLongNumber(value)) return Number(value.rawJSON);
  return typeof value === "number" ? value : NaN;
}

function describeDates(payload, lang) {
  const words = TEXT[lang];
  const lines = [];
  for (const claim of ["iat", "nbf", "exp"]) {
    const date = new Date(toSeconds(payload[claim]) * 1000);
    if (Number.isNaN(date.getTime())) continue;
    const isPast = date.getTime() <= Date.now();
    let warning = "";
    if (claim === "exp" && isPast) warning = ` (${words.expired})`;
    if (claim !== "exp" && !isPast) warning = ` (${words.future})`;
    lines.push(`${words[claim]}: ${date.toISOString()}${warning}`);
  }
  return lines.join("\n");
}

// The header, the claims and the signature, in Base64.
function split(text) {
  // Also inside a header, in quotes or not: Authorization: Bearer eyJ…
  const token = text
    .trim()
    .replace(/^(?:-H\s+)?["']?(?:(?:authorization["']?\s*:\s*)?["']?bearer\s+)?/i, "")
    .replace(/["',;]+$/, "");
  const parts = token.replace(/\s/g, "").split(".");
  if (parts.length === 5) {
    throw fail(
      "This token is encrypted (JWE). It cannot be read without its key.",
      "Este token está cifrado (JWE). No se puede leer sin su clave.",
    );
  }
  if (parts.length !== 3) {
    throw fail("A JWT has three parts separated by dots.", "Un JWT tiene tres partes separadas por puntos.");
  }
  return parts;
}

function readHeader(part) {
  try {
    return decode(part);
  } catch {
    throw fail("The first part (header) is not valid.", "La primera parte (la cabecera) no es válida.");
  }
}

function readClaims(part) {
  try {
    return decode(part);
  } catch {
    throw fail("The second part (claims) is not valid.", "La segunda parte (los datos) no es válida.");
  }
}

// It is signed with the secret of the next field.
const EXAMPLE = [
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
  "eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ",
  "SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
].join(".");

export default {
  name: { en: "JWT decoder", es: "Descodificar JWT" },
  about: {
    en: "Read the header, claims and dates of a JSON Web Token, and check its signature",
    es: "Lee la cabecera, los datos y las fechas de un JSON Web Token, y comprueba su firma",
  },
  category: "security",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Token", es: "Token" },
      example: EXAMPLE,
    },
    {
      id: "key",
      type: "textarea",
      label: { en: "Secret or public key (optional)", es: "Secreto o clave pública (opcional)" },
      example: "your-256-bit-secret",
    },
    {
      id: "base64",
      type: "checkbox",
      label: { en: "The secret is in Base64", es: "El secreto está en Base64" },
    },
  ],

  async run({ text, key, base64 }, lang) {
    const parts = split(text);
    const header = readHeader(parts[0]);
    const payload = readClaims(parts[1]);
    const dates = describeDates(payload, lang);
    const signature = await describeSignature(parts, header, key, base64, lang);
    return [
      { label: { en: "Header", es: "Cabecera" }, value: JSON.stringify(header, null, 2) },
      { label: { en: "Claims", es: "Datos" }, value: JSON.stringify(payload, null, 2) },
      ...(dates ? [{ label: { en: "Dates (UTC)", es: "Fechas (UTC)" }, value: dates }] : []),
      { label: { en: "Signature", es: "Firma" }, value: signature },
    ];
  },
};
