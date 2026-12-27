import { toHex, toHsl, toOklch, toRgb } from "./css-color.js";
import { element } from "./element.js";
import { parseColor } from "./parse-color.js";

export default {
  name: { en: "Color converter", es: "Conversor de colores" },
  about: {
    en: "Convert a color between hex, RGB, HSL and OKLCH",
    es: "Convierte un color entre hexadecimal, RGB, HSL y OKLCH",
  },
  category: "css",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Color", es: "Color" },
      example: "#ff9d73",
    },
  ],

  run({ text }) {
    const { rgb, alpha } = parseColor(text);
    const hex = toHex(rgb, alpha);
    const preview = () => {
      const swatch = element("div", { className: "swatch" });
      swatch.style.setProperty("--color", hex);
      return swatch;
    };
    const isOutside = rgb.some((channel) => channel < -0.001 || channel > 1.001);
    const near = isOutside
      ? {
          en: " (nearest: sRGB cannot show this color)",
          es: " (aproximado: sRGB no puede mostrar este color)",
        }
      : { en: "", es: "" };
    const part = (name, value) => ({ label: { en: name + near.en, es: name + near.es }, value });
    return [
      { ...part("Hex", hex), preview },
      part("RGB", toRgb(rgb, alpha)),
      part("HSL", toHsl(rgb, alpha)),
      { label: { en: "OKLCH", es: "OKLCH" }, value: toOklch(rgb, alpha) },
    ];
  },
};
