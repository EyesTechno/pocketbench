import { fail } from "./fail.js";
import { toHex, utf8 } from "./bytes.js";

const STYLES = { plain: (h) => h.join(""), spaces: (h) => h.join(" "), array: (h) => h.map((b) => `0x${b}`).join(", "), escape: (h) => h.map((b) => `\\x${b}`).join("") };

function parse(text) {
  const bytes = [];
  for (const token of text.replace(/\\x/gi, " ").split(/[\s,:;-]+/)) {
    const digits = token.replace(/^0x/i, "");
    if (!digits) continue;
    if (!/^[\da-f]+$/i.test(digits)) throw fail(`“${token.slice(0, 20)}” is not hexadecimal.`, `«${token.slice(0, 20)}» no es hexadecimal.`);
    if (digits.length > 1 && digits.length % 2) throw fail("A digit is missing: each byte needs two.", "Falta un dígito: cada byte necesita dos.");
    for (let i = 0; i < digits.length; i += 2) bytes.push(parseInt(digits.slice(i, i + 2), 16));
  }
  if (!bytes.length) throw fail("Type some bytes, such as 48 6f 6c 61.", "Escribe algún byte, como 48 6f 6c 61.");
  return Uint8Array.from(bytes);
}

// Rows of 16 bytes with their position and their ASCII characters, like hexdump -C.
function dump(bytes, limit) {
  const rows = [];
  for (let i = 0; i < Math.min(bytes.length, limit); i += 16) {
    const row = bytes.subarray(i, i + 16);
    rows.push(`${i.toString(16).padStart(8, "0")}  ${Array.from(row, (b) => b.toString(16).padStart(2, "0")).join(" ").padEnd(47)}  ${Array.from(row, (b) => (b > 31 && b < 127 ? String.fromCharCode(b) : ".")).join("")}`);
  }
  if (bytes.length > limit) rows.push("…");
  return rows.join("\n");
}

export default {
  name: { en: "Hex and bytes", es: "Hexadecimal y bytes" },
  about: { en: "Turn text into hexadecimal bytes, or bytes into text", es: "Pasa texto a bytes en hexadecimal, o bytes a texto" },
  category: "encode",
  fields: [
    { id: "text", type: "textarea", exact: true, label: { en: "Text or bytes", es: "Texto o bytes" }, example: "Olá 🎉" },
    { id: "mode", type: "select", label: { en: "Action", es: "Acción" }, options: { encode: { en: "Text to bytes", es: "De texto a bytes" }, decode: { en: "Bytes to text", es: "De bytes a texto" } } },
    { id: "style", type: "select", label: { en: "Style of the bytes", es: "Estilo de los bytes" }, options: { spaces: { en: "48 6f 6c 61", es: "48 6f 6c 61" }, plain: { en: "486f6c61", es: "486f6c61" }, array: { en: "0x48, 0x6f, 0x6c, 0x61", es: "0x48, 0x6f, 0x6c, 0x61" }, escape: { en: "\\x48\\x6f\\x6c\\x61", es: "\\x48\\x6f\\x6c\\x61" } } },
  ],
  run({ text, mode, style }, lang) {
    const bytes = mode === "encode" ? utf8(text) : parse(text);
    let decoded = [];
    if (mode === "decode") {
      let value;
      try { value = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); } catch { value = { en: "These bytes are not UTF-8 text.", es: "Estos bytes no son texto en UTF-8." }[lang]; }
      decoded = [{ label: { en: "Text", es: "Texto" }, value }];
    }
    return [
      ...decoded,
      { label: { en: "Bytes", es: "Bytes" }, value: STYLES[style](toHex(bytes).match(/../g) || []) },
      { label: { en: "Size", es: "Tamaño" }, value: `${bytes.length} ${bytes.length === 1 ? "byte" : "bytes"}` },
      { label: { en: "Hex dump", es: "Volcado" }, value: dump(bytes, 4096) },
    ];
  },
};
