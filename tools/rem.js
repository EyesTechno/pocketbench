import { fail } from "./fail.js";

const short = (n) => String(Number(n.toFixed(4)));
// Comments, quoted text and url() pass through untouched.
const TOKEN = /\/\*[^]*?(?:\*\/|$)|"(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'|url\([^)]*(?:\)|$)|@(?:media|import|custom-media)\b|[(){;]|(?<![\w.#-])([+-]?(?:\d+\.?\d*|\.\d+))(px|rem)?(?![\w.%-])/gi;

export default {
  name: { en: "px to rem", es: "px a rem" },
  about: { en: "Convert pixels to rem, or back, in one value or a whole style sheet", es: "Pasa píxeles a rem, o al revés, en un valor o en toda una hoja de estilos" },
  category: "css",
  fields: [
    { id: "text", type: "textarea", label: { en: "Values or CSS", es: "Valores o CSS" }, example: ".card {\n  padding: 12px 24px;\n  font-size: 18px;\n  border: 1px solid;\n}" },
    { id: "to", type: "select", label: { en: "Convert to", es: "Convertir a" }, options: { rem: { en: "rem", es: "rem" }, px: { en: "px", es: "px" } } },
    { id: "root", type: "number", label: { en: "Pixels in 1rem", es: "Píxeles en 1rem" }, value: "16", min: 1, step: "any" },
    { id: "keep", type: "checkbox", label: { en: "Leave 1px as it is", es: "Dejar 1px como está" }, value: true },
  ],
  run({ text, to, root, keep }) {
    const size = Number(root);
    if (!(size > 0 && size < Infinity)) throw fail("Type how many pixels 1rem is, such as 16.", "Escribe cuántos píxeles son 1rem, por ejemplo 16.");
    // Numbers without a unit only count when there is nothing but numbers.
    const bare = /^[\s\d.+-]+$/.test(text);
    // In a media query 1rem is the size the browser starts with, whatever the page sets on <html>.
    let depth = 0, media = false;
    return text.replace(TOKEN, (all, number, unit) => {
      if (all === "(") depth++;
      if (all === ")") depth = Math.max(0, depth - 1);
      if (all[0] === "@") media = true;
      if (all === "{" || all === ";") media = false;
      if (number === undefined) return all;
      const from = unit?.toLowerCase() || (bare && (to === "rem" ? "px" : "rem")), n = Number(number), one = media ? 16 : size;
      if (!from || from === to || (keep && to === "rem" && Math.abs(n) === 1)) return all;
      return n ? `${short(to === "rem" ? n / one : n * one)}${to}` : depth ? `0${to}` : "0"; // max(0, 1rem) is not valid CSS: inside a function zero needs its unit.
    });
  },
};
