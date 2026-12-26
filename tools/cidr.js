import { fail } from "./fail.js";

const wrong = () => fail("Type an address such as 192.168.1.0/24.", "Escribe una dirección como 192.168.1.0/24.");
const wrongKind = () =>
  fail(
    "This is an IPv6 address. Open it with IPv6 addresses and networks.",
    "Esta dirección es IPv6. Ábrela con Direcciones y redes IPv6.",
  );

export const show = (number) => [24, 16, 8, 0].map((shift) => (number >>> shift) & 255).join(".");
const mask = (bits) => (bits ? (-1 << (32 - bits)) >>> 0 : 0);

export function address(text) {
  if (/^[\da-f:.]*:[\da-f:.]*:[\da-f:.]*$/i.test(text)) throw wrongKind();
  const parts = text.split(".");
  // Some programs read 010 as 8, so numbers with leading zeros are not accepted.
  if (parts.length !== 4 || !parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && part <= 255)) throw wrong();
  return parts.reduce((number, part) => number * 256 + Number(part), 0);
}

function prefix(text) {
  if (/^\d{1,2}$/.test(text) && Number(text) <= 32) return Number(text);
  if (!text.includes(".")) throw fail("The prefix goes from /0 to /32.", "El prefijo va de /0 a /32.");
  const value = address(text);
  const bits = Math.clz32(~value);
  if (value !== mask(bits)) throw fail("This is not a valid mask.", "Esta máscara no es válida.");
  return bits;
}

const KINDS = [
  { range: "0.0.0.0/8", en: "This network", es: "Esta red" },
  { range: "10.0.0.0/8", en: "Private", es: "Privada" },
  { range: "100.64.0.0/10", en: "Shared by a provider (CGNAT)", es: "Compartida por un proveedor (CGNAT)" },
  { range: "127.0.0.0/8", en: "This computer (loopback)", es: "Este equipo (loopback)" },
  { range: "169.254.0.0/16", en: "Link-local", es: "De enlace local" },
  { range: "172.16.0.0/12", en: "Private", es: "Privada" },
  { range: "192.0.0.9/32", en: "Public", es: "Pública" },
  { range: "192.0.0.10/32", en: "Public", es: "Pública" },
  { range: "192.0.0.0/24", en: "Reserved for protocols", es: "Reservada para protocolos" },
  { range: "192.0.2.0/24", en: "Documentation", es: "Documentación" },
  { range: "192.168.0.0/16", en: "Private", es: "Privada" },
  { range: "198.18.0.0/15", en: "Network tests", es: "Pruebas de red" },
  { range: "198.51.100.0/24", en: "Documentation", es: "Documentación" },
  { range: "203.0.113.0/24", en: "Documentation", es: "Documentación" },
  { range: "224.0.0.0/4", en: "Multicast", es: "Multicast" },
  { range: "240.0.0.0/4", en: "Reserved", es: "Reservada" },
];

const PUBLIC = { en: "Public", es: "Pública" };
const MIXED = { en: "More than one kind", es: "De más de un tipo" };
const MOST_SHOWN = 256;

const TEXT = {
  en: {
    yes: "Yes, it is in this network.",
    no: "No, it is not in this network.",
    more: (count) => `… and ${count} more`,
  },
  es: {
    yes: "Sí, está en esta red.",
    no: "No, no está en esta red.",
    more: (count) => `… y ${count} más`,
  },
};

// The name of the kind of the addresses between two of them.
function findKind(first, last) {
  const ranges = KINDS.map(({ range, en, es }) => {
    const [base, bits] = range.split("/");
    const start = address(base);
    return { start, end: start + 2 ** (32 - bits) - 1, name: { en, es } };
  });
  const whole = ranges.find(({ start, end }) => first >= start && last <= end);
  if (whole) return whole.name;
  return ranges.some(({ start, end }) => first <= end && last >= start) ? MIXED : PUBLIC;
}

// The networks that a network has when each one gets a longer prefix.
function divide(first, size, text, words) {
  const wanted = prefix(text.replace(/^\//, ""));
  if (wanted < size) {
    throw fail(
      `To split a /${size}, choose a prefix from /${size} to /32.`,
      `Para dividir una /${size}, elige un prefijo de /${size} a /32.`,
    );
  }
  const total = 2 ** (wanted - size);
  const length = Math.min(total, MOST_SHOWN);
  const networks = Array.from({ length }, (_, i) => `${show(first + i * 2 ** (32 - wanted))}/${wanted}`);
  if (total > length) networks.push(words.more(total - length));
  return { label: { en: `Networks (${total})`, es: `Redes (${total})` }, value: networks.join("\n") };
}

export default {
  name: { en: "IPv4 networks (CIDR)", es: "Redes IPv4 (CIDR)" },
  about: {
    en: "Mask, range and size of an IPv4 network, and how to split it",
    es: "Máscara, rango y tamaño de una red IPv4, y cómo dividirla",
  },
  category: "web",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Address and prefix or mask", es: "Dirección y prefijo o máscara" },
      example: "192.168.1.130/26",
    },
    {
      id: "inside",
      type: "text",
      label: {
        en: "Is this address inside? (optional)",
        es: "¿Está dentro esta dirección? (opcional)",
      },
    },
    {
      id: "split",
      type: "text",
      label: {
        en: "Split into networks of this prefix (optional)",
        es: "Dividir en redes de este prefijo (opcional)",
      },
    },
  ],

  run({ text, inside, split }, lang) {
    const words = TEXT[lang];
    const [ip, bits = "32", ...rest] = text.trim().split(/\s*\/\s*|\s+/);
    if (rest.length) throw wrong();
    const given = address(ip);
    const size = prefix(bits);
    const first = (given & mask(size)) >>> 0;
    const count = 2 ** (32 - size);
    const last = first + count - 1;
    // Networks of one or two addresses have no broadcast address (RFC 3021).
    const hasBroadcast = size <= 30;
    const usable = hasBroadcast ? { first: first + 1, last: last - 1 } : { first, last };
    const usableCount = usable.last - usable.first + 1;
    const results = [
      { label: { en: "Network", es: "Red" }, value: `${show(first)}/${size}` },
      { label: { en: "Mask", es: "Máscara" }, value: show(mask(size)) },
      { label: { en: "Wildcard", es: "Máscara inversa" }, value: show(~mask(size) >>> 0) },
      {
        label: { en: `Usable addresses (${usableCount})`, es: `Direcciones útiles (${usableCount})` },
        value: `${show(usable.first)} - ${show(usable.last)}`,
      },
    ];
    if (inside.trim()) {
      const other = address(inside.trim());
      results.unshift({
        label: { en: "Is it inside?", es: "¿Está dentro?" },
        value: other >= first && other <= last ? words.yes : words.no,
      });
    }
    if (hasBroadcast) results.push({ label: { en: "Broadcast", es: "Difusión (broadcast)" }, value: show(last) });
    results.push(
      { label: { en: "Total addresses", es: "Direcciones en total" }, value: String(count) },
      { label: { en: "Kind", es: "Tipo" }, value: findKind(first, last)[lang] },
    );
    if (split.trim()) results.push(divide(first, size, split.trim(), words));
    return results;
  },
};
