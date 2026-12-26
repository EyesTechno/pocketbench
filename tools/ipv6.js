import { fail } from "./fail.js";

const SIZE = 128;
const ALL = 2n ** 128n - 1n;

const wrong = () =>
  fail(
    "Type an IPv6 address such as 2001:db8::1 or 2001:db8::/32.",
    "Escribe una dirección IPv6 como 2001:db8::1 o 2001:db8::/32.",
  );

// Writes an IPv4 address as the last two groups of an IPv6 one: 192.0.2.1 is c000:201.
function toGroups(ip) {
  const parts = ip.split(".");
  if (!parts.every((part) => /^(0|[1-9]\d*)$/.test(part) && part <= 255)) throw wrong();
  const [first, second, third, fourth] = parts.map(Number);
  return `${(first * 256 + second).toString(16)}:${(third * 256 + fourth).toString(16)}`;
}

export function parse(text) {
  const plain = text.replace(/:(\d{1,3}(?:\.\d{1,3}){3})$/, (_, ip) => `:${toGroups(ip)}`);
  const halves = plain.split("::").map((half) => (half ? half.split(":") : []));
  const [before, after = [], ...more] = halves;
  const isShort = halves.length > 1;
  const missing = 8 - before.length - after.length;
  const isComplete = isShort ? missing >= 1 : missing === 0;
  if (more.length || !isComplete) throw wrong();
  const groups = [...before, ...Array(missing).fill("0"), ...after];
  if (!groups.every((group) => /^[\da-f]{1,4}$/i.test(group))) throw wrong();
  return BigInt(`0x${groups.map((group) => group.padStart(4, "0")).join("")}`);
}

const groupsOf = (number) => number.toString(16).padStart(32, "0").match(/.{4}/g);

// Where the first of the longest runs of two or more zero groups is.
function findZeros(groups) {
  let longest = { at: -1, length: 1 };
  for (let at = 0; at < groups.length; at++) {
    let length = 0;
    while (groups[at + length] === "0") length++;
    if (length > longest.length) longest = { at, length };
  }
  return longest;
}

// The recommended short form (RFC 5952), with "::" in the place of those zeros.
export function compress(number) {
  if (number >> 32n === 0xffffn) {
    const parts = [24n, 16n, 8n, 0n].map((shift) => (number >> shift) & 255n);
    return `::ffff:${parts.join(".")}`;
  }
  const groups = groupsOf(number).map((group) => group.replace(/^0{1,3}/, ""));
  const { at, length } = findZeros(groups);
  if (at < 0) return groups.join(":");
  return `${groups.slice(0, at).join(":")}::${groups.slice(at + length).join(":")}`;
}

const PUBLIC = { en: "Public", es: "Pública" };
const RESERVED = { en: "Reserved, or more than one kind", es: "Reservada, o de más de un tipo" };
const MIXED = { en: "More than one kind", es: "De más de un tipo" };

// The first one that matches wins, so the small ranges go before the large ones that have them inside.
const KINDS = [
  { base: "::1", size: 128, en: "This computer (loopback)", es: "Este equipo (loopback)" },
  { base: "::", size: 128, en: "Unspecified", es: "Sin especificar" },
  { base: "::ffff:0:0", size: 96, en: "IPv4 address inside IPv6", es: "Dirección IPv4 dentro de IPv6" },
  { base: "64:ff9b::", size: 96, en: "Translation from IPv4 (NAT64)", es: "Traducción desde IPv4 (NAT64)" },
  { base: "2001:db8::", size: 32, en: "Documentation", es: "Documentación" },
  { base: "3fff::", size: 20, en: "Documentation", es: "Documentación" },
  { base: "2001::", size: 32, en: "Teredo tunnel", es: "Túnel Teredo" },
  { base: "2001:2::", size: 48, en: "Network tests", es: "Pruebas de red" },
  // The rest of 2001::/23 is for protocols, except for these.
  ...[
    { base: "2001:1::1", size: 128 },
    { base: "2001:1::2", size: 128 },
    { base: "2001:1::3", size: 128 },
    { base: "2001:3::", size: 32 },
    { base: "2001:4:112::", size: 48 },
    { base: "2001:20::", size: 28 },
    { base: "2001:30::", size: 28 },
  ].map((range) => ({ ...range, ...PUBLIC })),
  { base: "2001::", size: 23, en: "Reserved for protocols", es: "Reservada para protocolos" },
  { base: "2002::", size: 16, en: "6to4 tunnel", es: "Túnel 6to4" },
  { base: "2000::", size: 3, ...PUBLIC },
  { base: "fc00::", size: 7, en: "Private (unique local)", es: "Privada (local única)" },
  { base: "fe80::", size: 10, en: "Link-local", es: "De enlace local" },
  { base: "ff00::", size: 8, en: "Multicast", es: "Multicast" },
];

// The kind of a network, from its first and last address.
function findKind(first, last, size) {
  const kind = KINDS.find((one) => {
    const rest = BigInt(SIZE - one.size);
    return size >= one.size && first >> rest === parse(one.base) >> rest;
  });
  if (kind?.en !== PUBLIC.en) return kind || RESERVED;
  const hasOthers = KINDS.some(({ base, en }) => en !== PUBLIC.en && parse(base) >= first && parse(base) <= last);
  return hasOthers ? MIXED : PUBLIC;
}

// Brackets come from URLs, and a zone such as %eth0 names a network card of this computer.
const cleanAddress = (text) =>
  text
    .trim()
    .replace(/^\[(.*)\]$/, "$1")
    .replace(/%.+$/, "");

const wrongKind = () =>
  fail(
    "This is an IPv4 address. Open it with IPv4 networks (CIDR).",
    "Esta dirección es IPv4. Ábrela con Redes IPv4 (CIDR).",
  );

export default {
  name: { en: "IPv6 addresses and networks", es: "Direcciones y redes IPv6" },
  about: {
    en: "Shorten or expand an IPv6 address, and see the range of its network",
    es: "Acorta o expande una dirección IPv6 y mira el rango de su red",
  },
  category: "web",
  fields: [
    {
      id: "text",
      type: "text",
      label: {
        en: "IPv6 address, with or without prefix",
        es: "Dirección IPv6, con o sin prefijo",
      },
      example: "2001:0db8:0000:0000:0000:ff00:0042:8329/64",
    },
  ],

  run({ text }, lang) {
    if (/^\d+(?:\.\d+){3}(?:\/|$)/.test(text.trim())) throw wrongKind();
    const [ip, bits, ...rest] = text.trim().split("/");
    if (rest.length) throw wrong();
    const address = parse(cleanAddress(ip));
    const hasPrefix = bits !== undefined;
    if (hasPrefix && !(/^\d{1,3}$/.test(bits.trim()) && Number(bits) <= SIZE)) {
      throw fail("The prefix goes from /0 to /128.", "El prefijo va de /0 a /128.");
    }
    const size = hasPrefix ? Number(bits) : SIZE;
    const host = 2n ** BigInt(SIZE - size) - 1n;
    const first = address & (ALL ^ host);
    const last = address | host;
    const groups = groupsOf(address);
    const results = [
      { label: { en: "Short form", es: "Forma corta" }, value: compress(address) },
      { label: { en: "Full form", es: "Forma completa" }, value: groups.join(":") },
    ];
    if (hasPrefix) {
      // A power is easier to read than a long number.
      const power = size < 118 ? ` (2^${SIZE - size})` : "";
      results.push(
        { label: { en: "Network", es: "Red" }, value: `${compress(first)}/${size}` },
        { label: { en: "Range", es: "Rango" }, value: `${compress(first)} - ${compress(last)}` },
        { label: { en: "Total addresses", es: "Direcciones en total" }, value: `${host + 1n}${power}` },
      );
    }
    results.push(
      { label: { en: "Kind", es: "Tipo" }, value: findKind(first, last, size)[lang] },
      {
        label: { en: "Name for reverse DNS", es: "Nombre para DNS inverso" },
        value: `${[...groups.join("")].reverse().join(".")}.ip6.arpa`,
      },
    );
    return results;
  },
};
