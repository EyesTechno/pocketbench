// Opens images and draws them, for the tools that work with them.
import { readBytes } from "./bytes.js";
import { element } from "./element.js";
import { fail } from "./fail.js";
import { sniff } from "./file-type.js";

export const LIMIT = 50e6;
const POINTS = 1e8;

const broken = (name) =>
  fail(`This browser cannot open ${name} as an image.`, `Este navegador no puede abrir ${name} como imagen.`);

async function load(blob, name) {
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    image.src = url;
    await image.decode();
  } catch {
    throw broken(name);
  } finally {
    URL.revokeObjectURL(url);
  }
  return image;
}

// The size that an SVG says. It can have none of its own, and each browser then makes up another one.
function sizeOf(root) {
  const read = (side) => {
    const text = root.getAttribute(side) || "";
    return /^\s*[\d.]+(px)?\s*$/.test(text) ? parseFloat(text) : 0;
  };
  const box = (root.getAttribute("viewBox") || "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [, , boxWidth, boxHeight] = box;
  const width = read("width");
  const height = read("height");
  if (box.length !== 4 || !(boxWidth > 0 && boxHeight > 0)) {
    return { width: width || 300, height: height || 150, hasBox: false };
  }
  const ratio = (size) => (size * boxHeight) / boxWidth;
  if (width) return { width, height: height || ratio(width), hasBox: true };
  if (height) return { width: (height * boxWidth) / boxHeight, height, hasBox: true };
  return { width: boxWidth, height: ratio(boxWidth), hasBox: true };
}

// `at` gives the same drawing with another size.
function readSvg(text, name) {
  const root = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  if (root.nodeName !== "svg" || root.querySelector("parsererror")) throw broken(name);
  const { width, height, hasBox } = sizeOf(root);
  if (!hasBox) root.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const at = (newWidth, newHeight) => {
    root.setAttribute("width", newWidth);
    root.setAttribute("height", newHeight);
    return new Blob([new XMLSerializer().serializeToString(root)], { type: "image/svg+xml" });
  };
  return { width, height, at };
}

// The size of an image after making it fit in a square.
export function shrink({ width, height }, most) {
  const scale = Math.min(1, most / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

// An empty canvas and what draws on it.
export function createCanvas(width, height) {
  const canvas = element("canvas", { width, height });
  const context = canvas.getContext("2d");
  if (!context) {
    throw fail(
      "This image is too large for this browser. Choose a smaller size.",
      "Esta imagen es demasiado grande para este navegador. Elige un tamaño menor.",
    );
  }
  return { canvas, context };
}

// Halving step by step keeps the thin lines that one big step would lose.
function halve(image, size, width, height) {
  let from = image;
  let { width: fromWidth, height: fromHeight } = size;
  while (fromWidth / 2 > width && fromHeight / 2 > height) {
    const { canvas, context } = createCanvas(Math.ceil(fromWidth / 2), Math.ceil(fromHeight / 2));
    context.imageSmoothingQuality = "high";
    context.drawImage(from, 0, 0, canvas.width, canvas.height);
    from = canvas;
    fromWidth = canvas.width;
    fromHeight = canvas.height;
  }
  return from;
}

// { width, height, type, vector, paint, draw }. The camera turns are already applied. `paint` puts all the image with a
// size in a canvas that exists, and `draw` makes a new one.
export async function openImage(file) {
  if (file.size > LIMIT) {
    throw fail(
      `${file.name} is too large: the limit is 50 MB.`,
      `${file.name} es demasiado grande: el límite son 50 MB.`,
    );
  }
  const type = sniff(await readBytes(file.slice(0, 4096))) || file.type;
  const svg = type === "image/svg+xml" && readSvg(await file.text(), file.name);
  const image = svg || (await load(file, file.name));
  const size = svg || { width: image.naturalWidth, height: image.naturalHeight };
  if (size.width * size.height > POINTS) {
    throw fail(
      `${file.name} has too many pixels: the limit is 100 million.`,
      `${file.name} tiene demasiados píxeles: el límite son 100 millones.`,
    );
  }
  const paint = async (context, width, height) => {
    context.imageSmoothingQuality = "high";
    const from = svg ? await load(svg.at(width, height), file.name) : halve(image, size, width, height);
    context.drawImage(from, 0, 0, width, height);
  };
  const draw = async (width, height, background) => {
    const { canvas, context } = createCanvas(width, height);
    if (background) {
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
    }
    await paint(context, width, height);
    return canvas;
  };
  return {
    width: Math.max(1, Math.round(size.width)),
    height: Math.max(1, Math.round(size.height)),
    type,
    vector: !!svg,
    paint,
    draw,
  };
}

// The format that each kind of image keeps. The others become PNG, and photos that few browsers can write become JPEG.
const SAME = { "image/jpeg": "jpeg", "image/webp": "webp", "image/heic": "jpeg", "image/avif": "jpeg" };
const FOR_THE_REST = "png";
export const keptFormat = (type) => SAME[type] || FOR_THE_REST;

// A browser that cannot write a format gives a PNG without a warning.
export async function canWrite(type) {
  const canvas = element("canvas", { width: 1, height: 1 });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type));
  return blob?.type === type;
}

export async function toFile(canvas, type, quality) {
  let blob;
  try {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  } catch {
    // An SVG with a page inside, in some browsers.
  }
  if (!blob) {
    throw fail(
      "This browser could not save the image. Try a smaller size.",
      "Este navegador no ha podido guardar la imagen. Prueba con un tamaño menor.",
    );
  }
  if (blob.type !== type) {
    throw fail(
      "This browser cannot write WebP: Safari does not. Choose another format, or use Chrome, Edge or Firefox.",
      "Este navegador no sabe escribir WebP: Safari no lo hace. Elige otro formato o usa Chrome, Edge o Firefox.",
    );
  }
  return blob;
}

// A size in bytes, such as "4,2 MB".
export function writeSize(bytes, lang) {
  let value = bytes;
  let unit = "bytes";
  if (bytes >= 1e6) [value, unit] = [bytes / 1e6, "MB"];
  else if (bytes >= 1000) [value, unit] = [bytes / 1000, "KB"];
  const maximumFractionDigits = value < 100 && unit !== "bytes" ? 1 : 0;
  return `${new Intl.NumberFormat(lang, { maximumFractionDigits }).format(value)} ${unit}`;
}
