import { fail } from "./fail.js";
import { same } from "./texts.js";

const PREFIX = { 2: "0b", 8: "0o", 10: "", 16: "0x" };
const DIGITS = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[\da-f]+$/ };
const LIMIT = 4096;

// "1e3" is more likely a thousand.
const looksHexadecimal = (digits) => DIGITS[16].test(digits) && !DIGITS[10].test(digits) && !/^\d+e\d+$/.test(digits);

function parse(text, chosen) {
  const clean = text.toLowerCase().replace(/[\s_]/g, "");
  const isNegative = clean.startsWith("-");
  let digits = clean.replace(/^[+-]/, "");
  const base = chosen === "auto" ? { "0b": 2, "0o": 8, "0x": 16 }[digits.slice(0, 2)] || 10 : chosen;
  if (PREFIX[base] && digits.startsWith(PREFIX[base])) digits = digits.slice(2);
  if (chosen === "auto" && base === 10 && looksHexadecimal(digits)) {
    throw fail(
      `If this is hexadecimal, write 0x${digits} or choose its base.`,
      `Si es hexadecimal, escribe 0x${digits} o elige su base.`,
    );
  }
  if (!DIGITS[base].test(digits)) {
    throw fail(`This is not a whole number in base ${base}.`, `Esto no es un número entero en base ${base}.`);
  }
  if (digits.length > LIMIT) throw fail(`Use at most ${LIMIT} digits.`, `Usa como mucho ${LIMIT} dígitos.`);
  const value = BigInt(PREFIX[base] + digits);
  return isNegative ? -value : value;
}

function write(value, base) {
  const isNegative = value < 0n;
  const digits = (isNegative ? -value : value).toString(base);
  return `${isNegative ? "-" : ""}${PREFIX[base]}${digits}`;
}

export default {
  name: { en: "Number bases", es: "Bases numéricas" },
  about: {
    en: "Convert whole numbers of any size between decimal, hexadecimal, binary and octal",
    es: "Convierte números enteros de cualquier tamaño entre decimal, hexadecimal, binario y octal",
  },
  category: "numbers",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Number", es: "Número" },
      example: "0xff",
    },
    {
      id: "base",
      type: "select",
      label: { en: "Its base", es: "Su base" },
      options: {
        auto: {
          en: "From its prefix (0x, 0b, 0o), or decimal",
          es: "Según su prefijo (0x, 0b, 0o), o decimal",
        },
        10: { en: "Decimal", es: "Decimal" },
        16: { en: "Hexadecimal", es: "Hexadecimal" },
        2: { en: "Binary", es: "Binario" },
        8: { en: "Octal", es: "Octal" },
      },
      value: "auto",
    },
    {
      id: "bits",
      type: "select",
      label: { en: "Integer size", es: "Tamaño del entero" },
      options: {
        any: { en: "Any", es: "Cualquiera" },
        8: same("8 bits"),
        16: same("16 bits"),
        32: same("32 bits"),
        64: same("64 bits"),
        128: same("128 bits"),
      },
      value: "any",
    },
  ],

  run({ text, base, bits }) {
    const value = parse(text, base);
    const label = {
      decimal: same("Decimal"),
      hex: same("Hexadecimal"),
      binary: { en: "Binary", es: "Binario" },
      octal: same("Octal"),
    };
    if (bits === "any") {
      return [
        { label: label.decimal, value: write(value, 10) },
        { label: label.hex, value: write(value, 16) },
        { label: label.binary, value: write(value, 2) },
        { label: label.octal, value: write(value, 8) },
      ];
    }
    const size = Number(bits);
    if (value < -(2n ** BigInt(size - 1)) || value >= 2n ** BigInt(size)) {
      throw fail(`This number does not fit in ${size} bits.`, `Este número no cabe en ${size} bits.`);
    }
    // The bits of a negative number, in two's complement.
    const raw = BigInt.asUintN(size, value);
    return [
      { label: { en: "Signed decimal", es: "Decimal con signo" }, value: String(BigInt.asIntN(size, raw)) },
      { label: { en: "Unsigned decimal", es: "Decimal sin signo" }, value: String(raw) },
      { label: label.hex, value: `0x${raw.toString(16).padStart(size / 4, "0")}` },
      { label: label.binary, value: raw.toString(2).padStart(size, "0").match(/.{8}/g).join(" ") },
      { label: label.octal, value: write(raw, 8) },
    ];
  },
};
