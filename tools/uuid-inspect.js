import { fail } from "./fail.js";

const VERSIONS = {
  1: { en: "1: date and network card", es: "1: fecha y tarjeta de red" },
  2: { en: "2: DCE security", es: "2: seguridad DCE" },
  3: { en: "3: MD5 of a name", es: "3: MD5 de un nombre" },
  4: { en: "4: random", es: "4: aleatorio" },
  5: { en: "5: SHA-1 of a name", es: "5: SHA-1 de un nombre" },
  6: {
    en: "6: date first, then network card",
    es: "6: primero la fecha, luego la tarjeta de red",
  },
  7: { en: "7: date first, then random", es: "7: primero la fecha, luego aleatorio" },
  8: { en: "8: custom format", es: "8: formato propio" },
};

const TEXT = {
  en: {
    nil: "Nil: all zeros, means “no value”",
    max: "Max: all ones",
    unknown: "unknown",
    variant: "Not a standard UUID (RFC 9562): its variant is different",
  },
  es: {
    nil: "Nil: todo ceros, significa «sin valor»",
    max: "Max: todo unos",
    unknown: "desconocida",
    variant: "No es un UUID estándar (RFC 9562): su variante es distinta",
  },
};

// Versions 1 and 6 count steps of 100 nanoseconds since 15 October 1582.
function gregorianDate(ticks) {
  const steps = ticks - 0x01b21dd213814000n;
  const fraction = ((steps % 10000000n) + 10000000n) % 10000000n;
  const seconds = Number((steps - fraction) / 10000000n);
  return new Date(seconds * 1000).toISOString().replace(".000Z", `.${String(fraction).padStart(7, "0")}Z`);
}

// What each part of the digits means, for the UUIDs that say it.
function read(hex, words, lang) {
  if (/^0+$/.test(hex)) return { kind: words.nil };
  if (/^f+$/.test(hex)) return { kind: words.max };
  if (!/[89ab]/.test(hex[16])) return { kind: words.variant };
  const version = hex[12];
  const kind = VERSIONS[version]?.[lang] || `${version}: ${words.unknown}`;
  if (version === "7") return { kind, date: new Date(parseInt(hex.slice(0, 12), 16)).toISOString() };
  if (version !== "1" && version !== "6") return { kind };
  // Version 1 has the date with its last digits first.
  const isInOrder = version === "6";
  const ticks = isInOrder
    ? hex.slice(0, 12) + hex.slice(13, 16)
    : hex.slice(13, 16) + hex.slice(8, 12) + hex.slice(0, 8);
  const node = hex.slice(20).match(/../g).join(":");
  return { kind, date: gregorianDate(BigInt(`0x${ticks}`)), node };
}

export default {
  name: { en: "UUID inspector", es: "Inspeccionar UUID" },
  about: {
    en: "See the version of a UUID and the date inside it",
    es: "Mira la versión de un UUID y la fecha que lleva dentro",
  },
  category: "security",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "UUID", es: "UUID" },
      example: "017F22E2-79B0-7CC3-98C4-DC0C0C07398F",
    },
  ],

  run({ text }, lang) {
    const clean = text
      .trim()
      .replace(/^urn:uuid:/i, "")
      .replace(/^\{(.*)\}$/, "$1");
    if (!/^([\da-f]{32}|[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12})$/i.test(clean)) {
      throw fail(
        "A UUID has 32 digits from 0 to f, such as 017f22e2-79b0-7cc3-98c4-dc0c0c07398f.",
        "Un UUID tiene 32 dígitos de 0 a f, como 017f22e2-79b0-7cc3-98c4-dc0c0c07398f.",
      );
    }
    const hex = clean.replace(/-/g, "").toLowerCase();
    const { kind, date, node } = read(hex, TEXT[lang], lang);
    const results = [{ label: { en: "Version", es: "Versión" }, value: kind }];
    if (date) results.push({ label: { en: "Date (UTC)", es: "Fecha (UTC)" }, value: date });
    if (node) {
      results.push({
        label: { en: "Network card or random node", es: "Tarjeta de red o nodo aleatorio" },
        value: node,
      });
    }
    results.push(
      {
        label: { en: "Standard form", es: "Forma estándar" },
        value: hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-"),
      },
      { label: { en: "Whole number", es: "Número entero" }, value: String(BigInt(`0x${hex}`)) },
    );
    return results;
  },
};
