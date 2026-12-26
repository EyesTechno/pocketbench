import { parseColor, toHex } from "./css-color.js";
import { fail } from "./fail.js";
import { openImage, toFile } from "./image.js";
import { zip } from "./zip.js";
import { utf8 } from "./bytes.js";

const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());

// An .ico is a list of images with an index. Each one can be a whole PNG.
export function ico(images) {
  const head = new Uint8Array(6 + images.length * 16), view = new DataView(head.buffer);
  view.setUint16(2, 1, true); view.setUint16(4, images.length, true);
  let at = head.length;
  images.forEach(({ size, bytes }, i) => {
    const e = 6 + i * 16;
    head[e] = head[e + 1] = size % 256; // 256 is written as 0.
    view.setUint16(e + 4, 1, true); view.setUint16(e + 6, 32, true); view.setUint32(e + 8, bytes.length, true); view.setUint32(e + 12, at, true);
    at += bytes.length;
  });
  return new Blob([head, ...images.map((image) => image.bytes)], { type: "image/x-icon" });
}

function show(images) {
  const row = Object.assign(document.createElement("div"), { className: "icons" });
  for (const [size, canvas] of images) {
    const box = document.createElement("figure"), note = document.createElement("figcaption"), copy = document.createElement("canvas");
    copy.width = copy.height = size;
    copy.getContext("2d").drawImage(canvas, 0, 0);
    copy.setAttribute("aria-hidden", "true");
    note.textContent = `${size} px`;
    box.append(copy, note); row.append(box);
  }
  return row;
}

export default {
  name: { en: "Favicon generator", es: "Generador de favicon" },
  about: { en: "Turn an image into the icons of a website: favicon.ico, PNG, manifest and HTML", es: "Convierte una imagen en los iconos de una web: favicon.ico, PNG, manifest y HTML" },
  category: "images",
  fields: [
    { id: "file", type: "file", accept: "image/*", label: { en: "Image, better if it is square (it stays on your device)", es: "Imagen, mejor si es cuadrada (no sale de tu dispositivo)" } },
    { id: "name", type: "text", label: { en: "Name of the site (optional)", es: "Nombre del sitio (opcional)" } },
    { id: "background", type: "text", label: { en: "Background of the icon for iPhone, which has no transparency", es: "Fondo del icono para iPhone, que no tiene transparencia" }, value: "#ffffff" },
  ],
  async run({ file, name, background }, lang) {
    if (!file) throw fail("Choose an image.", "Elige una imagen.");
    const { rgb } = parseColor(background), color = toHex(rgb), image = await openImage(file), text = (en, es) => ({ en, es })[lang];
    // The whole image in the middle of a square.
    const icon = async (size, fill) => {
      const scale = size / Math.max(image.width, image.height), w = Math.max(1, Math.round(image.width * scale)), h = Math.max(1, Math.round(image.height * scale));
      const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size }), context = canvas.getContext("2d");
      if (fill) { context.fillStyle = fill; context.fillRect(0, 0, size, size); }
      context.drawImage(await image.draw(w, h), Math.round((size - w) / 2), Math.round((size - h) / 2));
      return canvas;
    };
    const drawn = {};
    for (const size of [16, 32, 48, 192, 512]) drawn[size] = await icon(size);
    const apple = await icon(180, color), png = async (canvas) => bytes(await toFile(canvas, "image/png"));
    const icoFile = ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, bytes: await png(drawn[size]) }))));
    const manifest = JSON.stringify({ ...(name.trim() && { name: name.trim() }), icons: [192, 512].map((size) => ({ src: `icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png" })) }, null, 2);
    const svg = image.type === "image/svg+xml";
    const files = [
      { name: "favicon.ico", bytes: await bytes(icoFile) }, ...(svg ? [{ name: "favicon.svg", bytes: await bytes(file) }] : []), { name: "apple-touch-icon.png", bytes: await png(apple) },
      { name: "icon-192.png", bytes: await png(drawn[192]) }, { name: "icon-512.png", bytes: await png(drawn[512]) }, { name: "site.webmanifest", bytes: utf8(manifest) },
    ];
    const html = ['<link rel="icon" href="/favicon.ico" sizes="32x32">', ...(svg ? ['<link rel="icon" href="/favicon.svg" type="image/svg+xml">'] : []), '<link rel="apple-touch-icon" href="/apple-touch-icon.png">', '<link rel="manifest" href="/site.webmanifest">'].join("\n");
    const small = !svg && Math.max(image.width, image.height) < 512;
    return [
      { label: { en: "All the icons, in a ZIP", es: "Todos los iconos, en un ZIP" }, value: files.map((f) => f.name).join("\n") + (small ? `\n\n${text(`The image has ${image.width} × ${image.height} pixels, so the large icons are blurred. With 512 or more, or an SVG, they are sharp.`, `La imagen tiene ${image.width} × ${image.height} píxeles, así que los iconos grandes salen borrosos. Con 512 o más, o un SVG, salen nítidos.`)}` : ""), blob: zip(files), file: "favicon.zip", preview: () => show([[16, drawn[16]], [32, drawn[32]], [48, drawn[48]], [180, apple]]) },
      { label: { en: "favicon.ico alone", es: "Solo favicon.ico" }, value: "16, 32, 48 px", blob: icoFile, file: "favicon.ico" },
      { label: { en: "HTML, with the files in the main folder of the site", es: "HTML, con los archivos en la carpeta principal del sitio" }, value: html, file: "favicon.html" },
    ];
  },
};
