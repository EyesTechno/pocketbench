import { clamp, luminance, toHex } from "./css-color.js";
import { element } from "./element.js";
import { fail } from "./fail.js";
import { parseColor } from "./parse-color.js";

const AA = 4.5;

const LEVELS = [
  { min: AA, en: "AA, normal text", es: "AA, texto normal" },
  { min: 3, en: "AA, large text", es: "AA, texto grande" },
  { min: 3, en: "AA, icons and control borders", es: "AA, iconos y bordes de controles" },
  { min: 7, en: "AAA, normal text", es: "AAA, texto normal" },
  { min: 4.5, en: "AAA, large text", es: "AAA, texto grande" },
];

const TEXT = {
  en: { pass: "Pass", fail: "Fail", sample: "This is how the text reads" },
  es: { pass: "Cumple", fail: "No cumple", sample: "Así se lee este texto" },
};

const BLACK = [0, 0, 0];
const WHITE = [1, 1, 1];

function ratio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (light + 0.05) / (dark + 0.05);
}

const mix = (top, alpha, under) => top.map((channel, i) => channel * alpha + under[i] * (1 - alpha));

// The color that a screen shows, with channels of 8 bits.
const solid = (rgb) => rgb.map((channel) => Math.round(clamp(channel) * 255) / 255);

// The smallest move of the text towards black or white that reaches AA.
function closestThatPasses(text, back) {
  const moves = [BLACK, WHITE]
    .filter((end) => ratio(end, back) >= AA)
    .map((end) => {
      for (let steps = 1; steps <= 255; steps++) {
        const color = solid(mix(end, steps / 255, text));
        if (ratio(color, back) >= AA) return { steps, color };
      }
    });
  return moves.sort((a, b) => a.steps - b.steps)[0].color;
}

function sample(text, back, lang) {
  const box = element("div", { className: "sample", textContent: TEXT[lang].sample });
  box.style.color = toHex(text);
  box.style.background = toHex(back);
  return box;
}

export default {
  name: { en: "Contrast checker", es: "Comprobar el contraste" },
  about: {
    en: "Check that text can be read on its background, with the WCAG levels",
    es: "Comprueba que un texto se lee sobre su fondo, con los niveles de WCAG",
  },
  category: "css",
  fields: [
    {
      id: "text",
      type: "text",
      label: { en: "Text color", es: "Color del texto" },
      example: "#767676",
    },
    {
      id: "back",
      type: "text",
      label: { en: "Background color", es: "Color del fondo" },
      example: "#ffffff",
    },
  ],

  run({ text, back }, lang = "en") {
    if (!text.trim() || !back.trim()) throw fail("Type both colors.", "Escribe los dos colores.");
    const top = parseColor(text);
    const under = parseColor(back);
    if (under.alpha < 1) {
      throw fail(
        "The background has to be solid: its contrast depends on what is behind.",
        "El fondo no puede ser transparente: el contraste depende de lo que haya detrás.",
      );
    }
    const backColor = solid(under.rgb);
    const textColor = solid(mix(solid(top.rgb), top.alpha, backColor));
    const contrast = ratio(textColor, backColor);
    // Rounded down, so that 4.499 never looks like a pass.
    const shown = (Math.floor(contrast * 100 + 1e-9) / 100).toFixed(2);
    const levels = LEVELS.map((level) => {
      const result = contrast >= level.min ? TEXT[lang].pass : TEXT[lang].fail;
      return `${result}  ${level[lang]} (${level.min}:1)`;
    });
    const parts = [
      {
        label: { en: "Contrast", es: "Contraste" },
        value: `${shown}:1`,
        preview: () => sample(textColor, backColor, lang),
      },
      { label: { en: "WCAG 2 levels", es: "Niveles de WCAG 2" }, value: levels.join("\n") },
    ];
    if (contrast < AA) {
      parts.push({
        label: {
          en: "Closest text color that passes AA",
          es: "Color de texto más parecido que cumple AA",
        },
        value: toHex(closestThatPasses(textColor, backColor)),
      });
    }
    return parts;
  },
};
