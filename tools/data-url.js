import { fail } from "./fail.js";
import { fromBase64, toHex, utf8 } from "./bytes.js";
import { extension, sniff } from "./file-type.js";
import { picture } from "./picture.js";

const LIMIT = 100000;

export default {
  name: { en: "Base64 to image or file", es: "Base64 a imagen o archivo" },
  about: { en: "See and download what is inside a Base64 text or a data: address, with its type and size", es: "Mira y descarga lo que hay dentro de un texto en Base64 o una dirección data:, con su tipo y tamaño" },
  category: "images",
  fields: [{ id: "text", type: "textarea", label: { en: "Base64 or data URL", es: "Base64 o URL data:" }, example: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96' viewBox='0 0 8 8'%3E%3Ccircle cx='4' cy='4' r='3' fill='%23b3401f'/%3E%3C/svg%3E" }],
  run({ text }, lang) {
    // It may come from HTML, as in src="data:...", or from CSS, as in url("data:...").
    const inside = /\b(?:src|href)\s*=\s*(["'])(data:[^]*?)\1/i.exec(text)?.[2] ?? /\burl\(\s*(["'])(data:[^]*?)\1\s*\)/i.exec(text)?.[2] ?? /\burl\(\s*(data:[^)]*)\)/i.exec(text)?.[1];
    const url = (inside ?? text).trim().replace(/^(["'])([^]*)\1$/, "$2"), bare = !/^data:/i.test(url);
    let bytes, head = "", base64 = true;
    if (bare) {
      try { bytes = fromBase64(url); } catch { throw fail("This is neither Base64 nor an address that starts with data:", "Esto no es Base64 ni una dirección que empiece por data:"); }
    } else {
      const comma = url.indexOf(",");
      if (comma < 0) throw fail("The comma before the content is missing.", "Falta la coma antes del contenido.");
      head = url.slice(5, comma); base64 = /;\s*base64\s*$/i.test(head);
      // Browsers drop what follows # and the line breaks.
      const body = url.slice(comma + 1).replace(/#[^]*$/, "").replace(/[\t\n\r]/g, ""), source = utf8(body);
      let size = 0;
      bytes = new Uint8Array(source.length);
      for (let i = 0; i < source.length; i++) {
        const pair = source[i] === 37 && i + 2 < source.length ? String.fromCharCode(source[i + 1], source[i + 2]) : "";
        if (/^[\da-f]{2}$/i.test(pair)) { bytes[size++] = parseInt(pair, 16); i += 2; } else bytes[size++] = source[i];
      }
      bytes = bytes.subarray(0, size);
      if (base64) {
        try { bytes = fromBase64(new TextDecoder().decode(bytes)); } catch { throw fail("The content is not valid Base64.", "El contenido no es Base64 válido."); }
      }
    }
    let content;
    try {
      content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (/[\0-\x08\x0e-\x1f]/.test(content)) content = null;
    } catch { content = null; }
    // Without a type, the standard says plain text in ASCII.
    const type = head.replace(/;\s*base64\s*$/i, "").trim(), real = sniff(bytes);
    const full = bare ? real || (content === null ? "application/octet-stream" : "text/plain") : !type || type.startsWith(";") ? `text/plain${type || ";charset=US-ASCII"}` : type;
    const size = (n) => `${n} ${n === 1 ? "byte" : "bytes"}`;
    const more = bytes.length > 256 ? " …" : "";
    const image = (real || full).startsWith("image/"), blob = new Blob([bytes], { type: real || full }), file = `file.${extension(real || full)}`;
    const result = content === null
      ? { label: { en: "First bytes", es: "Primeros bytes" }, value: toHex(bytes.subarray(0, 256)).replace(/..(?=.)/g, "$& ") + more }
      : { label: { en: "Content", es: "Contenido" }, value: !content ? { en: "(empty)", es: "(vacío)" }[lang] : content.length > LIMIT ? `${content.slice(0, LIMIT)}…` : content };
    const whole = bytes.length ? { blob, file } : {};
    return [
      ...(image ? [{ label: { en: "Image", es: "Imagen" }, value: file, ...whole, preview: () => picture(blob, { en: "The image", es: "La imagen" }[lang]) }] : []),
      { label: { en: "Type", es: "Tipo" }, value: real && !full.toLowerCase().startsWith(real) ? { en: `${full}, but the content is ${real}`, es: `${full}, pero el contenido es ${real}` }[lang] : full },
      { label: { en: "Written as", es: "Escrito como" }, value: base64 ? "Base64" : { en: "Text with % codes", es: "Texto con códigos %" }[lang] },
      { label: { en: "Size of the content", es: "Tamaño del contenido" }, value: size(bytes.length) },
      { label: bare ? { en: "Size of the Base64", es: "Tamaño del Base64" } : { en: "Size of the address", es: "Tamaño de la dirección" }, value: size(utf8(url).length) },
      { ...result, ...(image ? {} : whole) },
    ];
  },
};
