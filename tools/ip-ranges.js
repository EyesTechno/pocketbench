import { address, show } from "./cidr.js";
import { fail } from "./fail.js";
import { compress, parse } from "./ipv6.js";

// The two kinds of address, each as a whole number.
const V4 = { bits: 32, read: (text) => BigInt(address(text)), write: (n) => show(Number(n)) };
const V6 = { bits: 128, read: parse, write: compress };

function readLine(line) {
  const [from, to, ...more] = line.split(/\s*-\s*/), family = line.includes(":") ? V6 : V4;
  if (more.length) throw new Error("two dashes");
  if (to !== undefined) {
    const first = family.read(from), last = family.read(to);
    if (first > last) throw fail(`In “${line}” the first address is higher than the last.`, `En «${line}» la primera dirección es mayor que la última.`);
    return { family, first, last };
  }
  const [ip, size = String(family.bits), ...rest] = from.split("/"), prefix = Number(size);
  if (rest.length || !/^\d{1,3}$/.test(size) || prefix > family.bits) throw new Error("bad prefix");
  const host = (1n << BigInt(family.bits - prefix)) - 1n, first = family.read(ip) & ~host;
  return { family, first, last: first | host };
}

// The fewest networks that cover a range exactly.
function networks({ family, first, last }) {
  const list = [];
  while (first <= last) {
    let host = 0;
    // Grow the network while it starts at a multiple of its size and still fits.
    while (host < family.bits && !((first >> BigInt(host)) & 1n) && first + (2n << BigInt(host)) - 1n <= last) host++;
    list.push(`${family.write(first)}/${family.bits - host}`);
    first += 1n << BigInt(host);
  }
  return list;
}

export default {
  name: { en: "Merge IP ranges", es: "Unir rangos de IP" },
  about: { en: "Turn addresses, ranges and networks into the shortest CIDR list, for a firewall", es: "Pasa direcciones, rangos y redes a la lista CIDR más corta, para un cortafuegos" },
  category: "web",
  fields: [{ id: "text", type: "textarea", label: { en: "IPv4 or IPv6, one per line", es: "IPv4 o IPv6, una por línea" }, example: "192.0.2.10 - 192.0.2.40\n10.0.0.0/25\n10.0.0.128/25\n2001:db8::/33\n2001:db8:8000::/33" }],
  run({ text }) {
    const lines = text.split(/[\n,;]/).map((line) => line.replace(/#.*/, "").trim()).filter(Boolean);
    if (!lines.length) throw fail("Type an address, a range or a network.", "Escribe una dirección, un rango o una red.");
    if (lines.length > 50000) throw fail("Use at most 50,000 lines.", "Usa como mucho 50.000 líneas.");
    const ranges = lines.map((line) => {
      try { return readLine(line); } catch (e) {
        if (e.text?.en.startsWith("In “")) throw e;
        throw fail(`“${line.slice(0, 50)}” is not an address, a range or a network.`, `«${line.slice(0, 50)}» no es una dirección, un rango ni una red.`);
      }
    });
    const merged = [];
    for (const family of [V4, V6]) {
      const own = ranges.filter((range) => range.family === family).sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : 0));
      let previous;
      for (const range of own) {
        if (previous && range.first <= previous.last + 1n) { if (range.last > previous.last) previous.last = range.last; } else merged.push(previous = { ...range });
      }
    }
    const list = merged.flatMap(networks);
    return [
      { label: { en: `Networks (${list.length})`, es: `Redes (${list.length})` }, value: list.join("\n") },
      { label: { en: `Ranges (${merged.length})`, es: `Rangos (${merged.length})` }, value: merged.map(({ family, first, last }) => (first === last ? family.write(first) : `${family.write(first)} - ${family.write(last)}`)).join("\n") },
    ];
  },
};
