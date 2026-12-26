// Opens images and draws them, for the tools that work with them.
import { fail } from "./fail.js";
import { sniff } from "./file-type.js";

export const LIMIT = 50e6;
const POINTS = 1e8;
const broken = (name) => fail(`This browser cannot open ${name} as an image.`, `Este navegador no puede abrir ${name} como imagen.`);

async function load(blob, name) {
  const image = new Image(), url = URL.createObjectURL(blob);
  try { image.src = url; await image.decode(); } catch { throw broken(name); } finally { URL.revokeObjectURL(url); }
  return image;
}

// An SVG can have no size of its own, and each browser then makes up another one.
function drawing(text, name) {
  const root = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  if (root.nodeName !== "svg" || root.querySelector("parsererror")) throw broken(name);
  const box = (root.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number), size = ["width", "height"].map((side) => /^\s*[\d.]+(px)?\s*$/.test(root.getAttribute(side) || "") && parseFloat(root.getAttribute(side)));
  const known = box.length === 4 && box[2] > 0 && box[3] > 0, [w, h] = size;
  const width = w || (known ? (h ? h * box[2] / box[3] : box[2]) : 300), height = h || (known ? width * box[3] / box[2] : 150);
  if (!known) root.setAttribute("viewBox", `0 0 ${width} ${height}`);
  return { width, height, at: (w, h) => { root.setAttribute("width", w); root.setAttribute("height", h); return new Blob([new XMLSerializer().serializeToString(root)], { type: "image/svg+xml" }); } };
}

// { width, height, type, draw(width, height, background) }. The camera turns are already applied.
export async function openImage(file) {
  if (file.size > LIMIT) throw fail(`${file.name} is too large: the limit is 50 MB.`, `${file.name} es demasiado grande: el límite son 50 MB.`);
  const type = sniff(new Uint8Array(await file.slice(0, 4096).arrayBuffer())) || file.type, svg = type === "image/svg+xml" && drawing(await file.text(), file.name);
  const image = svg || await load(file, file.name), width = svg ? svg.width : image.naturalWidth, height = svg ? svg.height : image.naturalHeight;
  if (width * height > POINTS) throw fail(`${file.name} has too many pixels: the limit is 100 million.`, `${file.name} tiene demasiados píxeles: el límite son 100 millones.`);
  const draw = async (w, h, background) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }), context = canvas.getContext("2d");
    if (!context) throw fail("This image is too large for this browser. Choose a smaller size.", "Esta imagen es demasiado grande para este navegador. Elige un tamaño menor.");
    if (background) { context.fillStyle = background; context.fillRect(0, 0, w, h); }
    context.imageSmoothingQuality = "high";
    let from = svg ? await load(svg.at(w, h), file.name) : image, fw = width, fh = height;
    // Halving step by step keeps the thin lines that one big step would lose.
    while (!svg && fw / 2 > w && fh / 2 > h) {
      const step = Object.assign(document.createElement("canvas"), { width: Math.ceil(fw / 2), height: Math.ceil(fh / 2) }), pen = step.getContext("2d");
      pen.imageSmoothingQuality = "high";
      pen.drawImage(from, 0, 0, step.width, step.height);
      from = step; fw = step.width; fh = step.height;
    }
    context.drawImage(from, 0, 0, w, h);
    return canvas;
  };
  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)), type, vector: !!svg, draw };
}

export async function toFile(canvas, type, quality) {
  let blob;
  try { blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality)); } catch { /* an SVG with a page inside, in some browsers */ }
  if (!blob) throw fail("This browser could not save the image. Try a smaller size.", "Este navegador no ha podido guardar la imagen. Prueba con un tamaño menor.");
  // A browser that cannot write a format gives a PNG without a warning.
  if (blob.type !== type) throw fail("This browser cannot write WebP: Safari does not. Choose another format, or use Chrome, Edge or Firefox.", "Este navegador no sabe escribir WebP: Safari no lo hace. Elige otro formato o usa Chrome, Edge o Firefox.");
  return blob;
}

export function bytesOf(n, lang) {
  const [value, unit] = n < 1000 ? [n, "bytes"] : n < 1e6 ? [n / 1000, "KB"] : [n / 1e6, "MB"];
  return `${new Intl.NumberFormat(lang, { maximumFractionDigits: value < 100 && unit !== "bytes" ? 1 : 0 }).format(value)} ${unit}`;
}
