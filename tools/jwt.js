import { fail } from "./fail.js";

const decode = (part) => {
  if (!/^[\w-]+$/.test(part)) throw new Error("not base64url");
  const bytes = Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (data === null || typeof data !== "object" || Array.isArray(data)) throw new Error("not an object");
  return data;
};
const TEXT = {
  en: { iat: "Issued", nbf: "Valid from", exp: "Expires", expired: "expired", future: "in the future", unverified: "Not verified. Anyone can write a token with these claims: check the signature on your server before trusting it.", unsigned: "This token is not signed. Do not trust it." },
  es: { iat: "Emitido", nbf: "Válido desde", exp: "Caduca", expired: "caducado", future: "en el futuro", unverified: "Sin verificar. Cualquiera puede escribir un token con estos datos: comprueba la firma en tu servidor antes de fiarte.", unsigned: "Este token no está firmado. No te fíes de él." },
};

export default {
  name: { en: "JWT decoder", es: "Descodificar JWT" },
  about: { en: "Read the header, claims and dates of a JSON Web Token", es: "Lee la cabecera, los datos y las fechas de un JSON Web Token" },
  category: "security",
  fields: [{ id: "text", type: "textarea", label: { en: "Token", es: "Token" }, example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c" }],
  run({ text }, lang) {
    const parts = text.trim().replace(/^Bearer\s+/i, "").replace(/\s/g, "").split(".");
    if (parts.length === 5) throw fail("This token is encrypted (JWE). It cannot be read without its key.", "Este token está cifrado (JWE). No se puede leer sin su clave.");
    if (parts.length !== 3) throw fail("A JWT has three parts separated by dots.", "Un JWT tiene tres partes separadas por puntos.");
    const [header, payload] = parts.slice(0, 2).map((part, i) => {
      try { return decode(part); } catch { throw i ? fail("The second part (claims) is not valid.", "La segunda parte (los datos) no es válida.") : fail("The first part (header) is not valid.", "La primera parte (la cabecera) no es válida."); }
    });
    const t = TEXT[lang], now = Date.now(), dates = [];
    for (const claim of ["iat", "nbf", "exp"]) {
      const date = new Date(typeof payload[claim] === "number" ? payload[claim] * 1000 : NaN);
      if (Number.isNaN(date.getTime())) continue;
      const past = date.getTime() <= now;
      dates.push(`${t[claim]}: ${date.toISOString()}${claim === "exp" ? (past ? ` (${t.expired})` : "") : past ? "" : ` (${t.future})`}`);
    }
    return [
      { label: { en: "Header", es: "Cabecera" }, value: JSON.stringify(header, null, 2) },
      { label: { en: "Claims", es: "Datos" }, value: JSON.stringify(payload, null, 2) },
      ...(dates.length ? [{ label: { en: "Dates (UTC)", es: "Fechas (UTC)" }, value: dates.join("\n") }] : []),
      { label: { en: "Signature", es: "Firma" }, value: header.alg === "none" || parts[2] === "" ? t.unsigned : t.unverified },
    ];
  },
};
