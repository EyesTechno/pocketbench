import { fail } from "./fail.js";
import { fromBase64, toBase64, utf8 } from "./bytes.js";

// What the browser can read. The hash is only needed to import: it is not part of the key.
const KINDS = [
  { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, { name: "ECDSA", namedCurve: "P-256" }, { name: "ECDSA", namedCurve: "P-384" }, { name: "ECDSA", namedCurve: "P-521" }, { name: "Ed25519" }, { name: "X25519" },
];
const uses = (kind, secret) => (kind.name === "X25519" ? (secret ? ["deriveBits"] : []) : [secret ? "sign" : "verify"]);
// The members that make the thumbprint, in this order (RFC 7638 and RFC 8037).
const MEMBERS = { RSA: ["e", "kty", "n"], EC: ["crv", "kty", "x", "y"], OKP: ["crv", "kty", "x"] };
const SECRETS = ["d", "p", "q", "dp", "dq", "qi", "oth"];
const unsupported = () => fail("The browser cannot read this key. It must be RSA, EC (P-256, P-384 or P-521), Ed25519 or X25519.", "El navegador no puede leer esta clave. Debe ser RSA, EC (P-256, P-384 o P-521), Ed25519 o X25519.");

async function load(format, data, secret) {
  for (const kind of KINDS) try { return await crypto.subtle.importKey(format, data, kind, true, uses(kind, secret)); } catch { /* try the next kind */ }
  throw unsupported();
}
async function pem(format, type, key) {
  const body = toBase64(new Uint8Array(await crypto.subtle.exportKey(format, key)));
  return `-----BEGIN ${type}-----\n${body.match(/.{1,64}/g).join("\n")}\n-----END ${type}-----`;
}
const only = (key, names) => Object.fromEntries(names.filter((name) => key[name] !== undefined).map((name) => [name, key[name]]));

export default {
  name: { en: "Convert keys: PEM and JWK", es: "Convertir claves: PEM y JWK" },
  about: { en: "Turn a PEM key into JWK, or a JWK into PEM, with its thumbprint", es: "Pasa una clave PEM a JWK, o un JWK a PEM, con su huella" },
  category: "security",
  fields: [{ id: "text", type: "textarea", label: { en: "PEM key or JWK", es: "Clave PEM o JWK" }, example: "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA11qYAYKxCrfVS/7TyWQHOg7hcvPapiMlrwIaaPcHURo=\n-----END PUBLIC KEY-----" }],
  async run({ text }) {
    const input = text.trim(), results = [];
    const show = (en, es, value) => results.push({ label: { en, es }, value });
    let jwk;
    if (input.startsWith("{")) {
      try { jwk = JSON.parse(input); } catch { throw fail("This is not valid JSON.", "Esto no es un JSON válido."); }
      if (Array.isArray(jwk.keys)) throw fail("This is a set of keys (JWKS): paste only one of them.", "Esto es un conjunto de claves (JWKS): pega solo una.");
      if (jwk.kty === "oct") throw fail("This is a shared secret (oct): it has no PEM form.", "Esto es un secreto compartido (oct): no tiene forma PEM.");
      if (!Object.hasOwn(MEMBERS, jwk.kty ?? "")) throw unsupported();
      // Rules about its use would stop the browser from reading it.
      jwk = only(jwk, ["kty", "crv", "n", "e", "x", "y", ...SECRETS]);
      const names = [...MEMBERS[jwk.kty]], secret = jwk.d !== undefined;
      show("Public key (PEM)", "Clave pública (PEM)", await pem("spki", "PUBLIC KEY", await load("jwk", only(jwk, names), false)));
      if (secret) show("Private key (PEM): never share it", "Clave privada (PEM): no la compartas", await pem("pkcs8", "PRIVATE KEY", await load("jwk", jwk, true)));
    } else {
      const match = input.match(/-----BEGIN ([A-Z0-9 ]+)-----([^-]*)-----END /);
      if (!match) throw fail("Paste a key that starts with -----BEGIN, or a JWK.", "Pega una clave que empiece por -----BEGIN, o un JWK.");
      const [, type, body] = match;
      if (type === "CERTIFICATE") throw fail("This is a certificate: open it with the certificate reader.", "Esto es un certificado: ábrelo con Leer certificados.");
      if (type === "ENCRYPTED PRIVATE KEY" || /DEK-Info/.test(input)) throw fail("This key has a password. Remove it first with openssl pkey.", "Esta clave tiene contraseña. Quítasela antes con openssl pkey.");
      if (type !== "PUBLIC KEY" && type !== "PRIVATE KEY") throw fail(`Convert “${type}” first with openssl pkey: the browser only reads PUBLIC KEY and PRIVATE KEY.`, `Convierte antes «${type}» con openssl pkey: el navegador solo lee PUBLIC KEY y PRIVATE KEY.`);
      let bytes;
      try { bytes = fromBase64(body); } catch { throw fail("The key is not valid Base64.", "La clave no es Base64 válido."); }
      const secret = type === "PRIVATE KEY", key = await load(secret ? "pkcs8" : "spki", bytes, secret);
      jwk = only(await crypto.subtle.exportKey("jwk", key), ["kty", "crv", "n", "e", "x", "y", ...SECRETS]);
      show("Public key (JWK)", "Clave pública (JWK)", JSON.stringify(only(jwk, [...MEMBERS[jwk.kty]].sort((a, b) => (a === "kty" ? -1 : b === "kty" ? 1 : 0))), null, 2));
      if (secret) show("Private key (JWK): never share it", "Clave privada (JWK): no la compartas", JSON.stringify(jwk, null, 2));
    }
    const print = new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(JSON.stringify(only(jwk, MEMBERS[jwk.kty])))));
    show("Thumbprint, useful as kid", "Huella, útil como kid", toBase64(print).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
    return results;
  },
};
