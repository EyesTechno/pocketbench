import { parseColor, toHex, toHsl, toOklch, toRgb } from "./css-color.js";

export default {
  name: { en: "Color converter", es: "Conversor de colores" },
  about: { en: "Convert a color between hex, RGB, HSL and OKLCH", es: "Convierte un color entre hexadecimal, RGB, HSL y OKLCH" },
  category: "css",
  fields: [{ id: "text", type: "text", label: { en: "Color", es: "Color" }, example: "#ff9d73" }],
  run({ text }) {
    const { rgb, alpha } = parseColor(text), hex = toHex(rgb, alpha);
    const outside = rgb.some((c) => c < -0.001 || c > 1.001);
    const preview = () => { const e = document.createElement("div"); e.className = "swatch"; e.style.setProperty("--color", hex); return e; };
    const near = outside ? { en: " (nearest: sRGB cannot show this color)", es: " (aproximado: sRGB no puede mostrar este color)" } : { en: "", es: "" };
    const part = (name, value) => ({ label: { en: name + near.en, es: name + near.es }, value });
    return [
      { ...part("Hex", hex), preview },
      part("RGB", toRgb(rgb, alpha)),
      part("HSL", toHsl(rgb, alpha)),
      { label: { en: "OKLCH", es: "OKLCH" }, value: toOklch(rgb, alpha) },
    ];
  },
};
