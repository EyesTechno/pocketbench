import { fail } from "./fail.js";
import { compareWeights, readSelectors } from "./selector-parse.js";

export default {
  name: { en: "CSS specificity", es: "Especificidad de CSS" },
  about: {
    en: "See which selector wins, with :is(), :where(), :not() and :has()",
    es: "Mira qué selector gana, con :is(), :where(), :not() y :has()",
  },
  category: "css",
  fields: [
    {
      id: "text",
      type: "textarea",
      label: { en: "Selectors, one per line", es: "Selectores, uno por línea" },
      example: "#menu a:hover\nnav.main :is(li, .item) a\n:where(#menu) a",
    },
  ],

  run({ text }) {
    const lines = text.replace(/\/\*[^]*?\*\//g, " ").split(/\n+/);
    // The end of a line copied from a style sheet is not part of the selector.
    const lists = lines.map((line) => line.trim().replace(/[,{]$/, "")).filter(Boolean);
    const selectors = lists.flatMap(readSelectors);
    if (!selectors.length) throw fail("Type a selector.", "Escribe un selector.");
    // Later rules win a tie, so among equals the last one goes first.
    const sorted = selectors.reverse().sort((a, b) => compareWeights(b.weight, a.weight));
    return [
      {
        label: {
          en: "Strongest first (ids, classes, elements)",
          es: "De más a menos fuerte (id, clases, elementos)",
        },
        value: sorted.map((selector) => `${`(${selector.weight.join(", ")})`.padEnd(11)} ${selector.text}`).join("\n"),
      },
    ];
  },
};
