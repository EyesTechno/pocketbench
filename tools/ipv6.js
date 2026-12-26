import { fail } from "./fail.js";

const HELP = ["Type an IPv6 address such as 2001:db8::1 or 2001:db8::/32.", "Escribe una dirección IPv6 como 2001:db8::1 o 2001:db8::/32."];
const ALL = 2n ** 128n - 1n;

export function parse(text) {
  // An IPv4 address may take the place of the last two groups.
  const groups = text.replace(/:(\d{1,3}(?:\.\d{1,3}){3})$/, (_, ip) => {
    const parts = ip.split(".");
    if (!parts.every((p) => /^(0|[1-9]\d*)$/.test(p) && p <= 255)) throw fail(...HELP);
    const [a, b, c, d] = parts.map(Number);
    return `:${(a * 256 + b).toString(16)}:${(c * 256 + d).toString(16)}`;
  });
  const halves = groups.split("::").map((half) => (half ? half.split(":") : []));
  const missing = 8 - halves.flat().length;
  if (halves.length > 2 || (halves.length === 2 ? missing < 1 : missing !== 0) || !halves.flat().every((g) => /^[\da-f]{1,4}$/i.test(g))) throw fail(...HELP);
  const list = halves.length === 2 ? [...halves[0], ...Array(missing).fill("0"), ...halves[1]] : halves[0];
  return BigInt(`0x${list.map((g) => g.padStart(4, "0")).join("")}`);
}

const groupsOf = (n) => n.toString(16).padStart(32, "0").match(/.{4}/g);

// The recommended short form (RFC 5952): the first of the longest runs of two or more zero groups becomes "::".
export function compress(n) {
  if (n >> 32n === 0xffffn) return `::ffff:${[24n, 16n, 8n, 0n].map((shift) => (n >> shift) & 255n).join(".")}`;
  const groups = groupsOf(n).map((g) => g.replace(/^0{1,3}/, ""));
  let best = 1, at = -1;
  for (let i = 0; i < 8; i++) {
    let run = 0;
    while (groups[i + run] === "0") run++;
    if (run > best) [best, at] = [run, i];
  }
  return at < 0 ? groups.join(":") : `${groups.slice(0, at).join(":")}::${groups.slice(at + best).join(":")}`;
}

const KINDS = [
  ["::1", 128, "This computer (loopback)", "Este equipo (loopback)"], ["::", 128, "Unspecified", "Sin especificar"], ["::ffff:0:0", 96, "IPv4 address inside IPv6", "Dirección IPv4 dentro de IPv6"], ["64:ff9b::", 96, "Translation from IPv4 (NAT64)", "Traducción desde IPv4 (NAT64)"],
  ["2001:db8::", 32, "Documentation", "Documentación"], ["3fff::", 20, "Documentation", "Documentación"], ["2001::", 32, "Teredo tunnel", "Túnel Teredo"], ["2001:2::", 48, "Network tests", "Pruebas de red"],
  // The rest of 2001::/23 is for protocols, except for these.
  ...[["2001:1::1", 128], ["2001:1::2", 128], ["2001:1::3", 128], ["2001:3::", 32], ["2001:4:112::", 48], ["2001:20::", 28], ["2001:30::", 28]].map((range) => [...range, "Public", "Pública"]),
  ["2001::", 23, "Reserved for protocols", "Reservada para protocolos"], ["2002::", 16, "6to4 tunnel", "Túnel 6to4"],
  ["2000::", 3, "Public", "Pública"], ["fc00::", 7, "Private (unique local)", "Privada (local única)"], ["fe80::", 10, "Link-local", "De enlace local"], ["ff00::", 8, "Multicast", "Multicast"],
];

export default {
  name: { en: "IPv6 addresses and networks", es: "Direcciones y redes IPv6" },
  about: { en: "Shorten or expand an IPv6 address, and see the range of its network", es: "Acorta o expande una dirección IPv6 y mira el rango de su red" },
  category: "web",
  fields: [{ id: "text", type: "text", label: { en: "IPv6 address, with or without prefix", es: "Dirección IPv6, con o sin prefijo" }, example: "2001:0db8:0000:0000:0000:ff00:0042:8329/64" }],
  run({ text }, lang) {
    const [ip, bits, ...rest] = text.trim().split("/");
    if (rest.length) throw fail(...HELP);
    // Brackets come from URLs, and a zone such as %eth0 names a network card of this computer.
    const n = parse(ip.trim().replace(/^\[(.*)\]$/, "$1").replace(/%.+$/, ""));
    if (bits !== undefined && !(/^\d{1,3}$/.test(bits.trim()) && Number(bits) <= 128)) throw fail("The prefix goes from /0 to /128.", "El prefijo va de /0 a /128.");
    const size = bits === undefined ? 128 : Number(bits), host = 2n ** BigInt(128 - size) - 1n;
    const first = n & (ALL ^ host), last = n | host;
    let kind = KINDS.find(([base, prefix]) => size >= prefix && first >> BigInt(128 - prefix) === parse(base) >> BigInt(128 - prefix)) || [0, 0, "Reserved, or more than one kind", "Reservada, o de más de un tipo"];
    if (kind[2] === "Public" && KINDS.some(([base, , en]) => en !== "Public" && parse(base) >= first && parse(base) <= last)) kind = [0, 0, "More than one kind", "De más de un tipo"];
    return [
      { label: { en: "Short form", es: "Forma corta" }, value: compress(n) },
      { label: { en: "Full form", es: "Forma completa" }, value: groupsOf(n).join(":") },
      ...(bits === undefined ? [] : [
        { label: { en: "Network", es: "Red" }, value: `${compress(first)}/${size}` },
        { label: { en: "Range", es: "Rango" }, value: `${compress(first)} - ${compress(last)}` },
        { label: { en: "Total addresses", es: "Direcciones en total" }, value: `${host + 1n}${size < 118 ? ` (2^${128 - size})` : ""}` },
      ]),
      { label: { en: "Kind", es: "Tipo" }, value: kind[lang === "es" ? 3 : 2] },
      { label: { en: "Name for reverse DNS", es: "Nombre para DNS inverso" }, value: `${[...groupsOf(n).join("")].reverse().join(".")}.ip6.arpa` },
    ];
  },
};
