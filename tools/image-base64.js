import { readBytes, toBase64 } from "./bytes.js";
import { fail } from "./fail.js";
import { sniff } from "./file-type.js";
import { picture } from "./picture.js";

const LIMIT = 10e6;
const FONTS = { "font/woff2": "woff2", "font/woff": "woff", "font/otf": "opentype", "font/ttf": "truetype" };
const ENTITIES = { "&": "&amp;", '"': "&quot;", "<": "&lt;" };
const LONG = 400;
const SHOWN = 300;

const escape = (text) => text.replace(/[&"<]/g, (character) => ENTITIES[character]);

// The size, to save room on the page while it loads. A browser that cannot show the image does not know it.
async function measure(blob) {
  if (typeof Image === "undefined") return null;
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    image.src = url;
    await image.decode();
    return image.naturalWidth ? [image.naturalWidth, image.naturalHeight] : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// A result with some content in the middle of its code. The end of a long one says nothing, and a page with all of it
// several times would be slow.
function part(en, es, before, content = "", after = "") {
  return {
    label: { en, es },
    value: before + content + after,
    show: content.length > LONG ? `${before}${content.slice(0, SHOWN)}…${after}` : undefined,
  };
}

// How to use the address in a page, for an image, a font or any other file.
function writeUses(url, type, size, name) {
  if (type.startsWith("image/")) {
    const sides = size ? ` width="${size[0]}" height="${size[1]}"` : "";
    return [
      part("CSS", "CSS", 'background-image: url("', url, '");'),
      part("HTML", "HTML", '<img src="', url, `"${sides} alt="">`),
    ];
  }
  if (FONTS[type]) return [part("CSS", "CSS", 'src: url("', url, `") format("${FONTS[type]}");`)];
  const safeName = escape(name);
  return [part("HTML", "HTML", `<a download="${safeName}" href="`, url, `">${safeName}</a>`)];
}

export default {
  name: { en: "Image to Base64", es: "Imagen a Base64" },
  about: {
    en: "Turn an image, a font or any other file into Base64, ready for CSS or HTML",
    es: "Convierte una imagen, una fuente u otro archivo en Base64, listo para CSS o HTML",
  },
  category: "images",
  fields: [
    {
      id: "file",
      type: "file",
      label: {
        en: "Image or file (it stays on your device)",
        es: "Imagen o archivo (no sale de tu dispositivo)",
      },
    },
  ],

  async run({ file }, lang) {
    if (!file) throw fail("Choose a file.", "Elige un archivo.");
    if (!file.size) throw fail("That file is empty.", "Ese archivo está vacío.");
    if (file.size > LIMIT) {
      throw fail(
        "The limit is 10 MB. A page with a larger file inside would be very slow.",
        "El límite son 10 MB. Una página con un archivo mayor dentro sería muy lenta.",
      );
    }
    const bytes = await readBytes(file);
    const type = sniff(bytes) || file.type || "application/octet-stream";
    const base64 = toBase64(bytes);
    const url = `data:${type};base64,${base64}`;
    const blob = new Blob([bytes], { type });
    const size = type.startsWith("image/") && (await measure(blob));
    const format = new Intl.NumberFormat(lang);
    const before = format.format(bytes.length);
    const after = format.format(base64.length);
    return [
      { ...part("Data URL", "URL data:", "", url), preview: size ? () => picture(blob, file.name) : undefined },
      ...writeUses(url, type, size, file.name),
      part("Base64 alone", "Solo el Base64", "", base64),
      {
        label: { en: "Size", es: "Tamaño" },
        value: { en: `${before} bytes, ${after} in Base64`, es: `${before} bytes, ${after} en Base64` }[lang],
      },
    ];
  },
};
