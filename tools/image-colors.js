import { toHex } from "./css-color.js";
import { element } from "./element.js";
import { fail } from "./fail.js";
import { openImage, shrink } from "./image.js";
import { makePalette } from "./palette.js";
import { drawPicker, writeColor } from "./point-picker.js";

const LARGEST = 2000;
const LARGEST_FOR_PALETTE = 300;
const MOST_COLORS = 32;
const ALMOST_TRANSPARENT = 26;
const ALIKE = 8;

function swatches(colors) {
  const boxes = colors.map((color) => {
    const box = element("span");
    box.style.background = color;
    return box;
  });
  return element("div", { className: "palette", ariaHidden: "true" }, ...boxes);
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
        preview: (change) => drawPicker(canvas, lang, change),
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
