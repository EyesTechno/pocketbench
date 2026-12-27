// Finds keys and certificates in PEM, also as other files carry them: with their line breaks written as \n in a JSON or
// a .env, or in Base64 in the files of Kubernetes.
import { fromBase64 } from "./bytes.js";

// "-----BEGIN" in Base64 and what follows, in one line or several. A name such as "client-key-data:" is not part of it.
const IN_BASE64 = /LS0tLS1CRUdJTi[\w+/]*(?:\s+[\w+/]+(?=[\s="']|$))*=*/g;

function decode(text) {
  try {
    return new TextDecoder().decode(fromBase64(text));
  } catch {
    return ""; // It was cut.
  }
}

// The same text with each PEM as OpenSSL writes it.
export function plainPem(text) {
  const encoded = text.includes("-----BEGIN ") ? null : text.match(IN_BASE64);
  const plain = encoded ? encoded.map(decode).join("\n") : text;
  return plain.replace(/(?:\\r)?\\n/g, "\n");
}
