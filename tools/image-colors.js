import { toHex, toHsl, toRgb } from "./css-color.js";
import { fail } from "./fail.js";
import { openImage } from "./image.js";
import { makePalette } from "./palette.js";

const MOST = 2000, ZOOM = 11;
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const css = (r, g, b, a) => [toHex, toRgb, toHsl].map((write) => write([r / 255, g / 255, b / 255], Math.round(a / 2.55) / 100)).join("\n");

// The image with a mark to move, a piece of it enlarged and the color under the mark.
function picker(canvas, lang, change) {
  const context = canvas.getContext("2d", { willReadFrequently: true }), { width, height } = canvas, text = (en, es) => ({ en, es })[lang];
  const mark = make("i"), stage = make("div", { className: "stage", tabIndex: 0 }, canvas, mark), zoom = make("canvas", { width: ZOOM, height: ZOOM, ariaHidden: "true" }), swatch = make("span", { className: "swatch" }), told = make("output");
  stage.setAttribute("role", "application");
  stage.ariaLabel = text("Image. Move the mark with the arrow keys, or faster with Shift.", "Imagen. Mueve la marca con las flechas, o más rápido con Mayúsculas.");
  let x = Math.floor(width / 2), y = Math.floor(height / 2);
  const go = (to, down) => {
    x = Math.min(width - 1, Math.max(0, Math.floor(to))); y = Math.min(height - 1, Math.max(0, Math.floor(down)));
    const color = context.getImageData(x, y, 1, 1).data, small = zoom.getContext("2d"), half = (ZOOM - 1) / 2;
    small.imageSmoothingEnabled = false;
    small.clearRect(0, 0, ZOOM, ZOOM); small.drawImage(canvas, x - half, y - half, ZOOM, ZOOM, 0, 0, ZOOM, ZOOM);
    mark.style.left = `${(x + 0.5) / width * 100}%`; mark.style.top = `${(y + 0.5) / height * 100}%`;
    const value = css(...color);
    swatch.style.setProperty("--color", value.split("\n")[0]);
    told.textContent = `${value.split("\n")[0]} (${x}, ${y})`;
    change(value);
  };
  const point = (e) => { const box = canvas.getBoundingClientRect(); go((e.clientX - box.left) / box.width * width, (e.clientY - box.top) / box.height * height); };
  stage.onpointerdown = (e) => { if (e.button) return; stage.setPointerCapture(e.pointerId); point(e); };
  stage.onpointermove = (e) => { if (stage.hasPointerCapture(e.pointerId)) point(e); };
  stage.onkeydown = (e) => {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] || [], step = e.shiftKey ? Math.max(1, Math.round(Math.max(width, height) / 20)) : 1;
    if (dx === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); go(x + dx * step, y + dy * step);
  };
  go(x, y);
  return make("div", { className: "picker" }, stage, make("div", {}, make("div", { className: "zoom" }, zoom), swatch, told));
}

function swatches(colors) {
  const row = make("div", { className: "palette", ariaHidden: "true" });
  for (const color of colors) { const e = make("span"); e.style.background = color; row.append(e); }
  return row;
}

export default {
  name: { en: "Colors of an image", es: "Colores de una imagen" },
  about: { en: "Pick the exact color of a point and get the palette of a photo, logo or screenshot", es: "Saca el color exacto de un punto y la paleta de una foto, un logo o una captura" },
  category: "images",
  fields: [
    { id: "file", type: "file", accept: "image/*", label: { en: "Image (it stays on your device)", es: "Imagen (no sale de tu dispositivo)" } },
    { id: "size", type: "number", label: { en: "Colors in the palette", es: "Colores de la paleta" }, value: "6", min: 2, max: 32 },
  ],
  async run({ file, size }, lang) {
    if (!file) throw fail("Choose an image.", "Elige una imagen.");
    if (!(Number.isInteger(Number(size)) && size >= 2 && size <= 32)) throw fail("The palette can have from 2 to 32 colors.", "La paleta puede tener de 2 a 32 colores.");
    const image = await openImage(file), scale = (most) => { const s = Math.min(1, most / Math.max(image.width, image.height)); return [Math.max(1, Math.round(image.width * s)), Math.max(1, Math.round(image.height * s))]; };
    const canvas = await image.draw(...scale(MOST)), [w, h] = scale(300), small = await image.draw(w, h);
    // Compression and soft edges give many colors that look the same: the most used one stands for them.
    const palette = [];
    for (const color of makePalette(small.getContext("2d").getImageData(0, 0, w, h).data, Number(size) + 1)) {
      const like = palette.find((other) => [0, 1, 2].every((k) => Math.abs(other[k] - color[k]) < 8));
      if (color[3] < 26) continue; // Almost transparent.
      if (like) like[4] += color[4]; else if (palette.length < size) palette.push(color);
    }
    const total = palette.reduce((n, c) => n + c[4], 0), hex = palette.map(([r, g, b]) => toHex([r / 255, g / 255, b / 255]));
    if (!total) throw fail("This image is transparent.", "Esta imagen es transparente.");
    // The mark starts in the middle.
    const [r, g, b, a] = canvas.getContext("2d").getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
    return [
      { label: { en: "Color of the point you choose", es: "Color del punto que elijas" }, value: css(r, g, b, a), file: "color.txt", preview: (change) => picker(canvas, lang, change) },
      { label: { en: "Palette, and how much of the image each color covers", es: "Paleta y cuánto ocupa cada color en la imagen" }, value: hex.map((color, i) => `${color}  ${Math.round(palette[i][4] / total * 100)}%`).join("\n"), preview: () => swatches(hex) },
      { label: { en: "CSS", es: "CSS" }, value: `:root {\n${hex.map((color, i) => `  --color-${i + 1}: ${color};`).join("\n")}\n}`, file: "palette.css" },
    ];
  },
};
