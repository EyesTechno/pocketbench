import { fail } from "./fail.js";

const LIMIT = 2e6;

export default {
  name: { en: "CSS formatter", es: "Formatear CSS" },
  about: {
    en: "Put CSS in order, with a line for each thing, or minify it, without changing what it does",
    es: "Ordena CSS, con una línea para cada cosa, o minifícalo, sin cambiar lo que hace",
  },
  category: "css",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "CSS", es: "CSS" },
      example:
        "/* Cards */.card,.card>a:hover{margin:0 auto;color:#ff6600;transition:color .2s,opacity .2s}" +
        "@media (min-width:600px){.card{width:calc(100% - 2rem);padding:0.5rem 1rem!important}}",
    },
    {
      id: "indent",
      type: "select",
      label: { en: "Result", es: "Resultado" },
      options: {
        2: { en: "With 2 spaces", es: "Con 2 espacios" },
        4: { en: "With 4 spaces", es: "Con 4 espacios" },
        tab: { en: "With tabs", es: "Con tabuladores" },
        none: { en: "Minified", es: "Minificado" },
      },
    },
  ],
  file: ({ indent }) => (indent === "none" ? "styles.min.css" : "styles.css"),

  async run({ text, indent }) {
    if (!text.trim()) throw fail("Paste some CSS.", "Pega algo de CSS.");
    if (text.length > LIMIT) {
      throw fail(
        "This text is too long: the limit is 2,000,000 characters.",
        "Este texto es demasiado largo: el límite son 2.000.000 de caracteres.",
      );
    }
    // The CSS of a page comes with its element.
    const css = text.replace(/^\s*<style[^>]*>([^]*)<\/style>\s*$/i, "$1");
    const { format } = await import("./css-format.js");
    const tab = indent === "tab" ? "\t" : " ".repeat(Number(indent) || 0);
    const result = format(css, indent === "none" ? null : tab);
    if (indent !== "none") return result;
    const saved = Math.max(0, Math.round((1 - result.length / css.length) * 100));
    return [{ label: { en: `${saved}% smaller`, es: `${saved} % menos` }, value: result }];
  },
};
