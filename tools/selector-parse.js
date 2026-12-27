// Reads CSS selectors and counts what each one weighs.
import { fail } from "./fail.js";
import { TextReader } from "./text-reader.js";

// A letter of a name, or a character written with a backslash, such as \31.
const ESCAPED = /\\(?:[\da-f]{1,6}\s?|[^\n])/.source;
const START = `${/[a-z_\u0080-\uffff]/.source}|${ESCAPED}`;
const REST = `${/[\w\u0080-\uffff-]/.source}|${ESCAPED}`;
const NAME = new RegExp(`(?:--|-?(?:${START}))(?:${REST})*`, "iy");
const ID = new RegExp(`(?:${REST})+`, "iy");
const ATTRIBUTE = /\[(?:"(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'|[^\]"'])+\]/y;
const OF = /[^()]*?\sof\s+/iy; // From the ( of :nth-child(2n+1 of .a) to its selectors.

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
export const compareWeights = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const strongest = (weights) => weights.reduce((a, b) => (compareWeights(a, b) >= 0 ? a : b), NOTHING);

// The methods with the name of a piece of a selector read it and return its weight.
class SelectorReader extends TextReader {
  #depth = 0;

  // Reads selectors to the end or to the ")" that closes them. Returns each one as { text, weight }.
  readList() {
    if (this.#depth > DEEPEST) {
      throw fail("Those selectors are nested too deeply.", "Esos selectores están demasiado anidados.");
    }
    this.#depth++;
    const selectors = [];
    do selectors.push(this.readSelector());
    while (this.take(","));
    this.#depth--;
    return selectors;
  }

  readSelector() {
    const start = this.at;
    let weight = NOTHING;
    let isEmpty = true;
    let needsMore = false; // After a ">", "+" or "~".
    while (!this.isOver && !"),".includes(this.character)) {
      if (this.match(/\s+/y)) continue;
      if (/[>+~]/.test(this.character)) {
        if (needsMore && !isEmpty) throw this.invalid();
        needsMore = true;
        this.at++;
      } else {
        weight = add(weight, this.piece());
        isEmpty = false;
        needsMore = false;
      }
    }
    if (isEmpty || needsMore) throw this.invalid();
    return { text: this.text.slice(start, this.at).trim(), weight };
  }

  piece() {
    if (this.character === ":") return this.pseudo();
    if (this.character === "[") return this.expect(ATTRIBUTE) && ONE_CLASS;
    if (this.character === "&") {
      throw fail(
        "The weight of & depends on the rule around it. Replace it with that selector inside :is().",
        "El peso de & depende de la regla que lo rodea. Cámbialo por ese selector dentro de :is().",
      );
    }
    if (this.take("*")) return NOTHING;
    if (this.take("#")) return this.expect(ID) && ONE_ID;
    if (this.take(".")) return this.expect(NAME) && ONE_CLASS;
    return this.element();
  }

  // It can have a namespace, as in svg|a.
  element() {
    this.expect(NAME);
    const hasNamespace = this.character === "|" && this.text[this.at + 1] !== "=";
    if (hasNamespace) {
      this.at++;
      if (!this.take("*")) this.expect(NAME);
    }
    return ONE_ELEMENT;
  }

  pseudo() {
    const start = this.at;
    const isElement = this.take("::");
    if (!isElement) this.at++;
    const name = this.expect(NAME).toLowerCase();
    const inside = this.take("(") ? this.argument(name) : NOTHING;
    if (ANY_TRANSITION.test(this.text.slice(start, this.at))) return NOTHING;
    if (isElement || OLD.test(name)) return add(ONE_ELEMENT, inside);
    return ONLY_INSIDE.test(name) ? inside : add(ONE_CLASS, inside);
  }

  // What goes in the brackets of the pseudo-class `name`.
  argument(name) {
    const hasSelectors = WITH_SELECTORS.test(name) || (/^nth-(last-)?child$/.test(name) && this.match(OF));
    let weight = NOTHING;
    if (hasSelectors) {
      weight = strongest(this.readList().map((selector) => selector.weight));
    } else {
      const close = this.text.indexOf(")", this.at);
      this.at = close < 0 ? this.text.length : close;
    }
    if (!this.take(")")) throw this.invalid();
    return name === "where" ? NOTHING : weight;
  }

  // Moves over what has to be here, and returns it.
  expect(regex) {
    const found = this.match(regex);
    if (!found) throw this.invalid();
    return found[0];
  }

  invalid() {
    const near = this.text.slice(this.at, this.at + 20);
    if (!near) return fail("The selector is not finished.", "El selector no está terminado.");
    return fail(`Not a valid selector near "${near}".`, `El selector no es válido cerca de «${near}».`);
  }
}

// Returns each selector of a list as { text, weight }.
export function readSelectors(css) {
  const reader = new SelectorReader(css);
  const selectors = reader.readList();
  if (!reader.isOver) throw fail("There is a closing parenthesis too many.", "Sobra un paréntesis de cierre.");
  return selectors;
}
