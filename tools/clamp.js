import { fail } from "./fail.js";
import { shortNumber } from "./texts.js";

const NAMES = ["low", "high", "from", "to", "root"];
const COMMON_WIDTHS = [320, 480, 768, 1024, 1440, 1920];

export default {
  name: { en: "Fluid clamp()", es: "Tamaño fluido con clamp()" },
  about: {
    en: "Make a CSS size that grows with the screen between two limits",
    es: "Crea un tamaño CSS que crece con la pantalla entre dos límites",
  },
  category: "css",
  fields: [
    {
      id: "low",
      type: "number",
      label: { en: "Size on the narrow screen (px)", es: "Tamaño en la pantalla estrecha (px)" },
      value: "16",
      step: "any",
    },
    {
      id: "high",
      type: "number",
      label: { en: "Size on the wide screen (px)", es: "Tamaño en la pantalla ancha (px)" },
      value: "24",
      step: "any",
    },
    {
      id: "from",
      type: "number",
      label: { en: "Narrow screen (px)", es: "Pantalla estrecha (px)" },
      value: "360",
      min: 1,
      step: "any",
    },
    {
      id: "to",
      type: "number",
      label: { en: "Wide screen (px)", es: "Pantalla ancha (px)" },
      value: "1240",
      min: 1,
      step: "any",
    },
    {
      id: "root",
      type: "number",
      label: { en: "Pixels in 1rem", es: "Píxeles en 1rem" },
      value: "16",
      min: 1,
      step: "any",
    },
  ],

  run(values) {
    const [low, high, from, to, root] = NAMES.map((name) => (values[name] === "" ? NaN : Number(values[name])));

    if (![low, high, from, to, root].every(Number.isFinite)) {
      throw fail("Fill in every number.", "Rellena todos los números.");
    }
    if (root <= 0 || from <= 0 || to <= from) {
      throw fail(
        "The wide screen has to be wider than the narrow one.",
        "La pantalla ancha tiene que ser mayor que la estrecha.",
      );
    }
    const slope = (high - low) / (to - from);
    const base = low - slope * from;
    const toRem = (pixels) => `${shortNumber(pixels / root)}rem`;
    const [min, max] = [low, high].sort((a, b) => a - b);
    const sizeAt = (width) => Math.min(max, Math.max(min, base + slope * width));
    const sign = slope < 0 ? "-" : "+";
    const middle = `${toRem(base)} ${sign} ${shortNumber(Math.abs(slope) * 100)}vw`;
    const widths = [...new Set([...COMMON_WIDTHS, from, to])].sort((a, b) => a - b);
    const sizes = widths.map((width) => `${`${shortNumber(width)}px`.padEnd(8)} ${shortNumber(sizeAt(width))}px`);
    return [
      {
        label: { en: "CSS", es: "CSS" },
        value: slope ? `clamp(${toRem(min)}, ${middle}, ${toRem(max)})` : toRem(low),
      },
      { label: { en: "Size at each screen width", es: "Tamaño en cada ancho de pantalla" }, value: sizes.join("\n") },
    ];
  },
};
