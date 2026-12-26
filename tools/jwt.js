import { fail } from "./fail.js";
import { fromBase64, utf8 } from "./bytes.js";
import { isLongNumber, parseJson } from "./parse-json.js";

const decode = (part) => {
  if (!/^[\w-]+$/.test(part)) throw new Error("not base64url");
  const bytes = Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const data = parseJson(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (data === null || typeof data !== "object" || Array.isArray(data) || isLongNumber(data)) throw new Error("not an object");
  return data;
};
const TEXT = {
  en: { iat: "Issued", nbf: "Valid from", exp: "Expires", expired: "expired", future: "in the future", unverified: "Not verified. Anyone can write a token with these claims: check the signature on your server before trusting it.", valid: "Correct: it was signed with this key.", invalid: "Not correct: the token was changed, or the key is another one.", unsigned: "This token is not signed. Do not trust it." },
  es: { iat: "Emitido", nbf: "Válido desde", exp: "Caduca", expired: "caducado", future: "en el futuro", unverified: "Sin verificar. Cualquiera puede escribir un token con estos datos: comprueba la firma en tu servidor antes de fiarte.", valid: "Correcta: se firmó con esta clave.", invalid: "Incorrecta: alguien cambió el token, o la clave es otra.", unsigned: "Este token no está firmado. No te fíes de él." },
};

const hash = (alg) => `SHA-${alg.slice(2)}`;
const ALGORITHMS = {
  HS: (alg) => ({ name: "HMAC", hash: hash(alg) }),
  RS: (alg) => ({ name: "RSASSA-PKCS1-v1_5", hash: hash(alg) }),
  PS: (alg) => ({ name: "RSA-PSS", hash: hash(alg), saltLength: Number(alg.slice(2)) / 8 }),
  ES: (alg) => ({ name: "ECDSA", hash: hash(alg), namedCurve: { ES256: "P-256", ES384: "P-384", ES512: "P-521" }[alg] }),
  Ed: () => ({ name: "Ed25519" }),
};

async function readKey(text, base64, { alg, kid }, algorithm) {
  const use = (format, data) => crypto.subtle.importKey(format, data, algorithm, false, ["verify"]).catch(() => { throw fail(`This key does not work with ${alg}.`, `Esta clave no sirve para ${alg}.`); });
  if (/^\s*\{/.test(text)) {
    let data;
    try { data = JSON.parse(text); } catch { throw fail("The key is not valid JSON.", "La clave no es un JSON válido."); }
    // A set of keys (JWKS): the token says which one it needs.
    const keys = Array.isArray(data.keys) ? data.keys : [data], key = keys.length > 1 ? keys.find((k) => k?.kid !== undefined && k.kid === kid) : keys[0];
    if (!key) throw fail("None of these keys has the kid of the token.", "Ninguna de estas claves tiene el kid del token.");
    // Only the numbers matter: rules about its use would stop the browser from reading it. The private part is not needed.
    const { kty, crv, n, e, x, y, k } = key;
    return use("jwk", { kty, crv, n, e, x, y, k });
  }
  const pem = text.match(/-----BEGIN ([A-Z0-9 ]+)-----([^-]*)-----END /);
  if (alg.startsWith("HS")) {
    // Accepting a public key as a secret is a known attack: anyone could sign with it.
    if (pem) throw fail(`${alg} uses a shared secret, not a PEM key. If you expected a public key, do not trust this token.`, `${alg} usa un secreto compartido, no una clave PEM. Si esperabas una clave pública, no te fíes de este token.`);
    const secret = text.replace(/[\r\n]+$/, "");
    try { return await use("raw", base64 ? fromBase64(secret) : utf8(secret)); } catch (error) { throw error.text ? error : fail("The secret is not Base64.", "El secreto no está en Base64."); }
  }
  if (pem?.[1] !== "PUBLIC KEY") throw fail(`${alg} needs a public key: PEM that starts with -----BEGIN PUBLIC KEY-----, or a JWK.`, `${alg} necesita una clave pública: PEM que empiece por -----BEGIN PUBLIC KEY-----, o un JWK.`);
  let bytes;
  try { bytes = fromBase64(pem[2]); } catch { throw fail("The key is not valid Base64.", "La clave no es Base64 válido."); }
  return use("spki", bytes);
}

async function check([header, payload, signature], info, key, base64) {
  const alg = String(info.alg), kind = /^((HS|RS|PS|ES)(256|384|512)|EdDSA|Ed25519)$/.test(alg) && ALGORITHMS[alg.slice(0, 2)](alg);
  if (!kind) throw fail(`The signature ${alg.slice(0, 20)} cannot be checked here.`, `La firma ${alg.slice(0, 20)} no se puede comprobar aquí.`);
  const ready = await readKey(key, base64, { ...info, alg }, kind);
  let bytes;
  try { bytes = fromBase64(signature); } catch { return false; }
  return crypto.subtle.verify(kind, ready, bytes, utf8(`${header}.${payload}`));
}

export default {
  name: { en: "JWT decoder", es: "Descodificar JWT" },
  about: { en: "Read the header, claims and dates of a JSON Web Token, and check its signature", es: "Lee la cabecera, los datos y las fechas de un JSON Web Token, y comprueba su firma" },
  category: "security",
  fields: [
    { id: "text", type: "textarea", label: { en: "Token", es: "Token" }, example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c" },
    { id: "key", type: "textarea", label: { en: "Secret or public key (optional)", es: "Secreto o clave pública (opcional)" }, example: "your-256-bit-secret" },
    { id: "base64", type: "checkbox", label: { en: "The secret is in Base64", es: "El secreto está en Base64" } },
  ],
  async run({ text, key, base64 }, lang) {
    const parts = text.trim().replace(/^Bearer\s+/i, "").replace(/\s/g, "").split(".");
    if (parts.length === 5) throw fail("This token is encrypted (JWE). It cannot be read without its key.", "Este token está cifrado (JWE). No se puede leer sin su clave.");
    if (parts.length !== 3) throw fail("A JWT has three parts separated by dots.", "Un JWT tiene tres partes separadas por puntos.");
    const [header, payload] = parts.slice(0, 2).map((part, i) => {
      try { return decode(part); } catch { throw i ? fail("The second part (claims) is not valid.", "La segunda parte (los datos) no es válida.") : fail("The first part (header) is not valid.", "La primera parte (la cabecera) no es válida."); }
    });
    const t = TEXT[lang], now = Date.now(), dates = [];
    for (const claim of ["iat", "nbf", "exp"]) {
      const date = new Date(typeof payload[claim] === "number" ? payload[claim] * 1000 : isLongNumber(payload[claim]) ? Number(payload[claim].rawJSON) * 1000 : NaN);
      if (Number.isNaN(date.getTime())) continue;
      const past = date.getTime() <= now;
      dates.push(`${t[claim]}: ${date.toISOString()}${claim === "exp" ? (past ? ` (${t.expired})` : "") : past ? "" : ` (${t.future})`}`);
    }
    const signed = header.alg !== "none" && parts[2] !== "";
    let signature = signed ? t.unverified : t.unsigned;
    if (signed && key.trim()) {
      // A problem with the key should not hide the token.
      try { signature = await check(parts, header, key, base64) ? t.valid : t.invalid; } catch (e) { if (!e.text) throw e; signature = e.text[lang]; }
    }
    return [
      { label: { en: "Header", es: "Cabecera" }, value: JSON.stringify(header, null, 2) },
      { label: { en: "Claims", es: "Datos" }, value: JSON.stringify(payload, null, 2) },
      ...(dates.length ? [{ label: { en: "Dates (UTC)", es: "Fechas (UTC)" }, value: dates.join("\n") }] : []),
      { label: { en: "Signature", es: "Firma" }, value: signature },
    ];
  },
};
