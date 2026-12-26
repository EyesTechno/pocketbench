import { toHex, toHsl, toRgb } from "./css-color.js";
import { element } from "./element.js";
import { fail } from "./fail.js";
import { openImage } from "./image.js";
import { makePalette } from "./palette.js";

const LARGEST = 2000;
const LARGEST_FOR_PALETTE = 300;
const MOST_COLORS = 32;
const ZOOM = 11;
const ALMOST_TRANSPARENT = 26;
const ALIKE = 8;

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const clamp = (value, max) => Math.min(max, Math.max(0, value));

// The three ways to write a color of a canvas, whose parts go from 0 to 255.
function writeColor([red, green, blue, alpha]) {
  const rgb = [red / 255, green / 255, blue / 255];
  return [toHex, toRgb, toHsl].map((write) => write(rgb, Math.round(alpha / 2.55) / 100)).join("\n");
}

// The image with a mark to move, a piece of it enlarged and the color under the mark.
function picker(canvas, lang, change) {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const { width, height } = canvas;
  const mark = element("i");
  const stage = element("div", { className: "stage", tabIndex: 0 }, canvas, mark);
  stage.setAttribute("role", "application");
  stage.ariaLabel = {
    en: "Image. Move the mark with the arrow keys, or faster with Shift.",
    es: "Imagen. Mueve la marca con las flechas, o más rápido con Mayúsculas.",
  }[lang];
  const zoom = element("canvas", { width: ZOOM, height: ZOOM, ariaHidden: "true" });
  const swatch = element("span", { className: "swatch" });
  const output = element("output");
  let x = 0;
  let y = 0;

  function drawZoom() {
    const enlarged = zoom.getContext("2d");
    const half = (ZOOM - 1) / 2;
    enlarged.imageSmoothingEnabled = false;
    enlarged.clearRect(0, 0, ZOOM, ZOOM);
    enlarged.drawImage(canvas, x - half, y - half, ZOOM, ZOOM, 0, 0, ZOOM, ZOOM);
  }

  function moveTo(newX, newY) {
    x = clamp(Math.floor(newX), width - 1);
    y = clamp(Math.floor(newY), height - 1);
    drawZoom();
    mark.style.left = `${((x + 0.5) / width) * 100}%`;
    mark.style.top = `${((y + 0.5) / height) * 100}%`;
    const color = writeColor(context.getImageData(x, y, 1, 1).data);
    const [hex] = color.split("\n");
    swatch.style.setProperty("--color", hex);
    output.textContent = `${hex} (${x}, ${y})`;
    change(color);
  }

  function follow({ clientX, clientY }) {
    const box = canvas.getBoundingClientRect();
    moveTo(((clientX - box.left) / box.width) * width, ((clientY - box.top) / box.height) * height);
  }

  stage.onpointerdown = (event) => {
    if (event.button) return;
    stage.setPointerCapture(event.pointerId);
    follow(event);
  };
  stage.onpointermove = (event) => {
    if (stage.hasPointerCapture(event.pointerId)) follow(event);
  };
  stage.onkeydown = (event) => {
    const arrow = ARROWS[event.key];
    if (!arrow || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const step = event.shiftKey ? Math.max(1, Math.round(Math.max(width, height) / 20)) : 1;
    moveTo(x + arrow[0] * step, y + arrow[1] * step);
  };
  moveTo(width / 2, height / 2);
  const details = element("div", {}, element("div", { className: "zoom" }, zoom), swatch, output);
  return element("div", { className: "picker" }, stage, details);
}

function swatches(colors) {
  const boxes = colors.map((color) => {
    const box = element("span");
    box.style.background = color;
    return box;
  });
  return element("div", { className: "palette", ariaHidden: "true" }, ...boxes);
}

// The size of an image after making it fit in a square.
function shrink({ width, height }, most) {
  const scale = Math.min(1, most / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

const isLike = (a, b) => [0, 1, 2].every((part) => Math.abs(a[part] - b[part]) < ALIKE);

// The most used colors, as [red, green, blue, alpha, points]. Compression and soft edges give many colors that look the
// same: the most used one stands for them.
function choosePalette(canvas, count) {
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  const palette = [];
  for (const color of makePalette(data, count + 1)) {
    if (color[3] < ALMOST_TRANSPARENT) continue;
    const like = palette.find((other) => isLike(other, color));
    if (like) like[4] += color[4];
    else if (palette.length < count) palette.push(color);
  }
  return palette;
}

export default {
  name: { en: "Colors of an image", es: "Colores de una imagen" },
  about: {
    en: "Pick the exact color of a point and get the palette of a photo, logo or screenshot",
    es: "Saca el color exacto de un punto y la paleta de una foto, un logo o una captura",
  },
  category: "images",
  fields: [
    {
      id: "file",
      type: "file",
      accept: "image/*",
      label: { en: "Image (it stays on your device)", es: "Imagen (no sale de tu dispositivo)" },
    },
    {
      id: "size",
      type: "number",
      label: { en: "Colors in the palette", es: "Colores de la paleta" },
      value: "6",
      min: 2,
      max: 32,
    },
  ],

  async run({ file, size }, lang) {
    if (!file) throw fail("Choose an image.", "Elige una imagen.");
    if (!(Number.isInteger(Number(size)) && size >= 2 && size <= MOST_COLORS)) {
      throw fail("The palette can have from 2 to 32 colors.", "La paleta puede tener de 2 a 32 colores.");
    }
    const image = await openImage(file);
    const canvas = await image.draw(...shrink(image, LARGEST));
    const small = await image.draw(...shrink(image, LARGEST_FOR_PALETTE));
    const palette = choosePalette(small, Number(size));
    const total = palette.reduce((sum, [, , , , points]) => sum + points, 0);
    if (!total) throw fail("This image is transparent.", "Esta imagen es transparente.");
    const colors = palette.map(([red, green, blue, , points]) => ({
      hex: toHex([red / 255, green / 255, blue / 255]),
      percent: Math.round((points / total) * 100),
    }));
    // The mark starts in the middle.
    const middle = [Math.floor(canvas.width / 2), Math.floor(canvas.height / 2)];
    const { data: chosen } = canvas.getContext("2d").getImageData(...middle, 1, 1);
    const variables = colors.map(({ hex }, i) => `  --color-${i + 1}: ${hex};`);
    return [
      {
        label: { en: "Color of the point you choose", es: "Color del punto que elijas" },
        value: writeColor(chosen),
        file: "color.txt",
        preview: (change) => picker(canvas, lang, change),
      },
      {
        label: {
          en: "Palette, and how much of the image each color covers",
          es: "Paleta y cuánto ocupa cada color en la imagen",
        },
        value: colors.map(({ hex, percent }) => `${hex}  ${percent}%`).join("\n"),
        preview: () => swatches(colors.map(({ hex }) => hex)),
      },
      {
        label: { en: "CSS", es: "CSS" },
        value: `:root {\n${variables.join("\n")}\n}`,
        file: "palette.css",
      },
    ];
  },
};
