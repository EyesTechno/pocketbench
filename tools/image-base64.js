import { fail } from "./fail.js";
import { toBase64 } from "./bytes.js";
import { sniff } from "./file-type.js";
import { picture } from "./picture.js";

const LIMIT = 10e6;
const FONTS = { "font/woff2": "woff2", "font/woff": "woff", "font/otf": "opentype", "font/ttf": "truetype" };
const escape = (text) => text.replace(/[&"<]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;" })[c]);

// The size, to save room on the page while it loads. A browser that cannot show the image does not know it.
async function measure(blob) {
  if (typeof Image === "undefined") return null;
  const image = new Image(), url = URL.createObjectURL(blob);
  try { image.src = url; await image.decode(); return image.naturalWidth ? [image.naturalWidth, image.naturalHeight] : null; } catch { return null; } finally { URL.revokeObjectURL(url); }
}

export default {
  name: { en: "Image to Base64", es: "Imagen a Base64" },
  about: { en: "Turn an image, a font or any other file into Base64, ready for CSS or HTML", es: "Convierte una imagen, una fuente u otro archivo en Base64, listo para CSS o HTML" },
  category: "images",
  fields: [{ id: "file", type: "file", label: { en: "Image or file (it stays on your device)", es: "Imagen o archivo (no sale de tu dispositivo)" } }],
  async run({ file }, lang) {
    if (!file) throw fail("Choose a file.", "Elige un archivo.");
    if (!file.size) throw fail("That file is empty.", "Ese archivo está vacío.");
    if (file.size > LIMIT) throw fail("The limit is 10 MB. A page with a larger file inside would be very slow.", "El límite son 10 MB. Una página con un archivo mayor dentro sería muy lenta.");
    const bytes = new Uint8Array(await file.arrayBuffer()), type = sniff(bytes) || file.type || "application/octet-stream";
    const base64 = toBase64(bytes), url = `data:${type};base64,${base64}`, blob = new Blob([bytes], { type }), size = type.startsWith("image/") && await measure(blob);
    // The end of a long one says nothing, and a page with all of it several times would be slow.
    const part = (en, es, before, content = "", after = "") => ({ label: { en, es }, value: before + content + after, show: content.length > 400 ? `${before}${content.slice(0, 300)}…${after}` : undefined });
    const more = type.startsWith("image/") ? [
      part("CSS", "CSS", 'background-image: url("', url, '");'),
      part("HTML", "HTML", '<img src="', url, `"${size ? ` width="${size[0]}" height="${size[1]}"` : ""} alt="">`),
    ] : FONTS[type] ? [part("CSS", "CSS", 'src: url("', url, `") format("${FONTS[type]}");`)]
      : [part("HTML", "HTML", `<a download="${escape(file.name)}" href="`, url, `">${escape(file.name)}</a>`)];
    const count = (n) => new Intl.NumberFormat(lang).format(n);
    return [
      { ...part("Data URL", "URL data:", "", url), preview: size ? () => picture(blob, file.name) : undefined },
      ...more,
      part("Base64 alone", "Solo el Base64", "", base64),
      { label: { en: "Size", es: "Tamaño" }, value: { en: `${count(bytes.length)} bytes, ${count(base64.length)} in Base64`, es: `${count(bytes.length)} bytes, ${count(base64.length)} en Base64` }[lang] },
    ];
  },
};
