import { element } from "./element.js";
import { fail } from "./fail.js";

// What can come before the image: a declaration, comments and a DOCTYPE.
const PROLOGUE = /^\uFEFF?(?:<\?xml[^]*?\?>|<!--[^]*?-->|<!DOCTYPE[^>[]*>|\s+)+/i;

// Outside a browser nothing can tell.
function isBroken(svg) {
  if (typeof DOMParser === "undefined") return false;
  return !!new DOMParser().parseFromString(svg, "image/svg+xml").querySelector("parsererror");
}

export default {
  name: { en: "SVG to CSS", es: "SVG a CSS" },
  about: {
    en: "Put an SVG image inside a style sheet or an address, without Base64",
    es: "Mete una imagen SVG en una hoja de estilos o una dirección, sin Base64",
  },
  category: "css",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "SVG", es: "SVG" },
      example:
        '<svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#b3401f" stroke-width="3">\n  ' +
        '<circle cx="12" cy="12" r="9"/>\n  <path d="m8 12 3 3 5-6"/>\n</svg>',
    },
  ],

  run({ text }) {
    let svg = text.trim().replace(PROLOGUE, "");
    if (!/^<svg(?=[\s>/])[^]*(<\/svg|\/)\s*>$/.test(svg)) {
      throw fail("Paste a whole image, from <svg to </svg>.", "Pega la imagen entera, desde <svg hasta </svg>.");
    }
    // Without its namespace a browser does not show it as an image.
    if (!/^<svg\b[^>]*\sxmlns\s*=/.test(svg)) svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    if (isBroken(svg)) {
      throw fail(
        "This SVG has a mistake: check that every tag and quote is closed.",
        "Este SVG tiene un error: comprueba que se cierran todas las etiquetas y comillas.",
      );
    }
    svg = svg.replace(/\s*[\r\n]\s*/g, " ");
    // Only the quotes of attributes: the ones in the text are part of the image.
    if (!svg.includes("'")) {
      svg = svg.replace(/<[\p{L}_][^<>"]*(?:"[^"]*"[^<>"]*)*>/gu, (tag) => tag.replace(/"/g, "'"));
    }
    const encoded = svg
      .toWellFormed()
      .replace(/[^\w\s.,:;=/'!$&*+~@-]|[^\x20-\x7e]/gu, encodeURIComponent)
      .replace(/ {2,}/g, " ");
    const uri = `data:image/svg+xml,${encoded}`;
    const preview = () => element("img", { src: uri, alt: "", className: "picture" });
    return [
      { label: { en: "CSS", es: "CSS" }, value: `background-image: url("${uri}");`, preview },
      { label: { en: "Data address", es: "Dirección de datos" }, value: uri },
    ];
  },
};
