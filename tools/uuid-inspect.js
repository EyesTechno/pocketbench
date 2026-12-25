import { fail } from "./fail.js";

const VERSIONS = {
  1: { en: "1: date and network card", es: "1: fecha y tarjeta de red" },
  2: { en: "2: DCE security", es: "2: seguridad DCE" },
  3: { en: "3: MD5 of a name", es: "3: MD5 de un nombre" },
  4: { en: "4: random", es: "4: aleatorio" },
  5: { en: "5: SHA-1 of a name", es: "5: SHA-1 de un nombre" },
  6: { en: "6: date first, then network card", es: "6: primero la fecha, luego la tarjeta de red" },
  7: { en: "7: date first, then random", es: "7: primero la fecha, luego aleatorio" },
  8: { en: "8: custom format", es: "8: formato propio" },
};
const TEXT = {
  en: { nil: "Nil: all zeros, means “no value”", max: "Max: all ones", unknown: "unknown", variant: "Not a standard UUID (RFC 9562): its variant is different" },
  es: { nil: "Nil: todo ceros, significa «sin valor»", max: "Max: todo unos", unknown: "desconocida", variant: "No es un UUID estándar (RFC 9562): su variante es distinta" },
};

// Versions 1 and 6 count steps of 100 nanoseconds since 15 October 1582.
const gregorian = (ticks) => {
  const steps = ticks - 0x01b21dd213814000n, fraction = ((steps % 10000000n) + 10000000n) % 10000000n;
  const seconds = Number((steps - fraction) / 10000000n);
  return new Date(seconds * 1000).toISOString().replace(".000Z", `.${String(fraction).padStart(7, "0")}Z`);
};

export default {
  name: { en: "UUID inspector", es: "Inspeccionar UUID" },
  about: { en: "See the version of a UUID and the date inside it", es: "Mira la versión de un UUID y la fecha que lleva dentro" },
  category: "security",
  fields: [{ id: "text", type: "text", label: { en: "UUID", es: "UUID" }, example: "017F22E2-79B0-7CC3-98C4-DC0C0C07398F" }],
  run({ text }, lang) {
    const t = TEXT[lang];
    const clean = text.trim().replace(/^urn:uuid:/i, "").replace(/^\{(.*)\}$/, "$1");
    if (!/^([\da-f]{32}|[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12})$/i.test(clean)) throw fail("A UUID has 32 digits from 0 to f, such as 017f22e2-79b0-7cc3-98c4-dc0c0c07398f.", "Un UUID tiene 32 dígitos de 0 a f, como 017f22e2-79b0-7cc3-98c4-dc0c0c07398f.");
    const hex = clean.replace(/-/g, "").toLowerCase(), version = hex[12];
    const standard = /[89ab]/.test(hex[16]);
    let kind, date, node;
    if (/^0+$/.test(hex)) kind = t.nil;
    else if (/^f+$/.test(hex)) kind = t.max;
    else if (!standard) kind = t.variant;
    else {
      kind = VERSIONS[version]?.[lang] || `${version}: ${t.unknown}`;
      if (version === "1") date = gregorian(BigInt(`0x${hex.slice(13, 16)}${hex.slice(8, 12)}${hex.slice(0, 8)}`));
      if (version === "6") date = gregorian(BigInt(`0x${hex.slice(0, 12)}${hex.slice(13, 16)}`));
      if (version === "7") date = new Date(parseInt(hex.slice(0, 12), 16)).toISOString();
      if (version === "1" || version === "6") node = hex.slice(20).match(/../g).join(":");
    }
    return [
      { label: { en: "Version", es: "Versión" }, value: kind },
      ...(date ? [{ label: { en: "Date (UTC)", es: "Fecha (UTC)" }, value: date }] : []),
      ...(node ? [{ label: { en: "Network card or random node", es: "Tarjeta de red o nodo aleatorio" }, value: node }] : []),
      { label: { en: "Standard form", es: "Forma estándar" }, value: hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-") },
      { label: { en: "Whole number", es: "Número entero" }, value: String(BigInt(`0x${hex}`)) },
    ];
  },
};
