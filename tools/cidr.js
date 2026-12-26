import { fail } from "./fail.js";

const HELP = ["Type an address such as 192.168.1.0/24.", "Escribe una dirección como 192.168.1.0/24."];
export const show = (n) => [24, 16, 8, 0].map((shift) => (n >>> shift) & 255).join(".");
const mask = (bits) => (bits ? (-1 << (32 - bits)) >>> 0 : 0);

export function address(text) {
  const parts = text.split(".");
  // Some programs read 010 as 8, so numbers with leading zeros are not accepted.
  if (parts.length !== 4 || !parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && p <= 255)) throw fail(...HELP);
  return parts.reduce((n, p) => n * 256 + Number(p), 0);
}
function prefix(text) {
  if (/^\d{1,2}$/.test(text) && Number(text) <= 32) return Number(text);
  if (!text.includes(".")) throw fail("The prefix goes from /0 to /32.", "El prefijo va de /0 a /32.");
  const value = address(text), bits = Math.clz32(~value);
  if (value !== mask(bits)) throw fail("This is not a valid mask.", "Esta máscara no es válida.");
  return bits;
}

const KINDS = [
  ["0.0.0.0/8", "This network", "Esta red"], ["10.0.0.0/8", "Private", "Privada"], ["100.64.0.0/10", "Shared by a provider (CGNAT)", "Compartida por un proveedor (CGNAT)"], ["127.0.0.0/8", "This computer (loopback)", "Este equipo (loopback)"],
  ["169.254.0.0/16", "Link-local", "De enlace local"], ["172.16.0.0/12", "Private", "Privada"], ["192.0.0.9/32", "Public", "Pública"], ["192.0.0.10/32", "Public", "Pública"], ["192.0.0.0/24", "Reserved for protocols", "Reservada para protocolos"], ["192.0.2.0/24", "Documentation", "Documentación"], ["192.168.0.0/16", "Private", "Privada"], ["198.18.0.0/15", "Network tests", "Pruebas de red"],
  ["198.51.100.0/24", "Documentation", "Documentación"], ["203.0.113.0/24", "Documentation", "Documentación"], ["224.0.0.0/4", "Multicast", "Multicast"], ["240.0.0.0/4", "Reserved", "Reservada"],
];
const TEXT = {
  en: { public: "Public", mixed: "More than one kind", yes: "Yes, it is in this network.", no: "No, it is not in this network.", more: (n) => `… and ${n} more` },
  es: { public: "Pública", mixed: "De más de un tipo", yes: "Sí, está en esta red.", no: "No, no está en esta red.", more: (n) => `… y ${n} más` },
};
function kind(first, last, lang) {
  const ranges = KINDS.map(([range, en, es]) => { const [base, bits] = range.split("/"), start = address(base); return { start, end: start + 2 ** (32 - bits) - 1, en, es }; });
  const whole = ranges.find(({ start, end }) => first >= start && last <= end);
  return whole ? whole[lang] : TEXT[lang][ranges.some(({ start, end }) => first <= end && last >= start) ? "mixed" : "public"];
}

export default {
  name: { en: "IPv4 networks (CIDR)", es: "Redes IPv4 (CIDR)" },
  about: { en: "Mask, range and size of an IPv4 network, and how to split it", es: "Máscara, rango y tamaño de una red IPv4, y cómo dividirla" },
  category: "web",
  fields: [
    { id: "text", type: "text", label: { en: "Address and prefix or mask", es: "Dirección y prefijo o máscara" }, example: "192.168.1.130/26" },
    { id: "inside", type: "text", label: { en: "Is this address inside? (optional)", es: "¿Está dentro esta dirección? (opcional)" } },
    { id: "split", type: "text", label: { en: "Split into networks of this prefix (optional)", es: "Dividir en redes de este prefijo (opcional)" } },
  ],
  run({ text, inside, split }, lang) {
    const t = TEXT[lang], [ip, bits = "32", ...rest] = text.trim().split(/\s*\/\s*|\s+/);
    if (rest.length) throw fail(...HELP);
    const given = address(ip), size = prefix(bits), first = (given & mask(size)) >>> 0, count = 2 ** (32 - size), last = first + count - 1;
    // Networks of one or two addresses have no broadcast address (RFC 3021).
    const small = size > 30, usable = small ? count : count - 2;
    const results = [];
    if (inside.trim()) {
      const other = address(inside.trim());
      results.push({ label: { en: "Is it inside?", es: "¿Está dentro?" }, value: other >= first && other <= last ? t.yes : t.no });
    }
    results.push(
      { label: { en: "Network", es: "Red" }, value: `${show(first)}/${size}` },
      { label: { en: "Mask", es: "Máscara" }, value: show(mask(size)) },
      { label: { en: "Wildcard", es: "Máscara inversa" }, value: show(~mask(size) >>> 0) },
      { label: { en: `Usable addresses (${usable})`, es: `Direcciones útiles (${usable})` }, value: `${show(small ? first : first + 1)} - ${show(small ? last : last - 1)}` },
      ...(small ? [] : [{ label: { en: "Broadcast", es: "Difusión (broadcast)" }, value: show(last) }]),
      { label: { en: "Total addresses", es: "Direcciones en total" }, value: String(count) },
      { label: { en: "Kind", es: "Tipo" }, value: kind(first, last, lang) },
    );
    if (split.trim()) {
      const wanted = prefix(split.trim().replace(/^\//, ""));
      if (wanted < size) throw fail(`To split a /${size}, choose a prefix from /${size} to /32.`, `Para dividir una /${size}, elige un prefijo de /${size} a /32.`);
      const total = 2 ** (wanted - size), shown = Math.min(total, 256);
      const list = Array.from({ length: shown }, (_, i) => `${show(first + i * 2 ** (32 - wanted))}/${wanted}`);
      if (total > shown) list.push(t.more(total - shown));
      results.push({ label: { en: `Networks (${total})`, es: `Redes (${total})` }, value: list.join("\n") });
    }
    return results;
  },
};
