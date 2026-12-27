import { digest, countBits, fromBase64, toHex } from "./bytes.js";
import { fail } from "./fail.js";
import { plainPem } from "./pem.js";

const LIMIT = 1e6;
const MOST = 20;
const DAY = 864e5;
const KNOWN_TYPE = /^(X509 |TRUSTED )?CERTIFICATE$|^(NEW )?CERTIFICATE REQUEST$/;
const REQUESTED_EXTENSIONS = "1.2.840.113549.1.9.14";

const broken = () => fail("This certificate is damaged or incomplete.", "Este certificado está dañado o incompleto.");

// The tags of the pieces.
const TRUE_OR_FALSE = 1;
const OBJECT_ID = 6;
const UTF8 = 12;
const SHORT_DATE = 23;
const UTF16 = 30;
const VERSION = 0xa0;
const EXTENSIONS = 0xa3;
const NAME_EMAIL = 0x81;
const NAME_DOMAIN = 0x82;
const NAME_URL = 0x86;
const NAME_IP = 0x87;

// Certificates are nested pieces: a tag, a length and the content (DER).
function read(bytes, at = 0, limit = bytes.length) {
  let start = at + 2;
  let length = bytes[at + 1];
  if (start > limit || (bytes[at] & 31) === 31) throw broken();
  // The length of a long piece takes several bytes, and the first one says how many.
  if (length > 127) {
    const count = length & 127;
    if (!count || count > 4 || start + count > limit) throw broken();
    length = 0;
    for (const byte of bytes.subarray(start, start + count)) length = length * 256 + byte;
    start += count;
  }
  if (start + length > limit) throw broken();
  return { tag: bytes[at], start, end: start + length, bytes };
}

function children(node) {
  const list = [];
  let at = node.start;
  while (at < node.end) {
    const child = read(node.bytes, at, node.end);
    list.push(child);
    at = child.end;
  }
  return list;
}

const content = (node) => node.bytes.subarray(node.start, node.end);
const inside = (node) => read(node.bytes, node.start, node.end);
const withColons = (bytes) => toHex(bytes).toUpperCase().match(/../g)?.join(":") || "";

// An identifier such as 2.5.4.3. Each number takes several bytes, and only the last one is below 128.
function objectId(node) {
  const numbers = [];
  let value = 0n;
  for (const byte of content(node)) {
    value = value * 128n + BigInt(byte & 127);
    if (byte < 128) {
      numbers.push(value);
      value = 0n;
    }
  }
  // The first two go together.
  const [both, ...rest] = numbers;
  const first = both < 80n ? both / 40n : 2n;
  return [first, both - first * 40n, ...rest].join(".");
}

function string(node) {
  const encoding = { [UTF8]: "utf-8", [UTF16]: "utf-16be" }[node.tag] || "latin1";
  return new TextDecoder(encoding).decode(content(node));
}

function date(node) {
  let text = string(node);
  if (node.tag === SHORT_DATE) text = (Number(text.slice(0, 2)) < 50 ? "20" : "19") + text;
  const parts = text.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/);
  if (!parts) throw broken();
  const [year, month, ...rest] = parts.slice(1);
  return new Date(Date.UTC(year, month - 1, ...rest));
}

const ATTRIBUTES = {
  "2.5.4.3": "CN",
  "2.5.4.4": "SN",
  "2.5.4.5": "serialNumber",
  "2.5.4.6": "C",
  "2.5.4.7": "L",
  "2.5.4.8": "ST",
  "2.5.4.9": "street",
  "2.5.4.10": "O",
  "2.5.4.11": "OU",
  "2.5.4.12": "title",
  "2.5.4.15": "businessCategory",
  "2.5.4.17": "postalCode",
  "2.5.4.42": "GN",
  "2.5.4.97": "organizationIdentifier",
  "1.2.840.113549.1.9.1": "emailAddress",
  "0.9.2342.19200300.100.1.25": "DC",
  "0.9.2342.19200300.100.1.1": "UID",
  "1.3.6.1.4.1.311.60.2.1.3": "jurisdictionC",
  "1.3.6.1.4.1.311.60.2.1.2": "jurisdictionST",
};

const ALGORITHMS = {
  "1.2.840.113549.1.1.1": "RSA",
  "1.2.840.113549.1.1.10": "RSA-PSS",
  "1.2.840.10045.2.1": "ECDSA",
  "1.2.840.10040.4.1": "DSA",
  "1.3.101.110": "X25519",
  "1.3.101.112": "Ed25519",
  "1.3.101.113": "Ed448",
  "1.2.840.113549.1.1.4": "RSA, MD5",
  "1.2.840.113549.1.1.5": "RSA, SHA-1",
  "1.2.840.113549.1.1.11": "RSA, SHA-256",
  "1.2.840.113549.1.1.12": "RSA, SHA-384",
  "1.2.840.113549.1.1.13": "RSA, SHA-512",
  "1.2.840.10045.4.1": "ECDSA, SHA-1",
  "1.2.840.10045.4.3.2": "ECDSA, SHA-256",
  "1.2.840.10045.4.3.3": "ECDSA, SHA-384",
  "1.2.840.10045.4.3.4": "ECDSA, SHA-512",
  "2.16.840.1.101.3.4.3.17": "ML-DSA-44",
  "2.16.840.1.101.3.4.3.18": "ML-DSA-65",
  "2.16.840.1.101.3.4.3.19": "ML-DSA-87",
};

const CURVES = {
  "1.2.840.10045.3.1.7": "P-256",
  "1.3.132.0.34": "P-384",
  "1.3.132.0.35": "P-521",
  "1.3.132.0.10": "secp256k1",
};

const KEY_USE = [
  { en: "sign data", es: "firmar datos" },
  { en: "non-repudiation", es: "no repudio" },
  { en: "encrypt keys", es: "cifrar claves" },
  { en: "encrypt data", es: "cifrar datos" },
  { en: "agree on keys", es: "acordar claves" },
  { en: "sign certificates", es: "firmar certificados" },
  { en: "sign revocation lists", es: "firmar listas de revocación" },
  { en: "only encrypt", es: "solo cifrar" },
  { en: "only decrypt", es: "solo descifrar" },
];

const PURPOSES = {
  "2.5.29.37.0": { en: "anything", es: "cualquier uso" },
  "1.3.6.1.5.5.7.3.1": { en: "web servers", es: "servidores web" },
  "1.3.6.1.5.5.7.3.2": { en: "clients", es: "clientes" },
  "1.3.6.1.5.5.7.3.3": { en: "sign code", es: "firmar código" },
  "1.3.6.1.5.5.7.3.4": { en: "email", es: "correo" },
  "1.3.6.1.5.5.7.3.8": { en: "time stamps", es: "sellos de tiempo" },
  "1.3.6.1.5.5.7.3.9": { en: "sign OCSP answers", es: "firmar respuestas OCSP" },
};

function algorithm(node) {
  const id = objectId(inside(node));
  return ALGORITHMS[id] || id;
}

// The parts of a name, such as "CN=example.com".
function readName(node) {
  const pairs = children(node).flatMap(children);
  return pairs.map((pair) => {
    const [type, value] = children(pair);
    const id = objectId(type);
    return `${ATTRIBUTES[id] || id}=${string(value)}`;
  });
}

function publicKey(node) {
  const [type, bits] = children(node);
  const kind = algorithm(type);
  const [, curve] = children(type);
  if (kind === "RSA" || kind === "RSA-PSS") {
    // The content is a bit string: one byte for the unused bits, then the modulus and the exponent.
    const [modulus] = children(read(bits.bytes, bits.start + 1, bits.end));
    return `${kind}, ${countBits(content(modulus))} bits`;
  }
  if (kind !== "ECDSA" || curve?.tag !== OBJECT_ID) return kind;
  const id = objectId(curve);
  return `${kind}, ${CURVES[id] || id}`;
}

function writeAddress(bytes) {
  if (bytes.length === 4) return bytes.join(".");
  const groups = toHex(bytes).match(/.{4}/g) || [];
  const short = groups.map((group) => group.replace(/^0{1,3}/, ""));
  // The browser already knows the short form of IPv6.
  try {
    return new URL(`http://[${short.join(":")}]`).hostname.slice(1, -1);
  } catch {
    return toHex(bytes);
  }
}

// One of the names that a certificate is for. Undefined for the kinds that nobody uses on the web.
function readAlternative(node) {
  if ([NAME_EMAIL, NAME_DOMAIN, NAME_URL].includes(node.tag)) return string(node);
  if (node.tag === NAME_IP) return writeAddress(content(node));
}

// What each extension adds to what is known.
const READ_EXTENSION = {
  "2.5.29.17": (value) => ({ names: children(value).map(readAlternative).filter(Boolean) }),
  "2.5.29.15": (value) => {
    const [, ...bytes] = content(value);
    const isOn = (_, bit) => bytes[bit >> 3] & (128 >> (bit % 8));
    return { uses: KEY_USE.filter(isOn) };
  },
  "2.5.29.37": (value) => {
    const ids = children(value).map(objectId);
    return { purposes: ids.map((id) => PURPOSES[id] || { en: id, es: id }) };
  },
  "2.5.29.19": (value) => {
    const [flag, depth] = children(value);
    return {
      isAuthority: flag?.tag === TRUE_OR_FALSE && content(flag)[0] !== 0,
      depth: depth && Number(`0x${toHex(content(depth))}`),
    };
  },
};

function readExtensions(node) {
  const found = {};
  for (const item of children(node)) {
    const parts = children(item);
    const value = inside(parts.at(-1));
    Object.assign(found, READ_EXTENSION[objectId(parts[0])]?.(value));
  }
  return found;
}

const TEXT = {
  en: {
    none: "(empty)",
    valid: (days) => `Valid: ${days} days left`,
    last: "Valid: less than a day left",
    expired: "Expired",
    early: "Not valid yet",
    from: "From",
    to: "Until",
    yes: "Yes",
    below: (depth) => `, with at most ${depth} below it`,
    self: "The subject is also the issuer, as in a self-signed certificate.",
    ordered: "Each certificate names the next one as its issuer.",
    broken: (number) =>
      `Certificate ${number} is not issued by the one after it: check the order or whether one is missing.`,
    note: "This reads what the certificate says. It does not check its signature or whether anyone trusts it.",
  },
  es: {
    none: "(vacío)",
    valid: (days) => `Válido: quedan ${days} días`,
    last: "Válido: queda menos de un día",
    expired: "Caducado",
    early: "Aún no es válido",
    from: "Desde",
    to: "Hasta",
    yes: "Sí",
    below: (depth) => `, con ${depth} como mucho por debajo`,
    self: "El titular es también el emisor, como en un certificado autofirmado.",
    ordered: "Cada certificado indica el siguiente como su emisor.",
    broken: (number) => `El certificado ${number} no lo emitió el siguiente: revisa el orden o si falta alguno.`,
    note: "Esto lee lo que dice el certificado. No comprueba su firma ni si alguien confía en él.",
  },
};

async function fingerprint(bytes, hash) {
  return withColons(await digest(hash, bytes));
}

function readRequest([, subject, key, attributes]) {
  // The names of a request travel in an attribute.
  const isExtensions = (item) => objectId(inside(item)) === REQUESTED_EXTENSIONS;
  const wanted = attributes && children(attributes).find(isExtensions);
  return { subject, key, extensions: wanted && inside(children(wanted)[1]) };
}

function readCertificate(parts) {
  const [serial, , issuer, dates, subject, key] = parts[0].tag === VERSION ? parts.slice(1) : parts;
  const extensions = parts.find((part) => part.tag === EXTENSIONS);
  return { subject, key, serial, issuer, dates, extensions: extensions && inside(extensions) };
}

function describeDates(node, words) {
  const [from, to] = children(node).map(date);
  const now = Date.now();
  const days = Math.floor((to - now) / DAY);
  let state = days ? words.valid(days) : words.last;
  if (now < from) state = words.early;
  if (now > to) state = words.expired;
  return `${state}\n${words.from}: ${from.toISOString()}\n${words.to}: ${to.toISOString()}`;
}

// Returns { results, issuer, subject }, the last two to see whether each certificate comes from the next one.
async function describe(bytes, type, lang) {
  const words = TEXT[lang];
  const whole = read(bytes);
  if (whole.end !== bytes.length) throw broken();
  const [body, signature] = children(whole);
  const isRequest = type.includes("REQUEST");
  const parts = children(body);
  const { subject, key, serial, issuer, dates, extensions } = isRequest ? readRequest(parts) : readCertificate(parts);
  const writeName = (node) => readName(node).join("\n") || words.none;
  const subjectId = toHex(content(subject));
  const issuerId = issuer && toHex(content(issuer));

  const results = [];
  const show = (en, es, value) => results.push({ label: { en, es }, value });
  show("Subject", "Titular", writeName(subject));
  if (dates) show("Validity (UTC)", "Validez (UTC)", describeDates(dates, words));
  const { names, isAuthority, depth, uses, purposes } = extensions ? readExtensions(extensions) : {};
  if (names?.length) show("Valid for these names", "Válido para estos nombres", names.join("\n"));
  if (issuer) {
    const note = issuerId === subjectId ? `\n${words.self}` : "";
    show("Issuer", "Emisor", writeName(issuer) + note);
  }
  if (isAuthority) {
    const below = depth === undefined ? "" : words.below(depth);
    show("Can issue certificates", "Puede emitir certificados", words.yes + below);
  }
  show("Public key", "Clave pública", publicKey(key));
  if (uses || purposes) {
    const all = [...(uses || []), ...(purposes || [])].map((use) => use[lang]);
    show("Uses", "Usos", all.join("\n") || words.none);
  }
  show("Signature", "Firma", algorithm(signature));
  if (serial) show("Serial number", "Número de serie", withColons(content(serial)));
  show("SHA-256 fingerprint", "Huella SHA-256", await fingerprint(bytes, "SHA-256"));
  if (!isRequest) show("SHA-1 fingerprint", "Huella SHA-1", await fingerprint(bytes, "SHA-1"));
  return { results, issuer: issuerId, subject: subjectId };
}

// The certificates and requests of a text, as a list of { type, body }.
function findBlocks(text) {
  const blocks = text
    .split("-----BEGIN ")
    .slice(1)
    .map((block) => block.match(/^([A-Z0-9 ]+)-----([^-]*)-----END /))
    .filter((match) => match && KNOWN_TYPE.test(match[1]))
    .map(([, type, body]) => ({ type, body }));
  if (blocks.length) return blocks;
  if (/PRIVATE KEY-----/.test(text)) {
    throw fail(
      "This is a private key, not a certificate. Never share it.",
      "Esto es una clave privada, no un certificado. No la compartas nunca.",
    );
  }
  // Some panels show the Base64 without its first and last lines.
  if (/^\s*MI[\w+/=\s]+$/.test(text)) return [{ type: "CERTIFICATE", body: text }];
  throw fail(
    "Paste a certificate that starts with -----BEGIN CERTIFICATE-----",
    "Pega un certificado que empiece por -----BEGIN CERTIFICATE-----",
  );
}

async function readBlock({ type, body }, lang) {
  // A missing piece shows up as undefined deep inside, which means the same: it is damaged.
  try {
    const bytes = fromBase64(body);
    // OpenSSL adds its own trust settings after a TRUSTED CERTIFICATE. They are not part of it.
    return await describe(type.startsWith("TRUSTED") ? bytes.subarray(0, read(bytes).end) : bytes, type, lang);
  } catch (error) {
    throw error.text ? error : broken();
  }
}

// An invented one.
const EXAMPLE = [
  "-----BEGIN CERTIFICATE-----",
  "MIIC/TCCAqOgAwIBAgIJAKGyw9Tl9gcYMAoGCCqGSM49BAMDMD0xCzAJBgNVBAYT",
  "AkVTMRcwFQYDVQQKDA5QcnVlYmEgw5FhbmTDujEVMBMGA1UEAwwMRXhhbXBsZSBS",
  "b290MCAXDTI2MTIyNTIwNTYyN1oYDzIwNzYxMjEyMjA1NjI3WjAWMRQwEgYDVQQD",
  "DAtleGFtcGxlLmNvbTCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBALzv",
  "sLpRgTFjBRjChYr3utlRbiW3EPf1tqGkCNG2Wz1KmUDnNY9LL3mxV00GRjAbwFmJ",
  "X4JdjXdGR6Cfp6Q5MkpgyE2AthTWjhMplFVXePg3l0vZ78xjIdhWIdBvAz26FHrL",
  "AcDRvQhSmXBw8Mdq7N5vlary9xOaexgNoUqsSGATB0w2DMwhfZrCnWPmJG/Zl09o",
  "3o462dhdvs+pN14mRl6CGPB8jLUhy4NmVI5aPEXj0fLzgR+2AM/PPWXdBLQFKNy8",
  "JE4fZSzY4RmakuPESzUWzaUURnTe8huulIpZpT5RNAXyS3X+DUO6zHI03Q3O3eQV",
  "pbAc1ceNVdE8L5UpTR0CAwEAAaOB5TCB4jBjBgNVHREEXDBaggtleGFtcGxlLmNv",
  "bYINKi5leGFtcGxlLmNvbYcEwAACAYcQIAENuAAAAAAAAAAAAAAAAYENYUBleGFt",
  "cGxlLmNvbYYVaHR0cHM6Ly9leGFtcGxlLmNvbS94MA4GA1UdDwEB/wQEAwIFoDAd",
  "BgNVHSUEFjAUBggrBgEFBQcDAQYIKwYBBQUHAwIwDAYDVR0TAQH/BAIwADAdBgNV",
  "HQ4EFgQUf8BiSrV33Xm0iHgi58TnVbNubJswHwYDVR0jBBgwFoAUKoo2sI9AASki",
  "LUvGjjvjcARKfiwwCgYIKoZIzj0EAwMDSAAwRQIgX9s7XqbdHDwf1osrS19U6MoZ",
  "YN1oUKmMhd43gBA6hpYCIQD93mMn9JAbERO2Uqj5Ng2Xzkmz6gWmtsfa0EwtZnFS",
  "gQ==",
  "-----END CERTIFICATE-----",
].join("\n");

export default {
  name: { en: "Certificate reader", es: "Leer certificados" },
  about: {
    en: "Names, dates, key and fingerprints of PEM certificates and requests (CSR)",
    es: "Nombres, fechas, clave y huellas de certificados PEM y solicitudes (CSR)",
  },
  category: "security",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "PEM certificate", es: "Certificado PEM" },
      example: EXAMPLE,
    },
  ],

  async run({ text }, lang) {
    if (text.length > LIMIT) {
      throw fail("That is too long for a certificate.", "Es demasiado largo para ser un certificado.");
    }
    const blocks = findBlocks(plainPem(text));
    if (blocks.length > MOST) {
      throw fail(`Paste at most ${MOST} certificates.`, `Pega como mucho ${MOST} certificados.`);
    }
    const found = [];
    for (const block of blocks) found.push(await readBlock(block, lang));
    const words = TEXT[lang];
    const note = { label: { en: "Keep in mind", es: "Ten en cuenta" }, value: words.note };
    if (found.length === 1) return [...found[0].results, note];

    const gap = found.findIndex((item, i) => i < found.length - 1 && item.issuer !== found[i + 1].subject);
    const chain = {
      label: { en: "Chain", es: "Cadena" },
      value: gap < 0 ? words.ordered : words.broken(gap + 1),
    };
    const numbered = found.flatMap(({ results }, i) =>
      results.map(({ label, value }) => ({
        label: { en: `${i + 1}. ${label.en}`, es: `${i + 1}. ${label.es}` },
        value,
      })),
    );
    return [chain, note, ...numbered];
  },
};
