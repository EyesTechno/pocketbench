import { clamp, luminance, oklchToRgb, rgbToOklch, toHex, toOklch } from "./css-color.js";
import { element } from "./element.js";
import { fail } from "./fail.js";
import { parseColor } from "./parse-color.js";

const STEPS = {
  50: 0.97,
  100: 0.94,
  200: 0.885,
  300: 0.81,
  400: 0.72,
  500: 0.63,
  600: 0.54,
  700: 0.46,
  800: 0.39,
  900: 0.33,
  950: 0.25,
};

const MIDDLE = 0.6; // The lightness that takes the most color.
const ROUNDS = 30; // To find the most color that fits.
const SAME_CONTRAST = 0.179; // The luminance where black and white text can be read the same.

const fitsInScreen = (rgb) => rgb.every((channel) => channel >= -1e-4 && channel <= 1.0001);

// The same hue and lightness, with as much color as sRGB can show.
function fit(lightness, chroma, hue) {
  const wanted = oklchToRgb(lightness, chroma, hue);
  if (fitsInScreen(wanted)) return wanted;
  let low = 0;
  let high = chroma;
  for (let i = 0; i < ROUNDS; i++) {
    const middle = (low + high) / 2;
    if (fitsInScreen(oklchToRgb(lightness, middle, hue))) low = middle;
    else high = middle;
  }
  return oklchToRgb(lightness, low, hue);
}

// The ends of the scale carry less color, and the light one even less.
function chromaShare(lightness) {
  const fall = 3.2 * (lightness - MIDDLE) ** 2 * (lightness > MIDDLE ? 2 : 1);
  return Math.max(0.15, 1 - fall);
}

// A list of { step, color, isBase }. The color itself takes the step it is closest to.
function createScale(base) {
  const [lightness, chroma, hue] = rgbToOklch(base);
  const distance = (step) => Math.abs(STEPS[step] - lightness);
  const [closest] = Object.keys(STEPS).sort((a, b) => distance(a) - distance(b));
  return Object.entries(STEPS).map(([step, light]) => {
    if (step === closest) return { step, color: base, isBase: true };
    return { step, color: fit(light, chroma * chromaShare(light), hue), isBase: false };
  });
}

function drawScale(scale) {
  const boxes = scale.map(({ step, color }) => {
    const box = element("span", { textContent: step });
    box.style.background = toHex(color);
    box.style.color = luminance(color) > SAME_CONTRAST ? "#000" : "#fff";
    return box;
  });
  return element("div", { className: "scale" }, ...boxes);
}

export default {
  name: { en: "Color scale", es: "Escala de color" },
  about: {
    en: "Make eleven even shades of a color, from 50 to 950, as CSS variables",
    es: "Crea once tonos regulares de un color, del 50 al 950, como variables CSS",
  },
  category: "css",
  file: "colors.css",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Color", es: "Color" },
      example: "#3b82f6",
    },
    {
      id: "name",
      type: "text",
      label: { en: "Name", es: "Nombre" },
      value: "brand",
    },
    {
      id: "format",
      type: "select",
      label: { en: "Write as", es: "Escribir como" },
      options: { hex: { en: "Hex", es: "Hexadecimal" }, oklch: { en: "OKLCH", es: "OKLCH" } },
    },
  ],

  run({ text, name, format }, lang = "en") {
    if (!text.trim()) throw fail("Type a color.", "Escribe un color.");
    if (!/^[a-z_][\w-]*$/i.test(name.trim())) {
      throw fail(
        "The name can have letters, numbers and hyphens, and starts with a letter.",
        "El nombre puede tener letras, números y guiones, y empieza por una letra.",
      );
    }
    const { rgb, alpha } = parseColor(text);
    if (alpha < 1) throw fail("The color has to be solid.", "El color no puede ser transparente.");
    const scale = createScale(rgb.map((channel) => clamp(channel)));
    const write = format === "oklch" ? toOklch : toHex;
    const note = lang === "es" ? "el color que has escrito" : "the color you typed";
    const lines = scale.map(({ step, color, isBase }) => {
      const comment = isBase ? ` /* ${note} */` : "";
      return `  --${name.trim()}-${step}: ${write(color)};${comment}`;
    });
    return [
      {
        label: { en: "CSS variables", es: "Variables CSS" },
        value: `:root {\n${lines.join("\n")}\n}`,
        preview: () => drawScale(scale),
      },
    ];
  },
};
