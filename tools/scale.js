import { luminance, oklchToRgb, parseColor, rgbToOklch, toHex, toOklch } from "./css-color.js";
import { fail } from "./fail.js";

const STEPS = { 50: 0.97, 100: 0.94, 200: 0.885, 300: 0.81, 400: 0.72, 500: 0.63, 600: 0.54, 700: 0.46, 800: 0.39, 900: 0.33, 950: 0.25 };
const inside = (rgb) => rgb.every((c) => c >= -1e-4 && c <= 1.0001);

// The same hue and lightness, with as much color as sRGB can show.
function fit(L, C, h) {
  if (inside(oklchToRgb(L, C, h))) return oklchToRgb(L, C, h);
  let low = 0, high = C;
  for (let i = 0; i < 30; i++) { const c = (low + high) / 2; if (inside(oklchToRgb(L, c, h))) low = c; else high = c; }
  return oklchToRgb(L, low, h);
}

export default {
  name: { en: "Color scale", es: "Escala de color" },
  about: { en: "Make eleven even shades of a color, from 50 to 950, as CSS variables", es: "Crea once tonos regulares de un color, del 50 al 950, como variables CSS" },
  category: "css",
  file: "colors.css",
  fields: [
    { id: "text", type: "text", label: { en: "Color", es: "Color" }, example: "#3b82f6" },
    { id: "name", type: "text", label: { en: "Name", es: "Nombre" }, value: "brand" },
    { id: "format", type: "select", label: { en: "Write as", es: "Escribir como" }, options: { hex: { en: "Hex", es: "Hexadecimal" }, oklch: { en: "OKLCH", es: "OKLCH" } } },
  ],
  run({ text, name, format }, lang = "en") {
    if (!text.trim()) throw fail("Type a color.", "Escribe un color.");
    if (!/^[a-z_][\w-]*$/i.test(name.trim())) throw fail("The name can have letters, numbers and hyphens, and starts with a letter.", "El nombre puede tener letras, números y guiones, y empieza por una letra.");
    const { rgb, alpha } = parseColor(text);
    if (alpha < 1) throw fail("The color has to be solid.", "El color no puede ser transparente.");
    const base = rgb.map((c) => Math.min(1, Math.max(0, c))), [L, C, h] = rgbToOklch(base);
    const near = Object.keys(STEPS).sort((a, b) => Math.abs(STEPS[a] - L) - Math.abs(STEPS[b] - L))[0];
    // The color itself takes the step it is closest to; the ends carry less color.
    const list = Object.entries(STEPS).map(([step, l]) => [step, step === near ? base : fit(l, C * Math.max(0.15, 1 - 3.2 * (l - 0.6) ** 2 * (l > 0.6 ? 2 : 1)), h)]);
    const write = format === "oklch" ? toOklch : toHex;
    const preview = () => {
      const box = document.createElement("div");
      box.className = "scale";
      for (const [step, c] of list) {
        const e = document.createElement("span");
        // 0.179 is where black and white text have the same contrast.
        e.textContent = step; e.style.background = toHex(c); e.style.color = luminance(c) > 0.179 ? "#000" : "#fff";
        box.append(e);
      }
      return box;
    };
    const note = lang === "es" ? "el color que has escrito" : "the color you typed";
    return [{ label: { en: "CSS variables", es: "Variables CSS" }, value: `:root {\n${list.map(([step, c]) => `  --${name.trim()}-${step}: ${write(c)};${step === near ? ` /* ${note} */` : ""}`).join("\n")}\n}`, preview }];
  },
};
