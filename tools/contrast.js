import { fail } from "./fail.js";
import { luminance, parseColor, toHex } from "./css-color.js";

const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (top, alpha, under) => top.map((c, i) => c * alpha + under[i] * (1 - alpha));
const solid = (rgb) => rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255) / 255);

export default {
  name: { en: "Contrast checker", es: "Comprobar el contraste" },
  about: { en: "Check that text can be read on its background, with the WCAG levels", es: "Comprueba que un texto se lee sobre su fondo, con los niveles de WCAG" },
  category: "css",
  fields: [
    { id: "text", type: "text", label: { en: "Text color", es: "Color del texto" }, example: "#767676" },
    { id: "back", type: "text", label: { en: "Background color", es: "Color del fondo" }, example: "#ffffff" },
  ],
  run({ text, back }, lang = "en") {
    if (!text.trim() || !back.trim()) throw fail("Type both colors.", "Escribe los dos colores.");
    const top = parseColor(text), under = parseColor(back);
    if (under.alpha < 1) throw fail("The background has to be solid: its contrast depends on what is behind.", "El fondo no puede ser transparente: el contraste depende de lo que haya detrás.");
    const b = solid(under.rgb), a = solid(mix(solid(top.rgb), top.alpha, b)), n = ratio(a, b);
    // Rounded down, so that 4.499 never looks like a pass.
    const shown = `${(Math.floor(n * 100 + 1e-9) / 100).toFixed(2)}:1`, es = lang === "es";
    const line = (name, min) => `${n >= min ? (es ? "Cumple" : "Pass") : es ? "No cumple" : "Fail"}  ${name} (${min}:1)`;
    const out = [
      { label: { en: "Contrast", es: "Contraste" }, value: shown, preview: () => {
        const e = document.createElement("div"); e.className = "sample";
        e.style.color = toHex(a); e.style.background = toHex(b);
        e.textContent = es ? "Así se lee este texto" : "This is how the text reads";
        return e;
      } },
      { label: { en: "WCAG 2 levels", es: "Niveles de WCAG 2" }, value: [
        line(es ? "AA, texto normal" : "AA, normal text", 4.5), line(es ? "AA, texto grande" : "AA, large text", 3), line(es ? "AA, iconos y bordes de controles" : "AA, icons and control borders", 3),
        line(es ? "AAA, texto normal" : "AAA, normal text", 7), line(es ? "AAA, texto grande" : "AAA, large text", 4.5),
      ].join("\n") },
    ];
    if (n < 4.5) {
      // The smallest move of the text towards black or white that reaches AA.
      const options = [[0, 0, 0], [1, 1, 1]].filter((end) => ratio(end, b) >= 4.5).map((end) => { for (let i = 1; i <= 255; i++) { const c = solid(mix(end, i / 255, a)); if (ratio(c, b) >= 4.5) return [i, c]; } });
      out.push({ label: { en: "Closest text color that passes AA", es: "Color de texto más parecido que cumple AA" }, value: toHex(options.sort((p, q) => p[0] - q[0])[0][1]) });
    }
    return out;
  },
};
