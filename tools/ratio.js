import { fail } from "./fail.js";

const short = (n) => String(Number(n.toFixed(4)));

// The simplest fraction equal to a number, with decimals up to 1e-6.
function simplify(w, h) {
  let a = Math.round(w * 1e6), b = Math.round(h * 1e6);
  const [x, y] = [a, b];
  while (b) [a, b] = [b, a % b];
  return [x / a, y / a];
}
const COMMON = [[1, 1], [5, 4], [4, 3], [3, 2], [16, 10], [16, 9], [2, 1], [21, 9], [9, 16], [3, 4], [2, 3], [4, 5]];

export default {
  name: { en: "Aspect ratio", es: "Relación de aspecto" },
  about: { en: "Simplify a size to its ratio and resize it without distortion", es: "Reduce un tamaño a su proporción y cámbialo sin deformarlo" },
  category: "css",
  fields: [
    { id: "width", type: "number", label: { en: "Width", es: "Ancho" }, value: "1920", min: 0, step: "any" },
    { id: "height", type: "number", label: { en: "Height", es: "Alto" }, value: "1080", min: 0, step: "any" },
    { id: "newWidth", type: "number", label: { en: "New width (optional)", es: "Ancho nuevo (opcional)" }, min: 0, step: "any" },
    { id: "newHeight", type: "number", label: { en: "New height (optional)", es: "Alto nuevo (opcional)" }, min: 0, step: "any" },
  ],
  run({ width, height, newWidth, newHeight }) {
    const w = Number(width), h = Number(height), nw = Number(newWidth), nh = Number(newHeight);
    if (!(w >= 1e-6 && h >= 1e-6 && w <= 1e9 && h <= 1e9)) throw fail("Type a width and a height greater than 0.", "Escribe un ancho y un alto mayores que 0.");
    const [a, b] = simplify(w, h);
    const near = COMMON.map((c) => [c, Math.abs(Math.log(c[0] / c[1] / (w / h)))]).sort((x, y) => x[1] - y[1])[0];
    const out = [
      { label: { en: "Ratio", es: "Proporción" }, value: `${a}:${b}` },
      { label: { en: "CSS", es: "CSS" }, value: `aspect-ratio: ${a} / ${b};` },
      { label: { en: "Width divided by height", es: "Ancho entre alto" }, value: short(w / h) },
    ];
    // 1366 × 768 is sold as 16:9 without being exactly so.
    if (near[1] > 1e-9 && near[1] < 0.03) out.push({ label: { en: "Closest common ratio", es: "Proporción habitual más cercana" }, value: near[0].join(":") });
    if (nw < 0 || nh < 0) throw fail("The new size has to be greater than 0.", "El tamaño nuevo tiene que ser mayor que 0.");
    if (nw && nh) out.push(
      { label: { en: "Largest size that fits inside", es: "Tamaño máximo que cabe dentro" }, value: ((k) => `${short(w * k)} × ${short(h * k)}`)(Math.min(nw / w, nh / h)) },
      { label: { en: "Smallest size that covers it", es: "Tamaño mínimo que lo cubre" }, value: ((k) => `${short(w * k)} × ${short(h * k)}`)(Math.max(nw / w, nh / h)) },
    );
    else if (nw || nh) out.push({ label: { en: "New size", es: "Tamaño nuevo" }, value: nw ? `${short(nw)} × ${short((nw * h) / w)}` : `${short((nh * w) / h)} × ${short(nh)}` });
    return out;
  },
};
