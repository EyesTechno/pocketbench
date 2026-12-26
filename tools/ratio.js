import { fail } from "./fail.js";
import { shortNumber } from "./texts.js";

const SMALLEST = 1e-6;
const LARGEST = 1e9;
// How far a common ratio can be to count as the same, and to be worth a mention.
const EXACT = 1e-9;
const CLOSE = 0.03;

// The simplest fraction equal to the division of two numbers, with decimals up to 1e-6.
function simplify(width, height) {
  const top = Math.round(width * 1e6);
  const bottom = Math.round(height * 1e6);
  let divisor = top;
  let rest = bottom;
  while (rest) [divisor, rest] = [rest, divisor % rest];
  return [top / divisor, bottom / divisor];
}

const COMMON = [
  [1, 1],
  [5, 4],
  [4, 3],
  [3, 2],
  [16, 10],
  [16, 9],
  [2, 1],
  [21, 9],
  [9, 16],
  [3, 4],
  [2, 3],
  [4, 5],
];

// The common ratio that is closest to a number, and how far it is.
function findClosest(ratio) {
  const distances = COMMON.map((sides) => {
    const distance = Math.abs(Math.log(sides[0] / sides[1] / ratio));
    return { sides, distance };
  });
  return distances.reduce((best, one) => (one.distance < best.distance ? one : best));
}

const writeSize = (width, height) => `${shortNumber(width)} × ${shortNumber(height)}`;

// The sizes with the same proportions that a new width, a new height or both give.
function resize(width, height, newWidth, newHeight) {
  const scales = [newWidth / width, newHeight / height];
  if (newWidth && newHeight) {
    const [smallest, largest] = [Math.min(...scales), Math.max(...scales)];
    return [
      {
        label: { en: "Largest size that fits inside", es: "Tamaño máximo que cabe dentro" },
        value: writeSize(width * smallest, height * smallest),
      },
      {
        label: { en: "Smallest size that covers it", es: "Tamaño mínimo que lo cubre" },
        value: writeSize(width * largest, height * largest),
      },
    ];
  }
  const label = { en: "New size", es: "Tamaño nuevo" };
  if (newWidth) return [{ label, value: writeSize(newWidth, (newWidth * height) / width) }];
  if (newHeight) return [{ label, value: writeSize((newHeight * width) / height, newHeight) }];
  return [];
}

export default {
  name: { en: "Aspect ratio", es: "Relación de aspecto" },
  about: {
    en: "Simplify a size to its ratio and resize it without distortion",
    es: "Reduce un tamaño a su proporción y cámbialo sin deformarlo",
  },
  category: "css",
  fields: [
    {
      id: "width",
      type: "number",
      label: { en: "Width", es: "Ancho" },
      value: "1920",
      min: 0,
      step: "any",
    },
    {
      id: "height",
      type: "number",
      label: { en: "Height", es: "Alto" },
      value: "1080",
      min: 0,
      step: "any",
    },
    {
      id: "newWidth",
      type: "number",
      label: { en: "New width (optional)", es: "Ancho nuevo (opcional)" },
      min: 0,
      step: "any",
    },
    {
      id: "newHeight",
      type: "number",
      label: { en: "New height (optional)", es: "Alto nuevo (opcional)" },
      min: 0,
      step: "any",
    },
  ],

  run(values) {
    const [width, height, newWidth, newHeight] = ["width", "height", "newWidth", "newHeight"].map((name) =>
      Number(values[name]),
    );
    if (![width, height].every((side) => side >= SMALLEST && side <= LARGEST)) {
      throw fail("Type a width and a height greater than 0.", "Escribe un ancho y un alto mayores que 0.");
    }
    if (newWidth < 0 || newHeight < 0) {
      throw fail("The new size has to be greater than 0.", "El tamaño nuevo tiene que ser mayor que 0.");
    }
    const [across, down] = simplify(width, height);
    const results = [
      { label: { en: "Ratio", es: "Proporción" }, value: `${across}:${down}` },
      { label: { en: "CSS", es: "CSS" }, value: `aspect-ratio: ${across} / ${down};` },
      { label: { en: "Width divided by height", es: "Ancho entre alto" }, value: shortNumber(width / height) },
    ];
    // 1366 × 768 is sold as 16:9 without being exactly so.
    const { sides, distance } = findClosest(width / height);
    if (distance > EXACT && distance < CLOSE) {
      results.push({
        label: { en: "Closest common ratio", es: "Proporción habitual más cercana" },
        value: sides.join(":"),
      });
    }
    return [...results, ...resize(width, height, newWidth, newHeight)];
  },
};
