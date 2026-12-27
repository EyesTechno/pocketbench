import { toHex, utf8 } from "./bytes.js";
import { fail } from "./fail.js";
import { IN_UTF16, readUtf16 } from "./utf16.js";

const STYLES = {
  plain: (pairs) => pairs.join(""),
  spaces: (pairs) => pairs.join(" "),
  array: (pairs) => pairs.map((pair) => `0x${pair}`).join(", "),
  escape: (pairs) => pairs.map((pair) => `\\x${pair}`).join(""),
};

// "00000000: 486f 6c61  Hola" from xxd, hexdump -C or this tool: where it starts, up to 16 bytes and their characters.
const DUMP_ROW = /^[\da-f]{7,8}(?::\s|\s\s)((?:[\da-f]{2} {0,2}){1,16})/i;
const DUMP_END = /^[\da-f]{7,8}$/i;

// The bytes of a dump, or the text as it is.
function withoutPlaces(text) {
  const rows = text.split(/\r?\n/).filter((row) => row.trim());
  const isDump = rows.length > 0 && rows.every((row, i) => DUMP_ROW.test(row) || (i > 0 && DUMP_END.test(row)));
  return isDump ? rows.map((row) => DUMP_ROW.exec(row)?.[1] ?? "").join(" ") : text;
}

function parse(text) {
  const bytes = [];
  for (const token of withoutPlaces(text)
    .replace(/\\x/gi, " ")
    .split(/[\s,:;-]+/)) {
    const digits = token.replace(/^0x/i, "");
    if (!digits) continue;
    if (!/^[\da-f]+$/i.test(digits)) {
      throw fail(`“${token.slice(0, 20)}” is not hexadecimal.`, `«${token.slice(0, 20)}» no es hexadecimal.`);
    }
    if (digits.length > 1 && digits.length % 2) {
      throw fail("A digit is missing: each byte needs two.", "Falta un dígito: cada byte necesita dos.");
    }
    for (let i = 0; i < digits.length; i += 2) bytes.push(parseInt(digits.slice(i, i + 2), 16));
  }
  if (!bytes.length) throw fail("Type some bytes, such as 48 6f 6c 61.", "Escribe algún byte, como 48 6f 6c 61.");
  return Uint8Array.from(bytes);
}

const ROW = 16;
const MOST = 4096;

const toAscii = (byte) => (byte > 31 && byte < 127 ? String.fromCharCode(byte) : ".");

function describeText(bytes, lang) {
  const wide = readUtf16(bytes);
  if (wide !== null) return { label: IN_UTF16, value: wide };
  const label = { en: "Text", es: "Texto" };
  try {
    return { label, value: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes) };
  } catch {
    return { label, value: { en: "These bytes are not UTF-8 text.", es: "Estos bytes no son texto en UTF-8." }[lang] };
  }
}

// Rows of 16 bytes with their position and their ASCII characters, like hexdump -C.
function dump(bytes) {
  const rows = [];
  for (let at = 0; at < Math.min(bytes.length, MOST); at += ROW) {
    const row = bytes.subarray(at, at + ROW);
    const place = at.toString(16).padStart(8, "0");
    const pairs = toHex(row).match(/../g).join(" ");
    rows.push(`${place}  ${pairs.padEnd(ROW * 3 - 1)}  ${Array.from(row, toAscii).join("")}`);
  }
  if (bytes.length > MOST) rows.push("…");
  return rows.join("\n");
}

export default {
  name: { en: "Hex and bytes", es: "Hexadecimal y bytes" },
  about: {
    en: "Turn text into hexadecimal bytes, or bytes into text",
    es: "Pasa texto a bytes en hexadecimal, o bytes a texto",
  },
  category: "encode",
  fields: [
    {
      id: "text",
      type: "textarea",
      exact: true,
      label: { en: "Text or bytes", es: "Texto o bytes" },
      example: "Olá 🎉",
    },
    {
      id: "mode",
      type: "select",
      label: { en: "Action", es: "Acción" },
      options: {
        encode: { en: "Text to bytes", es: "De texto a bytes" },
        decode: { en: "Bytes to text", es: "De bytes a texto" },
      },
    },
    {
      id: "style",
      type: "select",
      label: { en: "Style of the bytes", es: "Estilo de los bytes" },
      options: {
        spaces: { en: "48 6f 6c 61", es: "48 6f 6c 61" },
        plain: { en: "486f6c61", es: "486f6c61" },
        array: { en: "0x48, 0x6f, 0x6c, 0x61", es: "0x48, 0x6f, 0x6c, 0x61" },
        escape: { en: "\\x48\\x6f\\x6c\\x61", es: "\\x48\\x6f\\x6c\\x61" },
      },
    },
  ],

  run({ text, mode, style }, lang) {
    const bytes = mode === "encode" ? utf8(text) : parse(text);
    const results = [
      { label: { en: "Bytes", es: "Bytes" }, value: STYLES[style](toHex(bytes).match(/../g) || []) },
      { label: { en: "Size", es: "Tamaño" }, value: `${bytes.length} ${bytes.length === 1 ? "byte" : "bytes"}` },
      { label: { en: "Hex dump", es: "Volcado" }, value: dump(bytes) },
    ];
    return mode === "decode" ? [describeText(bytes, lang), ...results] : results;
  },
};
