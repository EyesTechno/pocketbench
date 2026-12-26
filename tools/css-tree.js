// Groups the pieces of CSS in rules and declarations, as a browser does: https://drafts.csswg.org/css-syntax/#parsing
import { failAt, split } from "./css-split.js";

const DEEPEST = 100;
const CLOSES = { "(": ")", "[": "]", "{": "}" };

const NOT_CLOSED = ["This does not close.", "Esto no se cierra."];
const CLOSES_NOTHING = ["This closes something that is not open.", "Esto cierra algo que no está abierto."];
const TOO_DEEP = ["There are too many blocks inside others.", "Hay demasiados bloques dentro de otros."];
const OUTSIDE = [
  "This is outside any rule, and a browser would also ignore the rule after it.",
  "Esto está fuera de las reglas, y un navegador ignoraría también la regla siguiente.",
];

const isBlank = ({ kind }) => kind === "space" || kind === "comment";
export const opens = ({ kind }) => kind === "open" || kind === "function";
export const isCustom = (name) => name.startsWith("--");

export function trim(tokens) {
  const start = tokens.findIndex(({ kind }) => kind !== "space");
  const end = tokens.findLastIndex(({ kind }) => kind !== "space");
  return tokens.slice(start, end + 1);
}

// The nodes are { type, start, isApart, isBeside } and what each type has:
// - rule: `prelude` (its selector or its at-rule) and `children`.
// - statement: `prelude`, an at-rule without a block, such as @import.
// - declaration: `name` and `value`, or only `value` if it has no colon.
// - comment: `text`.
class Reader {
  #text;
  #tokens;
  #at = 0;

  constructor(text) {
    this.#text = text;
    this.#tokens = split(text);
  }

  read() {
    const strays = [];
    const nodes = this.#block(0, strays);
    const declaration = nodes.find(({ type }) => type === "declaration");
    const hasRules = nodes.some(({ type }) => type === "rule" || type === "statement");
    // Declarations alone are fine: they come from a style attribute or from the tools of a browser.
    const wrong = strays[0] ?? declaration?.start;
    if (hasRules && wrong !== undefined) throw this.#fail(Math.min(wrong, declaration?.start ?? wrong), OUTSIDE);
    return nodes;
  }

  #fail(at, message) {
    return failAt(this.#text, at, message);
  }

  // Reads until the } that closes the block, or until the end at the first level. `strays` gets where each ; that ends
  // nothing is.
  #block(depth, strays) {
    if (depth > DEEPEST) throw this.#fail(this.#tokens[this.#at - 1].at, TOO_DEEP);
    const nodes = [];
    const opening = this.#tokens[this.#at - 1];
    let lines = Infinity; // The line breaks since the last node.
    while (this.#at < this.#tokens.length) {
      const token = this.#tokens[this.#at];
      if (token.kind === "space") {
        lines = token.value.split("\n").length - 1;
        this.#at++;
        continue;
      }
      if (token.value === "}") {
        if (!depth) throw this.#fail(token.at, CLOSES_NOTHING);
        this.#at++;
        return nodes;
      }
      if (token.value === ";") {
        strays.push(token.at);
        this.#at++;
        continue;
      }
      const place = { start: token.at, isApart: lines > 1, isBeside: lines === 0 };
      nodes.push({ ...place, ...this.#node(depth) });
      lines = 0;
    }
    if (depth) throw this.#fail(opening.at, NOT_CLOSED);
    return nodes;
  }

  #node(depth) {
    const first = this.#tokens[this.#at];
    if (first.kind === "comment") {
      this.#at++;
      return { type: "comment", text: first.value };
    }
    if (first.kind === "name" && isCustom(first.value)) {
      const colon = this.#nextSolid(this.#at + 1);
      if (this.#tokens[colon]?.value === ":") return this.#customProperty(first.value, colon + 1);
    }
    const tokens = trim(this.#until(["{", ";", "}"]));
    if (this.#tokens[this.#at]?.value === "{") {
      this.#at++;
      return { type: "rule", prelude: tokens, children: this.#block(depth + 1, []) };
    }
    this.#skip(";");
    if (first.kind === "at") return { type: "statement", prelude: tokens };
    const colon = tokens.findIndex(({ value }) => value === ":");
    if (colon < 0) return { type: "declaration", value: tokens };
    // The space at the start stays, because it can have a line break.
    return { type: "declaration", name: trim(tokens.slice(0, colon)), value: tokens.slice(colon + 1) };
  }

  // A custom property keeps its value as it is: a script can read it, spaces and blocks included.
  #customProperty(name, start) {
    this.#at = start;
    const value = this.#until([";", "}"])
      .map((token) => token.value)
      .join("")
      .trim();
    this.#skip(";");
    return { type: "declaration", name: [{ kind: "name", value: name }], custom: value };
  }

  #nextSolid(at) {
    let next = at;
    while (next < this.#tokens.length && isBlank(this.#tokens[next])) next++;
    return next;
  }

  #skip(value) {
    if (this.#tokens[this.#at]?.value === value) this.#at++;
  }

  // The tokens until one of these, without counting what is between brackets.
  #until(ends) {
    const tokens = [];
    const open = [];
    for (; this.#at < this.#tokens.length; this.#at++) {
      const token = this.#tokens[this.#at];
      if (!open.length && ends.includes(token.value)) return tokens;
      if (opens(token)) open.push(token);
      if (token.kind === "close") {
        const last = open.pop();
        if (!last) throw this.#fail(token.at, CLOSES_NOTHING);
        if (CLOSES[last.value.at(-1)] !== token.value) throw this.#fail(last.at, NOT_CLOSED);
      }
      tokens.push(token);
    }
    if (open.length) throw this.#fail(open[0].at, NOT_CLOSED);
    return tokens;
  }
}

export const parse = (text) => new Reader(text).read();
