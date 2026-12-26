// Writes keys as OpenSSH does. https://github.com/openssh/openssh-portable/blob/master/PROTOCOL.key
import { digest, fromBase64, toBase64, utf8 } from "./bytes.js";
import { writeArmor } from "./key-formats.js";

const CURVES = { "P-256": "nistp256", "P-384": "nistp384" };
const START = utf8("openssh-key-v1\0");
const BLOCK = 8; // The private part is filled up to a multiple of this.
const LINE = 70;
const UNCOMPRESSED = 4; // Goes before a point that has its two coordinates.

function join(parts) {
  const bytes = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

function writeCount(number) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, number);
  return bytes;
}

// The length goes before the content.
function field(content) {
  const bytes = typeof content === "string" ? utf8(content) : content;
  return join([writeCount(bytes.length), bytes]);
}

// A number without zeros in front, unless its first bit would make it negative.
function numberField(text) {
  const bytes = fromBase64(text);
  const digits = bytes.subarray(bytes.findIndex((byte) => byte));
  return field(digits[0] > 127 ? join([Uint8Array.of(0), digits]) : digits);
}

function typeOf({ kty, crv }) {
  if (kty === "RSA") return "ssh-rsa";
  return kty === "OKP" ? "ssh-ed25519" : `ecdsa-sha2-${CURVES[crv]}`;
}

const pointOf = ({ x, y }) => join([Uint8Array.of(UNCOMPRESSED), fromBase64(x), fromBase64(y)]);

function writePublicPart(jwk) {
  const type = field(typeOf(jwk));
  if (jwk.kty === "RSA") return join([type, numberField(jwk.e), numberField(jwk.n)]);
  if (jwk.kty === "OKP") return join([type, field(fromBase64(jwk.x))]);
  return join([type, field(CURVES[jwk.crv]), field(pointOf(jwk))]);
}

function writePrivatePart(jwk) {
  if (jwk.kty === "RSA") {
    const numbers = [jwk.n, jwk.e, jwk.d, jwk.qi, jwk.p, jwk.q];
    return join([field(typeOf(jwk)), ...numbers.map(numberField)]);
  }
  if (jwk.kty === "EC") return join([writePublicPart(jwk), numberField(jwk.d)]);
  return join([writePublicPart(jwk), field(join([fromBase64(jwk.d), fromBase64(jwk.x)]))]);
}

export const writePublicKey = (jwk, comment) =>
  `${typeOf(jwk)} ${toBase64(writePublicPart(jwk))}${comment ? ` ${comment}` : ""}`;

// Without a passphrase.
export function writePrivateKey(jwk, comment) {
  // The same number twice, which tells a wrong passphrase in the files that have one.
  const check = crypto.getRandomValues(new Uint8Array(4));
  const content = join([check, check, writePrivatePart(jwk), field(comment)]);
  const filling = Uint8Array.from({ length: -content.length & (BLOCK - 1) }, (_, i) => i + 1);
  const keys = [writeCount(1), field(writePublicPart(jwk)), field(join([content, filling]))];
  const file = join([START, field("none"), field("none"), field(""), ...keys]);
  return `${writeArmor("OPENSSH PRIVATE KEY", file, LINE)}\n`;
}

export async function fingerprint(jwk) {
  return `SHA256:${toBase64(await digest("SHA-256", writePublicPart(jwk))).replace(/=+$/, "")}`;
}
