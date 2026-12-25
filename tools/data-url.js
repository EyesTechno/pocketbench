import { fail } from "./fail.js";
import { fromBase64, toHex, utf8 } from "./bytes.js";

const LIMIT = 100000;

export default {
  name: { en: "Data URL inspector", es: "Inspeccionar una URL data:" },
  about: { en: "See the type, size and content of a data: address", es: "Mira el tipo, el tamaño y el contenido de una dirección data:" },
  category: "encode",
  fields: [{ id: "text", type: "textarea", label: { en: "Data URL", es: "URL data:" }, example: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16'/%3E" }],
  run({ text }, lang) {
    // It may come from CSS, as in url("data:...").
    const url = text.trim().replace(/^url\(\s*(["']?)([\s\S]*)\1\s*\)$/i, "$2").replace(/^(["'])([\s\S]*)\1$/, "$2");
    const comma = url.indexOf(",");
    if (!/^data:/i.test(url)) throw fail("A data URL starts with data:", "Una URL de este tipo empieza por data:");
    if (comma < 0) throw fail("The comma before the content is missing.", "Falta la coma antes del contenido.");
    const head = url.slice(5, comma), base64 = /;\s*base64\s*$/i.test(head);
    // Browsers drop what follows # and the line breaks.
    const body = url.slice(comma + 1).replace(/#[\s\S]*$/, "").replace(/[\t\n\r]/g, "");
    // Without a type, the standard says plain text in ASCII.
    const type = head.replace(/;\s*base64\s*$/i, "").trim(), full = !type || type.startsWith(";") ? `text/plain${type || ";charset=US-ASCII"}` : type;
    const raw = [];
    const source = utf8(body);
    for (let i = 0; i < source.length; i++) {
      const pair = source[i] === 37 && i + 2 < source.length ? String.fromCharCode(source[i + 1], source[i + 2]) : "";
      if (/^[\da-f]{2}$/i.test(pair)) { raw.push(parseInt(pair, 16)); i += 2; } else raw.push(source[i]);
    }
    let bytes = Uint8Array.from(raw);
    if (base64) {
      try { bytes = fromBase64(new TextDecoder().decode(bytes)); } catch { throw fail("The content is not valid Base64.", "El contenido no es Base64 válido."); }
    }
    let content;
    try {
      content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (/[\0-\x08\x0e-\x1f]/.test(content)) content = null;
    } catch { content = null; }
    const size = (n) => `${n} ${n === 1 ? "byte" : "bytes"}`;
    const more = bytes.length > 256 ? " …" : "";
    const result = content === null
      ? { label: { en: "First bytes", es: "Primeros bytes" }, value: toHex(bytes.subarray(0, 256)).replace(/..(?=.)/g, "$& ") + more }
      : { label: { en: "Content", es: "Contenido" }, value: !content ? { en: "(empty)", es: "(vacío)" }[lang] : content.length > LIMIT ? `${content.slice(0, LIMIT)}…` : content };
    return [
      { label: { en: "Type", es: "Tipo" }, value: full },
      { label: { en: "Written as", es: "Escrito como" }, value: base64 ? "Base64" : { en: "Text with % codes", es: "Texto con códigos %" }[lang] },
      { label: { en: "Size of the content", es: "Tamaño del contenido" }, value: size(bytes.length) },
      { label: { en: "Size of the address", es: "Tamaño de la dirección" }, value: size(utf8(url).length) },
      result,
    ];
  },
};
