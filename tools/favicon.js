import { readBytes, utf8 } from "./bytes.js";
import { toHex } from "./css-color.js";
import { element } from "./element.js";
import { fail } from "./fail.js";
import { openImage, toFile } from "./image.js";
import { parseColor } from "./parse-color.js";
import { zip } from "./zip.js";

const IN_ICO = [16, 32, 48];
const IN_MANIFEST = [192, 512];
const APPLE = 180;
const SHARP = 512;

// An .ico is a list of images with an index. Each one can be a whole PNG.
export function ico(images) {
  const ENTRY = 16;
  const index = new Uint8Array(6 + images.length * ENTRY);
  const view = new DataView(index.buffer);
  view.setUint16(2, 1, true);
  view.setUint16(4, images.length, true);
  let start = index.length;
  images.forEach(({ size, bytes }, i) => {
    const at = 6 + i * ENTRY;
    const side = size % 256; // 256 is written as 0.
    index.set([side, side], at);
    view.setUint16(at + 4, 1, true);
    view.setUint16(at + 6, 32, true);
    view.setUint32(at + 8, bytes.length, true);
    view.setUint32(at + 12, start, true);
    start += bytes.length;
  });
  return new Blob([index, ...images.map((image) => image.bytes)], { type: "image/x-icon" });
}

// The whole image in the middle of a square.
async function drawIcon(image, size, background) {
  const scale = size / Math.max(image.width, image.height);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = element("canvas", { width: size, height: size });
  const context = canvas.getContext("2d");
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, size, size);
  }
  const drawn = await image.draw(width, height);
  context.drawImage(drawn, Math.round((size - width) / 2), Math.round((size - height) / 2));
  return canvas;
}

const toPng = async (canvas) => readBytes(await toFile(canvas, "image/png"));

function writeManifest(name) {
  const icons = IN_MANIFEST.map((size) => ({
    src: `icon-${size}.png`,
    sizes: `${size}x${size}`,
    type: "image/png",
  }));
  return JSON.stringify(name ? { name, icons } : { icons }, null, 2);
}

function writeHtml(isSvg) {
  return [
    '<link rel="icon" href="/favicon.ico" sizes="32x32">',
    ...(isSvg ? ['<link rel="icon" href="/favicon.svg" type="image/svg+xml">'] : []),
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
  ].join("\n");
}

function show(canvases) {
  const figures = canvases.map((canvas) => {
    // A canvas cannot be in two places of the page.
    const copy = element("canvas", { width: canvas.width, height: canvas.height });
    copy.getContext("2d").drawImage(canvas, 0, 0);
    copy.setAttribute("aria-hidden", "true");
    return element("figure", {}, copy, element("figcaption", { textContent: `${canvas.width} px` }));
  });
  return element("div", { className: "icons" }, ...figures);
}

const warnBlurred = ({ width, height }) => ({
  en:
    `The image has ${width} × ${height} pixels, so the large icons are blurred. ` +
    "With 512 or more, or an SVG, they are sharp.",
  es:
    `La imagen tiene ${width} × ${height} píxeles, así que los iconos grandes salen borrosos. ` +
    "Con 512 o más, o un SVG, salen nítidos.",
});

export default {
  name: { en: "Favicon generator", es: "Generador de favicon" },
  about: {
    en: "Turn an image into the icons of a website: favicon.ico, PNG, manifest and HTML",
    es: "Convierte una imagen en los iconos de una web: favicon.ico, PNG, manifest y HTML",
  },
  category: "images",
  fields: [
    {
      id: "file",
      type: "file",
      accept: "image/*",
      label: {
        en: "Image, better if it is square (it stays on your device)",
        es: "Imagen, mejor si es cuadrada (no sale de tu dispositivo)",
      },
    },
    {
      id: "name",
      type: "text",
      label: { en: "Name of the site (optional)", es: "Nombre del sitio (opcional)" },
    },
    {
      id: "background",
      type: "text",
      label: {
        en: "Background of the icon for iPhone, which has no transparency",
        es: "Fondo del icono para iPhone, que no tiene transparencia",
      },
      value: "#ffffff",
    },
  ],

  async run({ file, name, background }, lang) {
    if (!file) throw fail("Choose an image.", "Elige una imagen.");
    const { rgb } = parseColor(background);
    const image = await openImage(file);
    const isSvg = image.type === "image/svg+xml";
    const drawn = {};
    for (const size of [...IN_ICO, ...IN_MANIFEST]) drawn[size] = await drawIcon(image, size);
    const apple = await drawIcon(image, APPLE, toHex(rgb));

    const small = IN_ICO.map((size) => drawn[size]);
    const icoFile = ico(
      await Promise.all(small.map(async (canvas) => ({ size: canvas.width, bytes: await toPng(canvas) }))),
    );
    const files = [
      { name: "favicon.ico", bytes: await readBytes(icoFile) },
      ...(isSvg ? [{ name: "favicon.svg", bytes: await readBytes(file) }] : []),
      { name: "apple-touch-icon.png", bytes: await toPng(apple) },
      { name: "icon-192.png", bytes: await toPng(drawn[192]) },
      { name: "icon-512.png", bytes: await toPng(drawn[512]) },
      { name: "site.webmanifest", bytes: utf8(writeManifest(name.trim())) },
    ];
    const names = files.map((made) => made.name).join("\n");
    const isBlurred = !isSvg && Math.max(image.width, image.height) < SHARP;
    return [
      {
        label: { en: "All the icons, in a ZIP", es: "Todos los iconos, en un ZIP" },
        value: isBlurred ? `${names}\n\n${warnBlurred(image)[lang]}` : names,
        blob: zip(files),
        file: "favicon.zip",
        preview: () => show([...small, apple]),
      },
      {
        label: { en: "favicon.ico alone", es: "Solo favicon.ico" },
        value: `${IN_ICO.join(", ")} px`,
        blob: icoFile,
        file: "favicon.ico",
      },
      {
        label: {
          en: "HTML, with the files in the main folder of the site",
          es: "HTML, con los archivos en la carpeta principal del sitio",
        },
        value: writeHtml(isSvg),
        file: "favicon.html",
      },
    ];
  },
};
