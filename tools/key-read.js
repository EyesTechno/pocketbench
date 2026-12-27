// Reads a key in PEM, and gives it in one of the two formats that browsers understand: SPKI for a public key and PKCS #8
// for a private one. The older formats have the same numbers inside.
import { fromBase64 } from "./bytes.js";
import {
  BITS,
  BYTES,
  INTEGER,
  LIST,
  NOTHING,
  OBJECT_ID,
  children,
  content,
  read,
  whole,
  withoutVersion,
  write,
} from "./der.js";
import { fail } from "./fail.js";
import { plainPem } from "./pem.js";

const RSA_ID = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 1, 1, 1]; // 1.2.840.113549.1.1.1
const CURVE_ID = [0x2a, 0x86, 0x48, 0xce, 0x3d, 2, 1]; // 1.2.840.10045.2.1
const RSA = write(LIST, write(OBJECT_ID, RSA_ID), write(NOTHING));

// The tags of the optional parts of an elliptic curve key.
const CURVE = 0xa0;
const POINT = 0xa1;

const wrapPublic = (algorithm, key) => write(LIST, algorithm, write(BITS, [0], key));
const wrapPrivate = (algorithm, key) => write(LIST, write(INTEGER, [0]), algorithm, write(BYTES, key));

// https://www.rfc-editor.org/rfc/rfc5915#section-3
function wrapCurveKey(bytes) {
  const [version, number, ...others] = children(read(bytes));
  const curve = others.find(({ tag }) => tag === CURVE);
  // Here the curve goes outside, and OpenSSL does not repeat it inside.
  const parts = [version, number, ...others.filter(({ tag }) => tag === POINT)];
  return wrapPrivate(write(LIST, write(OBJECT_ID, CURVE_ID), content(curve)), write(LIST, ...parts.map(whole)));
}

function readCertifiedKey(bytes) {
  const [body] = children(read(bytes));
  const [, , , , , key] = withoutVersion(children(body)); // After the number, signature, issuer, dates and subject.
  return whole(key);
}

const same = (bytes) => bytes;
const FORMATS = {
  "PUBLIC KEY": same,
  "PRIVATE KEY": same,
  "RSA PUBLIC KEY": (bytes) => wrapPublic(RSA, bytes),
  "RSA PRIVATE KEY": (bytes) => wrapPrivate(RSA, bytes),
  "EC PRIVATE KEY": wrapCurveKey,
  CERTIFICATE: readCertifiedKey,
};

function explainOther(type) {
  if (type === "OPENSSH PRIVATE KEY") {
    return fail(
      "The format of OpenSSH cannot be read here. If it is RSA or ECDSA, convert a copy of the file with " +
        "ssh-keygen -p -m PKCS8 -f copy.",
      "El formato de OpenSSH no se puede leer aquí. Si es RSA o ECDSA, convierte una copia del archivo con " +
        "ssh-keygen -p -m PKCS8 -f copia.",
    );
  }
  return fail(`“${type}” is not a key that can be read here.`, `«${type}» no es una clave que se pueda leer aquí.`);
}

// Returns whether the key is private, and its bytes. If there is no PEM, it returns null.
export function readPemKey(text) {
  const pem = plainPem(text);
  if (/-----BEGIN ENCRYPTED PRIVATE KEY|DEK-Info/.test(pem)) {
    throw fail(
      "This key has a password. Remove it first with openssl pkey.",
      "Esta clave tiene contraseña. Quítasela antes con openssl pkey.",
    );
  }
  const blocks = [...pem.matchAll(/-----BEGIN ([A-Z0-9 ]+)-----([^-]*)-----END /g)];
  // A file can also have the certificate of the key, or the name of its curve.
  const [, type, body] = blocks.find(([, name]) => name.endsWith("KEY")) ?? blocks[0] ?? [];
  if (!type) return null;
  if (!Object.hasOwn(FORMATS, type)) throw explainOther(type);
  try {
    return { isPrivate: type.endsWith("PRIVATE KEY"), bytes: FORMATS[type](fromBase64(body)) };
  } catch {
    throw fail("The key is damaged or incomplete.", "La clave está dañada o incompleta.");
  }
}
