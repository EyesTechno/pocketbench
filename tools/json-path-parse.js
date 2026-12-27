// Reads a JSONPath as in RFC 9535, without the functions match() and search().
import { fail } from "./fail.js";
import { parseJson } from "./parse-json.js";
import { TextReader } from "./text-reader.js";

// What each function takes.
const FUNCTIONS = { length: "value", count: "nodes", value: "nodes" };
const NOT_SUPPORTED = ["match", "search"];
const CONSTANTS = new Map([
  ["true", true],
  ["false", false],
  ["null", null],
]);
const ESCAPES = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", "/": "/", "\\": "\\" };
// "u00e9", or the two halves of a character that needs them: "ud83d\ude00".
const UNICODE = /u(?:[Dd][89ABab][0-9A-Fa-f]{2}\\u[Dd][C-Fc-f][0-9A-Fa-f]{2}|(?![Dd][89A-Fa-f])[0-9A-Fa-f]{4})/y;
const SPACES = /[ \t\n\r]*/y;
const INTEGER = /-?(?:0|[1-9]\d*)(?!\d)/y;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?/y;
const NAME = /[A-Za-z_\u0080-\u{10ffff}][\w\u0080-\u{10ffff}]*/uy;
const WORD = /[a-z][a-z_0-9]*/y;
const COMPARISON = /[=!<>]=|[<>]/y;

const isQuote = (character) => character === "'" || character === '"';

// Whether a path finds one value at most, as $.a[0] does.
const isSingle = (path) =>
  path.every(({ deep, list }) => !deep && list.length === 1 && ["name", "index"].includes(list[0].type));
const findsMany = (item) => item.type === "query" && !item.single;

class PathParser extends TextReader {
  parse() {
    this.#need("$");
    const path = this.#readSegments();
    if (!this.isOver) throw this.#invalid();
    return path;
  }

  #invalid(place = this.at) {
    const seen = this.text.slice(place, place + 10);
    if (!seen) return fail("The path ends too soon.", "La ruta termina antes de tiempo.");
    return fail(
      `The path is not valid at position ${place + 1}: ${seen}`,
      `La ruta no es válida en la posición ${place + 1}: ${seen}`,
    );
  }

  #need(part) {
    if (!this.take(part)) throw this.#invalid();
  }

  #skipSpaces() {
    this.match(SPACES);
  }

  // Takes a part and the spaces around it. If it is not there, it stays in the same place.
  #takeWithSpaces(part) {
    const back = this.at;
    this.#skipSpaces();
    if (!this.take(part)) {
      this.at = back;
      return false;
    }
    this.#skipSpaces();
    return true;
  }

  #readSegments() {
    const segments = [];
    for (let segment = this.#readSegment(); segment; segment = this.#readSegment()) segments.push(segment);
    return segments;
  }

  // ".name", "..name", ".*" or "[...]". If there is none, it returns null and stays in the same place.
  #readSegment() {
    const back = this.at;
    this.#skipSpaces();
    const deep = this.take("..");
    if (this.take("[")) return { deep, list: this.#readSelectors() };
    if (!deep && !this.take(".")) {
      this.at = back;
      return null;
    }
    if (this.take("*")) return { deep, list: [{ type: "all" }] };
    const [name] = this.match(NAME) ?? [];
    if (!name) throw this.#invalid();
    return { deep, list: [{ type: "name", name }] };
  }

  // The rest of [1, 'name'], after the first bracket.
  #readSelectors() {
    const list = [];
    do {
      this.#skipSpaces();
      list.push(this.#readSelector());
      this.#skipSpaces();
    } while (this.take(","));
    this.#need("]");
    return list;
  }

  // One of the parts between brackets: *, 'name', ?filter, 3 or 1:5:2.
  #readSelector() {
    if (this.take("*")) return { type: "all" };
    if (isQuote(this.character)) return { type: "name", name: this.#readText() };
    if (this.take("?")) {
      this.#skipSpaces();
      return { type: "filter", test: this.#readOr() };
    }
    const start = this.#readInteger();
    if (this.#takeWithSpaces(":")) return this.#readSlice(start);
    if (start === undefined) throw this.#invalid();
    return { type: "index", index: start };
  }

  // The rest of 1:5:2, after the first colon.
  #readSlice(start) {
    const end = this.#readInteger();
    const step = this.#takeWithSpaces(":") ? this.#readInteger() : undefined;
    return { type: "slice", start, end, step: step ?? 1 };
  }

  #readInteger() {
    const start = this.at;
    const [written] = this.match(INTEGER) ?? [];
    if (written === undefined) return undefined;
    if (written === "-0" || !Number.isSafeInteger(Number(written))) throw this.#invalid(start);
    return Number(written);
  }

  #readText() {
    const quote = this.character;
    this.at++;
    let value = "";
    while (!this.take(quote)) {
      const { character } = this;
      if (character === undefined || character < " ") throw this.#invalid();
      this.at++;
      value += character === "\\" ? this.#readEscape(quote) : character;
    }
    return value;
  }

  // What comes after a backslash.
  #readEscape(quote) {
    if (this.take(quote)) return quote;
    const { character } = this;
    if (character !== undefined && Object.hasOwn(ESCAPES, character)) {
      this.at++;
      return ESCAPES[character];
    }
    const [written] = this.match(UNICODE) ?? [];
    if (!written) throw this.#invalid();
    const units = written.slice(1).split("\\u");
    return String.fromCharCode(...units.map((unit) => parseInt(unit, 16)));
  }

  #readOr() {
    return this.#readChain("or", "||", () => this.#readAnd());
  }

  #readAnd() {
    return this.#readChain("and", "&&", () => this.#readTest());
  }

  #readChain(type, sign, readNext) {
    const list = [readNext()];
    while (this.#takeWithSpaces(sign)) list.push(readNext());
    return list.length > 1 ? { type, list } : list[0];
  }

  // A comparison, a query alone or something in brackets, with or without "!".
  #readTest() {
    const isNegated = this.take("!");
    if (isNegated) this.#skipSpaces();
    const test = this.take("(") ? this.#readGroup() : this.#readComparison(isNegated);
    return isNegated ? { type: "not", test } : test;
  }

  // The rest of a test in brackets, after the first one.
  #readGroup() {
    this.#skipSpaces();
    const test = this.#readOr();
    this.#skipSpaces();
    this.#need(")");
    return test;
  }

  // After "!", a comparison needs brackets, and only a query can go without them.
  #readComparison(isNegated) {
    const leftStart = this.at;
    const left = this.#readOperand();
    const leftEnd = this.at;
    this.#skipSpaces();
    const [sign] = this.match(COMPARISON) ?? [];
    if (!sign) {
      this.at = leftEnd;
      if (left.type !== "query") throw this.#invalid();
      return left;
    }
    if (isNegated) throw this.#invalid(leftStart);
    this.#skipSpaces();
    const rightStart = this.at;
    const right = this.#readOperand();
    if (findsMany(left)) throw this.#invalid(leftStart);
    if (findsMany(right)) throw this.#invalid(rightStart);
    return { type: "compare", sign, left, right };
  }

  // One side of a comparison.
  #readOperand() {
    if (isQuote(this.character)) return { type: "literal", value: this.#readText() };
    if (this.take("$")) return this.#readQuery(true);
    if (this.take("@")) return this.#readQuery(false);
    const [number] = this.match(NUMBER) ?? [];
    if (number !== undefined) return { type: "literal", value: parseJson(number) };
    return this.#readWord();
  }

  // The rest of a path in a filter, after its "$" or its "@".
  #readQuery(root) {
    const path = this.#readSegments();
    return { type: "query", root, path, single: isSingle(path) };
  }

  // A constant or a function.
  #readWord() {
    const start = this.at;
    const [word] = this.match(WORD) ?? [];
    if (CONSTANTS.has(word)) return { type: "literal", value: CONSTANTS.get(word) };
    if (NOT_SUPPORTED.includes(word)) {
      throw fail(`The function ${word}() is not supported.`, `La función ${word}() no se admite.`);
    }
    if (word && Object.hasOwn(FUNCTIONS, word) && this.take("(")) return this.#readCall(word, start);
    throw this.#invalid(start);
  }

  // The rest of a function such as length(@.name), after the first bracket.
  #readCall(name, start) {
    this.#skipSpaces();
    const argument = this.#readOperand();
    const fits = FUNCTIONS[name] === "nodes" ? argument.type === "query" : !findsMany(argument);
    if (!fits) throw this.#invalid(start);
    this.#skipSpaces();
    this.#need(")");
    return { type: "function", name, argument };
  }
}

// Returns a list of segments, { deep, list }, where `deep` is true after ".." and `list` has what goes
// between brackets.
export function parsePath(text) {
  return new PathParser(text).parse();
}
