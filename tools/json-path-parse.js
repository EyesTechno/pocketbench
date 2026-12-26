import { fail } from "./fail.js";
import { parseJson } from "./parse-json.js";

// Reads a JSONPath as in RFC 9535, without the functions match() and search().

// What each function takes.
const FUNCTIONS = { length: "value", count: "nodes", value: "nodes" };
const ESCAPES = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", "/": "/", "\\": "\\" };
// "u00e9", or the two halves of a character that needs them: "ud83d\ude00".
const UNICODE = /u(?:[Dd][89ABab][0-9A-Fa-f]{2}\\u[Dd][C-Fc-f][0-9A-Fa-f]{2}|(?![Dd][89A-Fa-f])[0-9A-Fa-f]{4})/y;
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

// Returns a list of segments, { deep, list }, where `deep` is true after ".." and `list` has what goes
// between brackets.
export function parsePath(text) {
  let at = 0;

  const wrongAt = (place) => {
    const seen = text.slice(place, place + 10);
    if (!seen) return fail("The path ends too soon.", "La ruta termina antes de tiempo.");
    return fail(
      `The path is not valid at position ${place + 1}: ${seen}`,
      `La ruta no es válida en la posición ${place + 1}: ${seen}`,
    );
  };
  const skipSpaces = () => {
    while (at < text.length && " \t\n\r".includes(text[at])) at++;
  };
  const take = (part) => {
    if (!text.startsWith(part, at)) return false;
    at += part.length;
    return true;
  };
  const need = (part) => {
    if (!take(part)) throw wrongAt(at);
  };
  // Takes a part that may have spaces before. If it is not there, it stays in the same place.
  const takeAfterSpaces = (part) => {
    const back = at;
    skipSpaces();
    if (take(part)) return true;
    at = back;
    return false;
  };
  const match = (regex) => {
    regex.lastIndex = at;
    const found = regex.exec(text)?.[0];
    if (found !== undefined) at += found.length;
    return found;
  };

  // What comes after a backslash.
  function escaped(quote) {
    const next = text[at];
    if (next === quote || (next !== undefined && Object.hasOwn(ESCAPES, next))) {
      at++;
      return next === quote ? quote : ESCAPES[next];
    }
    const found = match(UNICODE);
    if (!found) throw wrongAt(at);
    const units = found.slice(1).split("\\u");
    return String.fromCharCode(...units.map((unit) => parseInt(unit, 16)));
  }

  function string() {
    const quote = text[at++];
    let value = "";
    for (;;) {
      const character = text[at];
      if (character === undefined || character < " ") throw wrongAt(at);
      at++;
      if (character === quote) return value;
      value += character === "\\" ? escaped(quote) : character;
    }
  }

  function integer() {
    const start = at;
    const found = match(INTEGER);
    if (found === undefined) return undefined;
    if (found === "-0" || !Number.isSafeInteger(Number(found))) throw wrongAt(start);
    return Number(found);
  }

  // One of the parts between brackets: *, 'name', ?filter, 3 or 1:5:2.
  function selector() {
    if (take("*")) return { type: "all" };
    if (isQuote(text[at])) return { type: "name", name: string() };
    if (take("?")) {
      skipSpaces();
      return { type: "filter", test: either() };
    }
    const start = integer();
    if (!takeAfterSpaces(":")) {
      if (start === undefined) throw wrongAt(at);
      return { type: "index", index: start };
    }
    skipSpaces();
    const end = integer();
    let step;
    if (takeAfterSpaces(":")) {
      skipSpaces();
      step = integer();
    }
    return { type: "slice", start, end, step: step ?? 1 };
  }

  function brackets() {
    const list = [];
    do {
      skipSpaces();
      list.push(selector());
      skipSpaces();
    } while (take(","));
    need("]");
    return list;
  }

  function segments() {
    const found = [];
    for (;;) {
      const back = at;
      skipSpaces();
      const deep = take("..");
      if (take("[")) {
        found.push({ deep, list: brackets() });
      } else if (deep || take(".")) {
        if (take("*")) {
          found.push({ deep, list: [{ type: "all" }] });
          continue;
        }
        const name = match(NAME);
        if (!name) throw wrongAt(at);
        found.push({ deep, list: [{ type: "name", name }] });
      } else {
        at = back;
        return found;
      }
    }
  }

  // The rest of a function such as length(@.name), from the bracket.
  function call(name, start) {
    skipSpaces();
    const argument = operand();
    const fits = FUNCTIONS[name] === "nodes" ? argument.type === "query" : !findsMany(argument);
    if (!fits) throw wrongAt(start);
    skipSpaces();
    need(")");
    return { type: "function", name, argument };
  }

  // One side of a comparison.
  function operand() {
    if (isQuote(text[at])) return { type: "literal", value: string() };
    if (text[at] === "$" || text[at] === "@") {
      const root = text[at++] === "$";
      const path = segments();
      return { type: "query", root, path, single: isSingle(path) };
    }
    const number = match(NUMBER);
    if (number !== undefined) return { type: "literal", value: parseJson(number) };
    const start = at;
    const word = match(WORD);
    if (word === "true" || word === "false") return { type: "literal", value: word === "true" };
    if (word === "null") return { type: "literal", value: null };
    if (word === "match" || word === "search") {
      throw fail(`The function ${word}() is not supported.`, `La función ${word}() no se admite.`);
    }
    if (word && Object.hasOwn(FUNCTIONS, word) && take("(")) return call(word, start);
    throw wrongAt(start);
  }

  // A comparison, a query alone or something in brackets, with or without "!".
  function basic() {
    const isNegated = take("!");
    const negate = (test) => (isNegated ? { type: "not", test } : test);
    if (isNegated) skipSpaces();
    if (take("(")) {
      skipSpaces();
      const test = either();
      skipSpaces();
      need(")");
      return negate(test);
    }
    const leftStart = at;
    const left = operand();
    const leftEnd = at;
    skipSpaces();
    const sign = match(COMPARISON);
    if (!sign) {
      at = leftEnd;
      if (left.type !== "query") throw wrongAt(at);
      return negate(left);
    }
    if (isNegated) throw wrongAt(leftStart);
    skipSpaces();
    const rightStart = at;
    const right = operand();
    if (findsMany(left)) throw wrongAt(leftStart);
    if (findsMany(right)) throw wrongAt(rightStart);
    return { type: "compare", sign, left, right };
  }

  const chain = (type, sign, next) => () => {
    const list = [next()];
    while (takeAfterSpaces(sign)) {
      skipSpaces();
      list.push(next());
    }
    return list.length > 1 ? { type, list } : list[0];
  };
  const both = chain("and", "&&", basic);
  const either = chain("or", "||", both);

  need("$");
  const path = segments();
  if (at < text.length) throw wrongAt(at);
  return path;
}
