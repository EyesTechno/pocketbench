import { fail } from "./fail.js";
import { fromBase64, toHex } from "./bytes.js";

const LIMIT = 1e6;
const broken = () => fail("This certificate is damaged or incomplete.", "Este certificado está dañado o incompleto.");

// Certificates are nested pieces: a tag, a length and the content (DER).
function read(bytes, at = 0, limit = bytes.length) {
  let start = at + 2, length = bytes[at + 1];
  if (start > limit || (bytes[at] & 31) === 31) throw broken();
  if (length > 127) {
    const count = length & 127;
    if (!count || count > 4 || start + count > limit) throw broken();
    length = 0;
    for (let i = 0; i < count; i++) length = length * 256 + bytes[start++];
  }
  if (start + length > limit) throw broken();
  return { tag: bytes[at], at, start, end: start + length, bytes };
}
function children(node) {
  const list = [];
  for (let at = node.start; at < node.end; at = list.at(-1).end) list.push(read(node.bytes, at, node.end));
  return list;
}
const content = (node) => node.bytes.subarray(node.start, node.end);
const inside = (node) => read(node.bytes, node.start, node.end);
const colons = (bytes) => toHex(bytes).toUpperCase().match(/../g)?.join(":") || "";

function oid(node) {
  const numbers = [];
  let value = 0n;
  for (const b of content(node)) { value = value * 128n + BigInt(b & 127); if (b < 128) { numbers.push(value); value = 0n; } }
  const first = numbers[0] < 80n ? numbers[0] / 40n : 2n;
  return [first, numbers[0] - first * 40n, ...numbers.slice(1)].join(".");
}
function string(node) {
  const encoding = { 12: "utf-8", 30: "utf-16be" }[node.tag] || "latin1";
  return new TextDecoder(encoding).decode(content(node));
}
function date(node) {
  const text = string(node), full = node.tag === 23 ? (Number(text.slice(0, 2)) < 50 ? "20" : "19") + text : text;
  const parts = full.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/);
  if (!parts) throw broken();
  return new Date(Date.UTC(parts[1], parts[2] - 1, ...parts.slice(3)));
}

const ATTRIBUTES = { "2.5.4.3": "CN", "2.5.4.4": "SN", "2.5.4.5": "serialNumber", "2.5.4.6": "C", "2.5.4.7": "L", "2.5.4.8": "ST", "2.5.4.9": "street", "2.5.4.10": "O", "2.5.4.11": "OU", "2.5.4.12": "title", "2.5.4.15": "businessCategory", "2.5.4.17": "postalCode", "2.5.4.42": "GN", "2.5.4.97": "organizationIdentifier", "1.2.840.113549.1.9.1": "emailAddress", "0.9.2342.19200300.100.1.25": "DC", "0.9.2342.19200300.100.1.1": "UID", "1.3.6.1.4.1.311.60.2.1.3": "jurisdictionC", "1.3.6.1.4.1.311.60.2.1.2": "jurisdictionST" };
const ALGORITHMS = {
  "1.2.840.113549.1.1.1": "RSA", "1.2.840.113549.1.1.10": "RSA-PSS", "1.2.840.10045.2.1": "ECDSA", "1.2.840.10040.4.1": "DSA", "1.3.101.110": "X25519", "1.3.101.112": "Ed25519", "1.3.101.113": "Ed448",
  "1.2.840.113549.1.1.4": "RSA, MD5", "1.2.840.113549.1.1.5": "RSA, SHA-1", "1.2.840.113549.1.1.11": "RSA, SHA-256", "1.2.840.113549.1.1.12": "RSA, SHA-384", "1.2.840.113549.1.1.13": "RSA, SHA-512",
  "1.2.840.10045.4.1": "ECDSA, SHA-1", "1.2.840.10045.4.3.2": "ECDSA, SHA-256", "1.2.840.10045.4.3.3": "ECDSA, SHA-384", "1.2.840.10045.4.3.4": "ECDSA, SHA-512",
  "2.16.840.1.101.3.4.3.17": "ML-DSA-44", "2.16.840.1.101.3.4.3.18": "ML-DSA-65", "2.16.840.1.101.3.4.3.19": "ML-DSA-87",
};
const CURVES = { "1.2.840.10045.3.1.7": "P-256", "1.3.132.0.34": "P-384", "1.3.132.0.35": "P-521", "1.3.132.0.10": "secp256k1" };
const KEY_USE = [["sign data", "firmar datos"], ["non-repudiation", "no repudio"], ["encrypt keys", "cifrar claves"], ["encrypt data", "cifrar datos"], ["agree on keys", "acordar claves"], ["sign certificates", "firmar certificados"], ["sign revocation lists", "firmar listas de revocación"], ["only encrypt", "solo cifrar"], ["only decrypt", "solo descifrar"]];
const PURPOSES = { "2.5.29.37.0": ["anything", "cualquier uso"], "1.3.6.1.5.5.7.3.1": ["web servers", "servidores web"], "1.3.6.1.5.5.7.3.2": ["clients", "clientes"], "1.3.6.1.5.5.7.3.3": ["sign code", "firmar código"], "1.3.6.1.5.5.7.3.4": ["email", "correo"], "1.3.6.1.5.5.7.3.8": ["time stamps", "sellos de tiempo"], "1.3.6.1.5.5.7.3.9": ["sign OCSP answers", "firmar respuestas OCSP"] };

const algorithm = (node) => { const id = oid(inside(node)); return ALGORITHMS[id] || id; };
const name = (node) => children(node).flatMap(children).map((pair) => { const [id, value] = children(pair); return `${ATTRIBUTES[oid(id)] || oid(id)}=${string(value)}`; });
function publicKey(node) {
  const [type, bits] = children(node), kind = algorithm(type), curve = children(type)[1];
  if (kind === "RSA" || kind === "RSA-PSS") {
    // The content is a bit string: one byte for the unused bits, then the modulus and the exponent.
    const modulus = content(children(read(bits.bytes, bits.start + 1, bits.end))[0]), first = modulus.findIndex((b) => b);
    return `${kind}, ${(modulus.length - first) * 8 - Math.clz32(modulus[first]) + 24} bits`;
  }
  return kind === "ECDSA" && curve?.tag === 6 ? `${kind}, ${CURVES[oid(curve)] || oid(curve)}` : kind;
}
function address(bytes) {
  if (bytes.length === 4) return bytes.join(".");
  const groups = toHex(bytes).match(/.{4}/g)?.map((g) => g.replace(/^0{1,3}/, "")) || [];
  // The browser already knows the short form of IPv6.
  try { return new URL(`http://[${groups.join(":")}]`).hostname.slice(1, -1); } catch { return toHex(bytes); }
}

function extensions(node, at) {
  const found = {};
  for (const item of children(node)) {
    const parts = children(item), id = oid(parts[0]), value = inside(parts.at(-1));
    if (id === "2.5.29.17") found.names = children(value).map((n) => ({ 129: string, 130: string, 134: string, 135: (ip) => address(content(ip)) }[n.tag]?.(n))).filter(Boolean);
    if (id === "2.5.29.15") { const [, ...bits] = content(value); found.uses = KEY_USE.filter((_, i) => bits[i >> 3] & (128 >> (i % 8))).map((words) => words[at]); }
    if (id === "2.5.29.37") found.purposes = children(value).map((n) => PURPOSES[oid(n)]?.[at] || oid(n));
    if (id === "2.5.29.19") { const [flag, depth] = children(value); found.authority = flag?.tag === 1 && content(flag)[0] !== 0; if (depth) found.depth = Number(`0x${toHex(content(depth))}`); }
  }
  return found;
}

const TEXT = {
  en: { none: "(empty)", valid: (d) => `Valid: ${d} days left`, last: "Valid: less than a day left", expired: "Expired", early: "Not valid yet", from: "From", to: "Until", yes: (n) => `Yes${n === undefined ? "" : `, with at most ${n} below it`}`, self: "The subject is also the issuer, as in a self-signed certificate.", ordered: "Each certificate names the next one as its issuer.", broken: (n) => `Certificate ${n} is not issued by the one after it: check the order or whether one is missing.`, note: "This reads what the certificate says. It does not check its signature or whether anyone trusts it.", request: "Certificate request" },
  es: { none: "(vacío)", valid: (d) => `Válido: quedan ${d} días`, last: "Válido: queda menos de un día", expired: "Caducado", early: "Aún no es válido", from: "Desde", to: "Hasta", yes: (n) => `Sí${n === undefined ? "" : `, con ${n} como mucho por debajo`}`, self: "El titular es también el emisor, como en un certificado autofirmado.", ordered: "Cada certificado indica el siguiente como su emisor.", broken: (n) => `El certificado ${n} no lo emitió el siguiente: revisa el orden o si falta alguno.`, note: "Esto lee lo que dice el certificado. No comprueba su firma ni si alguien confía en él.", request: "Solicitud de certificado" },
};

async function fingerprint(bytes, hash) { return colons(new Uint8Array(await crypto.subtle.digest(hash, bytes))); }

async function describe(bytes, type, lang) {
  const request = type.includes("REQUEST");
  // OpenSSL adds its own trust settings after a TRUSTED CERTIFICATE. They are not part of it.
  if (type.startsWith("TRUSTED")) bytes = bytes.subarray(0, read(bytes).end);
  const t = TEXT[lang], at = lang === "es" ? 1 : 0, whole = read(bytes);
  if (whole.end !== bytes.length) throw broken();
  const [body, signature] = children(whole), parts = children(body), results = [];
  const show = (en, es, value) => results.push({ label: { en, es }, value });
  let subject, issuer, key, extra;
  if (request) {
    [, subject, key, extra] = parts;
    // The names of a request travel in an attribute.
    const asked = extra && children(extra).find((item) => oid(inside(item)) === "1.2.840.113549.1.9.14");
    extra = asked && inside(children(asked)[1]);
  } else {
    if (parts[0].tag === 160) parts.shift();
    let serial, dates;
    [serial, , issuer, dates, subject, key] = parts;
    extra = parts.find((part) => part.tag === 163);
    extra = extra && inside(extra);
    const [from, to] = children(dates).map(date), now = Date.now(), days = Math.floor((to - now) / 864e5);
    show("Subject", "Titular", name(subject).join("\n") || t.none);
    show("Validity (UTC)", "Validez (UTC)", `${now > to ? t.expired : now < from ? t.early : days ? t.valid(days) : t.last}\n${t.from}: ${from.toISOString()}\n${t.to}: ${to.toISOString()}`);
    issuer = { node: issuer, serial };
  }
  if (request) show("Subject", "Titular", name(subject).join("\n") || t.none);
  const found = extra ? extensions(extra, at) : {};
  if (found.names?.length) show("Valid for these names", "Válido para estos nombres", found.names.join("\n"));
  const same = issuer && toHex(content(issuer.node)) === toHex(content(subject));
  if (issuer) show("Issuer", "Emisor", (name(issuer.node).join("\n") || t.none) + (same ? `\n${t.self}` : ""));
  if (found.authority) show("Can issue certificates", "Puede emitir certificados", t.yes(found.depth));
  show("Public key", "Clave pública", publicKey(key));
  if (found.uses || found.purposes) show("Uses", "Usos", [...(found.uses || []), ...(found.purposes || [])].join("\n") || t.none);
  show("Signature", "Firma", algorithm(signature));
  if (issuer) show("Serial number", "Número de serie", colons(content(issuer.serial)));
  show("SHA-256 fingerprint", "Huella SHA-256", await fingerprint(bytes, "SHA-256"));
  if (!request) show("SHA-1 fingerprint", "Huella SHA-1", await fingerprint(bytes, "SHA-1"));
  return { results, issuer: issuer && toHex(content(issuer.node)), subject: toHex(content(subject)) };
}

export default {
  name: { en: "Certificate reader", es: "Leer certificados" },
  about: { en: "Names, dates, key and fingerprints of PEM certificates and requests (CSR)", es: "Nombres, fechas, clave y huellas de certificados PEM y solicitudes (CSR)" },
  category: "security",
  fields: [{ id: "text", type: "textarea", label: { en: "PEM certificate", es: "Certificado PEM" }, example: "-----BEGIN CERTIFICATE-----\nMIIC/TCCAqOgAwIBAgIJAKGyw9Tl9gcYMAoGCCqGSM49BAMDMD0xCzAJBgNVBAYT\nAkVTMRcwFQYDVQQKDA5QcnVlYmEgw5FhbmTDujEVMBMGA1UEAwwMRXhhbXBsZSBS\nb290MCAXDTI2MTIyNTIwNTYyN1oYDzIwNzYxMjEyMjA1NjI3WjAWMRQwEgYDVQQD\nDAtleGFtcGxlLmNvbTCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBALzv\nsLpRgTFjBRjChYr3utlRbiW3EPf1tqGkCNG2Wz1KmUDnNY9LL3mxV00GRjAbwFmJ\nX4JdjXdGR6Cfp6Q5MkpgyE2AthTWjhMplFVXePg3l0vZ78xjIdhWIdBvAz26FHrL\nAcDRvQhSmXBw8Mdq7N5vlary9xOaexgNoUqsSGATB0w2DMwhfZrCnWPmJG/Zl09o\n3o462dhdvs+pN14mRl6CGPB8jLUhy4NmVI5aPEXj0fLzgR+2AM/PPWXdBLQFKNy8\nJE4fZSzY4RmakuPESzUWzaUURnTe8huulIpZpT5RNAXyS3X+DUO6zHI03Q3O3eQV\npbAc1ceNVdE8L5UpTR0CAwEAAaOB5TCB4jBjBgNVHREEXDBaggtleGFtcGxlLmNv\nbYINKi5leGFtcGxlLmNvbYcEwAACAYcQIAENuAAAAAAAAAAAAAAAAYENYUBleGFt\ncGxlLmNvbYYVaHR0cHM6Ly9leGFtcGxlLmNvbS94MA4GA1UdDwEB/wQEAwIFoDAd\nBgNVHSUEFjAUBggrBgEFBQcDAQYIKwYBBQUHAwIwDAYDVR0TAQH/BAIwADAdBgNV\nHQ4EFgQUf8BiSrV33Xm0iHgi58TnVbNubJswHwYDVR0jBBgwFoAUKoo2sI9AASki\nLUvGjjvjcARKfiwwCgYIKoZIzj0EAwMDSAAwRQIgX9s7XqbdHDwf1osrS19U6MoZ\nYN1oUKmMhd43gBA6hpYCIQD93mMn9JAbERO2Uqj5Ng2Xzkmz6gWmtsfa0EwtZnFS\ngQ==\n-----END CERTIFICATE-----" }],
  async run({ text }, lang) {
    const t = TEXT[lang];
    if (text.length > LIMIT) throw fail("That is too long for a certificate.", "Es demasiado largo para ser un certificado.");
    const blocks = text.split("-----BEGIN ").slice(1).map((block) => block.match(/^([A-Z0-9 ]+)-----([^-]*)-----END /)).filter(Boolean);
    const wanted = blocks.filter(([, type]) => /^(X509 |TRUSTED )?CERTIFICATE$|^(NEW )?CERTIFICATE REQUEST$/.test(type));
    if (!wanted.length && /PRIVATE KEY-----/.test(text)) throw fail("This is a private key, not a certificate. Never share it.", "Esto es una clave privada, no un certificado. No la compartas nunca.");
    // Some panels show the Base64 without its first and last lines.
    if (!wanted.length && /^\s*MI[\w+/=\s]+$/.test(text)) wanted.push([text, "CERTIFICATE", text]);
    if (!wanted.length) throw fail("Paste a certificate that starts with -----BEGIN CERTIFICATE-----", "Pega un certificado que empiece por -----BEGIN CERTIFICATE-----");
    if (wanted.length > 20) throw fail("Paste at most 20 certificates.", "Pega como mucho 20 certificados.");
    const read = [];
    for (const [, type, body] of wanted) {
      let bytes;
      try { bytes = fromBase64(body); } catch { throw broken(); }
      // A missing piece shows up as undefined deep inside, which means the same: it is damaged.
      try { read.push(await describe(bytes, type, lang)); } catch (e) { throw e.text ? e : broken(); }
    }
    const note = { en: "Keep in mind", es: "Ten en cuenta" };
    if (read.length === 1) return [...read[0].results, { label: note, value: t.note }];
    const gap = read.findIndex((item, i) => i < read.length - 1 && item.issuer !== read[i + 1].subject);
    return [
      { label: { en: "Chain", es: "Cadena" }, value: `${gap < 0 ? t.ordered : t.broken(gap + 1)}` },
      { label: note, value: t.note },
      ...read.flatMap(({ results }, i) => results.map(({ label, value }) => ({ label: { en: `${i + 1}. ${label.en}`, es: `${i + 1}. ${label.es}` }, value }))),
    ];
  },
};
