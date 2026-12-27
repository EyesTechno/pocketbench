import { fail } from "./fail.js";

// A letter of a name, or a character written with a backslash, such as \31.
const ESCAPED = /\\(?:[\da-f]{1,6}\s?|[^\n])/.source;
const START = `${/[a-z_\u0080-\uffff]/.source}|${ESCAPED}`;
const REST = `${/[\w\u0080-\uffff-]/.source}|${ESCAPED}`;
const NAME = new RegExp(`^(?:--|-?(?:${START}))(?:${REST})*`, "i");
const ID = new RegExp(`^(?:${REST})+`, "i");
const ATTRIBUTE = /^\[(?:"(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'|[^\]"'])+\]/;

const OLD = /^(before|after|first-line|first-letter)$/; // Pseudo-elements that also work with one colon.
// These weigh the same as the strongest selector that they have inside.
const ONLY_INSIDE = /^(is|not|has|where|matches)$/;
const WITH_SELECTORS = /^(is|not|has|where|matches|-webkit-any|-moz-any|host|host-context|slotted|cue)$/;
// With * for a name, these parts of a view transition weigh nothing.
const ANY_TRANSITION = /^::view-transition-(?:group|group-children|image-pair|old|new)\(\s*\*\s*\)$/i;
const DEEPEST = 50;

// The weight of a selector: how many ids, classes and elements it has.
const NOTHING = [0, 0, 0];
const ONE_ID = [1, 0, 0];
const ONE_CLASS = [0, 1, 0];
const ONE_ELEMENT = [0, 0, 1];

const add = (a, b) => a.map((count, i) => count + b[i]);
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const strongest = (weights) => weights.reduce((a, b) => (compare(a, b) >= 0 ? a : b), NOTHING);

// Returns each selector of a list as { text, weight }.
function readSelectors(css) {
  let at = 0;
  const wrong = () => {
    const near = css.slice(at, at + 20);
    if (!near) return fail("The selector is not finished.", "El selector no está terminado.");
    return fail(`Not a valid selector near "${near}".`, `El selector no es válido cerca de «${near}».`);
  };
  const match = (regex, longest) => {
    const found = regex.exec(css.slice(at, at + longest));
    if (!found) throw wrong();
    at += found[0].length;
    return found[0];
  };
  const name = () => match(NAME, 1000).toLowerCase();

  // What goes in the brackets of a pseudo-class. Returns the weight that it adds.
  function argument(id) {
    at++;
    const [before] = (/^nth-(last-)?child$/.test(id) && /^[^()]*?\sof\s+/i.exec(css.slice(at, at + 200))) || [];
    if (before) at += before.length;
    let weight = NOTHING;
    if (before || WITH_SELECTORS.test(id)) {
      const inside = strongest(list().map((selector) => selector.weight));
      if (id !== "where") weight = inside;
    } else {
      const close = css.indexOf(")", at);
      at = close < 0 ? css.length : close;
    }
    if (css[at] !== ")") throw wrong();
    at++;
    return weight;
  }

  function pseudo() {
    const start = at;
    const isElement = css[at + 1] === ":";
    at += isElement ? 2 : 1;
    const id = name();
    const inside = css[at] === "(" ? argument(id) : NOTHING;
    if (ANY_TRANSITION.test(css.slice(start, at))) return NOTHING;
    if (isElement || OLD.test(id)) return add(ONE_ELEMENT, inside);
    return ONLY_INSIDE.test(id) ? inside : add(ONE_CLASS, inside);
  }

  // An element, which can have a namespace, as in svg|a.
  function element() {
    name();
    if (css[at] === "|" && css[at + 1] !== "=") {
      at++;
      if (css[at] === "*") at++;
      else name();
    }
    return ONE_ELEMENT;
  }

  // One piece of a selector. Returns its weight.
  function piece() {
    const first = css[at];
    if (first === ":") return pseudo();
    if (first === "[") {
      match(ATTRIBUTE, 5000);
      return ONE_CLASS;
    }
    if (first === "&") {
      throw fail(
        "The weight of & depends on the rule around it. Replace it with that selector inside :is().",
        "El peso de & depende de la regla que lo rodea. Cámbialo por ese selector dentro de :is().",
      );
    }
    if (!"#.*".includes(first)) return element();
    at++;
    if (first === "*") return NOTHING;
    if (first === "#") {
      match(ID, 1000);
      return ONE_ID;
    }
    name();
    return ONE_CLASS;
  }

  let depth = 0;
  // Reads a list of selectors to the end or to the ")" that closes it.
  function list() {
    if (depth > DEEPEST) {
      throw fail("Those selectors are nested too deeply.", "Esos selectores están demasiado anidados.");
    }
    depth++;
    const selectors = [];
    let start = at;
    let weight = NOTHING;
    let isEmpty = true;
    let needsMore = false; // After a ">", "+" or "~".
    const end = () => {
      if (isEmpty || needsMore) throw wrong();
      selectors.push({ text: css.slice(start, at).trim(), weight });
    };
    while (at < css.length && css[at] !== ")") {
      if (css[at] === ",") {
        end();
        at++;
        start = at;
        weight = NOTHING;
        isEmpty = true;
      } else if (/\s/.test(css[at])) {
        at++;
      } else if (/[>+~]/.test(css[at])) {
        if (needsMore && !isEmpty) throw wrong();
        needsMore = true;
        at++;
      } else {
        weight = add(weight, piece());
        isEmpty = false;
        needsMore = false;
      }
    }
    end();
    depth--;
    return selectors;
  }

  const selectors = list();
  if (at < css.length) throw fail("There is a closing parenthesis too many.", "Sobra un paréntesis de cierre.");
  return selectors;
}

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
    const sorted = selectors.reverse().sort((a, b) => compare(b.weight, a.weight));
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
