import { fail } from "./fail.js";

const LETTERS = ["", "k", "M", "G", "T", "P", "E"];
const PLACES = 6;

// "500 megas" and "2 gigabytes" as "500 M" and "2 GB".
const shorten = (text) =>
  text.replace(/\b(kilo|mega|giga|tera)(s|bytes?|bits?)\b/i, (_, size, rest) => {
    const unit = /^bit/i.test(rest) ? "bit" : "B";
    return size[0].toUpperCase() + unit;
  });

// Size in bits as an exact fraction, so that large sizes lose nothing.
function parse(text) {
  if (/\d\s*[kmgt]?(?:bps|(?:bits?|b)\/s)$/i.test(text.trim())) {
    throw fail(
      "This is a speed, not a size. Download time says how long a file takes at that speed.",
      "Esto es una velocidad, no un tamaño. Tiempo de descarga dice cuánto tarda un archivo a esa velocidad.",
    );
  }
  const match = shorten(text.trim()).match(/^(\d{1,30})(?:[.,](\d{1,30}))?\s*(?:([kmgtpe])(i?))?(bits?|bytes?|b)?$/i);
  if (!match) {
    throw fail(
      "Type a size such as 1.5 GB, 700 MiB or 100 Mbit.",
      "Escribe un tamaño como 1,5 GB, 700 MiB o 100 Mbit.",
    );
  }
  const [, whole, decimals = "", letter = "", binary = "", unit = "B"] = match;
  if (text.includes(",") && decimals.length === 3) {
    throw fail("Write the number without thousands separators.", "Escribe el número sin separador de miles.");
  }
  // "Mb" means megabits to some and megabytes to others.
  if (unit === "b" && letter && letter === letter.toUpperCase()) {
    throw fail(
      `Write ${letter}${binary}B for bytes or ${letter}${binary}bit for bits.`,
      `Escribe ${letter}${binary}B para bytes o ${letter}${binary}bit para bits.`,
    );
  }
  const power = LETTERS.findIndex((l) => l.toLowerCase() === letter.toLowerCase());
  const factor = BigInt(binary ? 1024 : 1000) ** BigInt(power) * (/^bit/i.test(unit) ? 1n : 8n);
  return { top: BigInt(whole + decimals) * factor, bottom: 10n ** BigInt(decimals.length) };
}

function divide(top, bottom) {
  const scale = 10n ** BigInt(PLACES);
  const rounded = (top * scale * 2n + bottom) / (bottom * 2n);
  const decimals = String(rounded % scale)
    .padStart(PLACES, "0")
    .replace(/0+$/, "");
  return `${rounded / scale}${decimals && `.${decimals}`}`;
}

export default {
  name: { en: "Byte sizes", es: "Tamaños en bytes" },
  about: {
    en: "Convert between bytes, kB, MB, GB and KiB, MiB, GiB, and into bits",
    es: "Convierte entre bytes, kB, MB, GB y KiB, MiB, GiB, y a bits",
  },
  category: "numbers",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Size", es: "Tamaño" },
      example: "1.5 GB",
    },
  ],

  run({ text }) {
    const { top, bottom } = parse(text);
    // From the smallest unit up to one more than the largest that fits.
    const table = (step, suffix) => {
      const lines = [];
      for (let i = 1; i < LETTERS.length; i++) {
        const size = bottom * 8n * step ** BigInt(i);
        const value = divide(top, size);
        if (i > 1 && value === "0") break;
        lines.push(`${value} ${suffix === "iB" ? LETTERS[i].toUpperCase() : LETTERS[i]}${suffix}`);
        if (top < size) break;
      }
      return lines.join("\n");
    };
    return [
      { label: { en: "Bytes", es: "Bytes" }, value: divide(top, bottom * 8n) },
      {
        label: { en: "Decimal units (steps of 1000)", es: "Unidades decimales (de 1000 en 1000)" },
        value: table(1000n, "B"),
      },
      {
        label: { en: "Binary units (steps of 1024)", es: "Unidades binarias (de 1024 en 1024)" },
        value: table(1024n, "iB"),
      },
      { label: { en: "Bits", es: "Bits" }, value: divide(top, bottom) },
    ];
  },
};
