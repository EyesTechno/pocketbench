import { fail } from "./fail.js";
import { shortNumber } from "./texts.js";

const BROWSER_SIZE = 16;

const TOKEN = new RegExp(
  [
    // Comments, quoted text and url() pass through untouched.
    /\/\*[^]*?(?:\*\/|$)/,
    /"(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'/,
    /url\([^)]*(?:\)|$)/,
    // These say where a value is.
    /@(?:media|import|custom-media)\b/,
    /[(){;]/,
    // A number, with its unit if it is one of these two.
    /(?<![\w.#-])([+-]?(?:\d+\.?\d*|\.\d+))(px|rem)?(?![\w.%-])/,
  ]
    .map(({ source }) => source)
    .join("|"),
  "gi",
);

export default {
  name: { en: "px to rem", es: "px a rem" },
  about: {
    en: "Convert pixels to rem, or back, in one value or a whole style sheet",
    es: "Pasa píxeles a rem, o al revés, en un valor o en toda una hoja de estilos",
  },
  category: "css",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Values or CSS", es: "Valores o CSS" },
      example: ".card {\n  padding: 12px 24px;\n  font-size: 18px;\n  border: 1px solid;\n}",
    },
    {
      id: "to",
      type: "select",
      label: { en: "Convert to", es: "Convertir a" },
      options: { rem: { en: "rem", es: "rem" }, px: { en: "px", es: "px" } },
    },
    {
      id: "root",
      type: "number",
      label: { en: "Pixels in 1rem", es: "Píxeles en 1rem" },
      value: "16",
      min: 1,
      step: "any",
    },
    {
      id: "keep",
      type: "checkbox",
      label: { en: "Leave 1px as it is", es: "Dejar 1px como está" },
      value: true,
    },
  ],

  run({ text, to, root, keep }) {
    const size = Number(root);
    if (!(size > 0 && size < Infinity)) {
      throw fail("Type how many pixels 1rem is, such as 16.", "Escribe cuántos píxeles son 1rem, por ejemplo 16.");
    }
    // Numbers without a unit only count when there is nothing but numbers.
    const isBare = /^[\s\d.+-]+$/.test(text);
    const other = to === "rem" ? "px" : "rem";
    let depth = 0;
    let isInMedia = false;
    return text.replace(TOKEN, (token, digits, unit) => {
      if (token === "(") depth++;
      if (token === ")") depth = Math.max(0, depth - 1);
      if (token[0] === "@") isInMedia = true;
      if (token === "{" || token === ";") isInMedia = false;
      if (digits === undefined) return token;

      const from = unit?.toLowerCase() || (isBare && other);
      const number = Number(digits);
      const isKept = keep && to === "rem" && Math.abs(number) === 1;
      if (from !== other || isKept) return token;
      // max(0, 1rem) is not valid CSS: inside a function zero needs its unit.
      if (!number) return depth ? `0${to}` : "0";
      // In a media query 1rem is the size the browser starts with, whatever the page sets on <html>.
      const rem = isInMedia ? BROWSER_SIZE : size;
      return shortNumber(to === "rem" ? number / rem : number * rem) + to;
    });
  },
};
