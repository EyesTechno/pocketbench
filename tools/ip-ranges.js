import { address, show } from "./cidr.js";
import { fail } from "./fail.js";
import { compress, parse } from "./ipv6.js";

// The two kinds of address, each as a whole number.
const V4 = { bits: 32, read: (text) => BigInt(address(text)), write: (number) => show(Number(number)) };
const V6 = { bits: 128, read: parse, write: compress };
const MOST = 50000;

// Reads "192.0.2.1", "192.0.2.1 - 192.0.2.9" or "192.0.2.0/24". Throws if it is something else.
function readLine(line) {
  const [from, to, ...more] = line.split(/\s*-\s*/);
  const family = line.includes(":") ? V6 : V4;
  if (more.length) throw new Error("two dashes");
  if (to !== undefined) return { family, first: family.read(from), last: family.read(to) };

  const [ip, size = String(family.bits), ...rest] = from.split("/");
  const prefix = Number(size);
  if (rest.length || !/^\d{1,3}$/.test(size) || prefix > family.bits) throw new Error("bad prefix");
  const host = (1n << BigInt(family.bits - prefix)) - 1n;
  const first = family.read(ip) & ~host;
  return { family, first, last: first | host };
}

function readRange(line) {
  let range;
  try {
    range = readLine(line);
  } catch {
    const shown = line.slice(0, 50);
    throw fail(
      `“${shown}” is not an address, a range or a network.`,
      `«${shown}» no es una dirección, un rango ni una red.`,
    );
  }
  if (range.first <= range.last) return range;
  throw fail(
    `In “${line}” the first address is higher than the last.`,
    `En «${line}» la primera dirección es mayor que la última.`,
  );
}

function compareFirst(a, b) {
  if (a.first === b.first) return 0;
  return a.first < b.first ? -1 : 1;
}

// Joins the ranges that overlap or go one after the other.
function mergeRanges(ranges) {
  const merged = [];
  for (const range of [...ranges].sort(compareFirst)) {
    const previous = merged.at(-1);
    if (!previous || range.first > previous.last + 1n) merged.push({ ...range });
    else if (range.last > previous.last) previous.last = range.last;
  }
  return merged;
}

// The fewest networks that cover a range exactly.
function toNetworks({ family, first, last }) {
  const networks = [];
  let start = first;
  while (start <= last) {
    let host = 0;
    // Grow the network while it starts at a multiple of its size and still fits.
    const canGrow = () => {
      const isMultiple = !((start >> BigInt(host)) & 1n);
      return host < family.bits && isMultiple && start + (2n << BigInt(host)) - 1n <= last;
    };
    while (canGrow()) host++;
    networks.push(`${family.write(start)}/${family.bits - host}`);
    start += 1n << BigInt(host);
  }
  return networks;
}

function writeRange({ family, first, last }) {
  return first === last ? family.write(first) : `${family.write(first)} - ${family.write(last)}`;
}

export default {
  name: { en: "Merge IP ranges", es: "Unir rangos de IP" },
  about: {
    en: "Turn addresses, ranges and networks into the shortest CIDR list, for a firewall",
    es: "Pasa direcciones, rangos y redes a la lista CIDR más corta, para un cortafuegos",
  },
  category: "web",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "IPv4 or IPv6, one per line", es: "IPv4 o IPv6, una por línea" },
      example: "192.0.2.10 - 192.0.2.40\n10.0.0.0/25\n10.0.0.128/25\n2001:db8::/33\n2001:db8:8000::/33",
    },
  ],

  run({ text }) {
    const lines = text
      .split(/[\n,;]/)
      .map((line) => line.replace(/#.*/, "").trim())
      .filter(Boolean);
    if (!lines.length) {
      throw fail("Type an address, a range or a network.", "Escribe una dirección, un rango o una red.");
    }
    if (lines.length > MOST) throw fail("Use at most 50,000 lines.", "Usa como mucho 50.000 líneas.");
    const ranges = lines.map(readRange);
    const merged = [V4, V6].flatMap((family) => mergeRanges(ranges.filter((range) => range.family === family)));
    const networks = merged.flatMap(toNetworks);
    return [
      {
        label: { en: `Networks (${networks.length})`, es: `Redes (${networks.length})` },
        value: networks.join("\n"),
      },
      {
        label: { en: `Ranges (${merged.length})`, es: `Rangos (${merged.length})` },
        value: merged.map(writeRange).join("\n"),
      },
    ];
  },
};
