import { fail } from "./fail.js";
import { same } from "./json-diff.js";
import { isLongNumber, parseJson } from "./parse-json.js";

// JSONPath as in RFC 9535, without the functions match() and search().
const FUNCTIONS = { length: "value", count: "nodes", value: "nodes" };
const ESCAPES = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", "/": "/", "\\": "\\" };
const MAX_STEPS = 2e6;

export function parsePath(text) {
  let at = 0;
  const wrong = () => { const seen = text.slice(at, at + 10); return fail(seen ? `The path is not valid at position ${at + 1}: ${seen}` : "The path ends too soon.", seen ? `La ruta no es válida en la posición ${at + 1}: ${seen}` : "La ruta termina antes de tiempo."); };
  const spaces = () => { while (at < text.length && " \t\n\r".includes(text[at])) at++; };
  const take = (part) => { if (!text.startsWith(part, at)) return false; at += part.length; return true; };
  const need = (part) => { if (!take(part)) throw wrong(); };
  const match = (regex) => { regex.lastIndex = at; const found = regex.exec(text)?.[0]; if (found !== undefined) at += found.length; return found; };

  function string() {
    const mark = text[at++];
    let out = "";
    for (;;) {
      const c = text[at];
      if (c === undefined || c < " ") throw wrong();
      at++;
      if (c === mark) return out;
      if (c !== "\\") { out += c; continue; }
      const next = text[at];
      if (next === mark || (next !== undefined && Object.hasOwn(ESCAPES, next))) { out += next === mark ? mark : ESCAPES[next]; at++; continue; }
      const units = match(/u(?:[Dd][89ABab][0-9A-Fa-f]{2}\\u[Dd][C-Fc-f][0-9A-Fa-f]{2}|(?![Dd][89A-Fa-f])[0-9A-Fa-f]{4})/y);
      if (!units) throw wrong();
      out += String.fromCharCode(...units.slice(1).split("\\u").map((unit) => parseInt(unit, 16)));
    }
  }
  function integer() {
    const start = at, found = match(/-?(?:0|[1-9]\d*)(?!\d)/y);
    if (found === undefined) return undefined;
    if (found === "-0" || !Number.isSafeInteger(Number(found))) { at = start; throw wrong(); }
    return Number(found);
  }
  function selector() {
    if (take("*")) return { type: "all" };
    if (text[at] === "'" || text[at] === '"') return { type: "name", name: string() };
    if (take("?")) { spaces(); return { type: "filter", test: either() }; }
    const start = integer();
    const back = at;
    spaces();
    if (!take(":")) { at = back; if (start === undefined) throw wrong(); return { type: "index", index: start }; }
    spaces();
    const end = integer();
    let step = 1;
    const after = at;
    spaces();
    if (take(":")) { const colon = at; spaces(); step = integer(); if (step === undefined) { step = 1; at = colon; } } else at = after;
    return { type: "slice", start, end, step };
  }
  function segments() {
    const out = [];
    for (;;) {
      const back = at;
      spaces();
      const deep = take("..");
      if (take("[")) {
        const list = [];
        do { spaces(); list.push(selector()); spaces(); } while (take(","));
        need("]");
        out.push({ deep, list });
      } else if (deep || take(".")) {
        if (take("*")) { out.push({ deep, list: [{ type: "all" }] }); continue; }
        const name = match(/[A-Za-z_\u0080-\u{10ffff}][\w\u0080-\u{10ffff}]*/uy);
        if (!name) throw wrong();
        out.push({ deep, list: [{ type: "name", name }] });
      } else { at = back; return out; }
    }
  }
  const single = (path) => path.every(({ deep, list }) => !deep && list.length === 1 && (list[0].type === "name" || list[0].type === "index"));
  function operand() {
    if (text[at] === "'" || text[at] === '"') return { type: "literal", value: string() };
    if (text[at] === "$" || text[at] === "@") { const root = text[at++] === "$", path = segments(); return { type: "query", root, path, single: single(path) }; }
    const number = match(/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?/y);
    if (number !== undefined) return { type: "literal", value: parseJson(number) };
    const start = at, word = match(/[a-z][a-z_0-9]*/y);
    if (word === "true" || word === "false") return { type: "literal", value: word === "true" };
    if (word === "null") return { type: "literal", value: null };
    if (word === "match" || word === "search") throw fail(`The function ${word}() is not supported.`, `La función ${word}() no se admite.`);
    if (word && Object.hasOwn(FUNCTIONS, word) && take("(")) {
      spaces();
      const argument = operand();
      if (FUNCTIONS[word] === "nodes" ? argument.type !== "query" : argument.type === "query" && !argument.single) { at = start; throw wrong(); }
      spaces(); need(")");
      return { type: "function", name: word, argument };
    }
    at = start;
    throw wrong();
  }
  function basic() {
    const not = take("!");
    if (not) spaces();
    if (take("(")) { spaces(); const test = either(); spaces(); need(")"); return not ? { type: "not", test } : test; }
    const start = at, left = operand(), back = at;
    spaces();
    const sign = match(/[=!<>]=|[<>]/y);
    if (sign) {
      if (not) { at = start; throw wrong(); }
      const second = (spaces(), at), right = operand();
      if (left.type === "query" && !left.single) { at = start; throw wrong(); }
      if (right.type === "query" && !right.single) { at = second; throw wrong(); }
      return { type: "compare", sign, left, right };
    }
    at = back;
    if (left.type !== "query") throw wrong();
    return not ? { type: "not", test: left } : left;
  }
  const chain = (type, sign, next) => () => {
    const list = [next()];
    for (;;) { const back = at; spaces(); if (!take(sign)) { at = back; break; } spaces(); list.push(next()); }
    return list.length > 1 ? { type, list } : list[0];
  };
  const both = chain("and", "&&", basic), either = chain("or", "||", both);

  need("$");
  const out = segments();
  if (at < text.length) throw wrong();
  return out;
}

const isTree = (v) => v !== null && typeof v === "object" && !isLongNumber(v);
const NOTHING = Symbol("nothing");

function less(a, b) {
  if (typeof a === "string" && typeof b === "string") {
    // By code point: comparing with < would compare the halves of emoji.
    const x = [...a], y = [...b], i = x.findIndex((c, at) => c !== y[at]);
    return i < 0 ? x.length < y.length : i < y.length && x[i].codePointAt(0) < y[i].codePointAt(0);
  }
  const number = (v) => (isLongNumber(v) ? Number(v.rawJSON) : typeof v === "number" ? v : NaN);
  return number(a) < number(b);
}

// Returns the matching nodes as { value, path }, where path is a list of keys.
export function queryPath(root, segments) {
  let steps = 0;
  const node = (value, path) => {
    if (++steps > MAX_STEPS) throw fail("This path visits too many values.", "Esta ruta recorre demasiados valores.");
    return { value, path };
  };
  const children = ({ value, path }) => (Array.isArray(value) ? value.map((v, i) => node(v, [path, i])) : isTree(value) ? Object.keys(value).map((key) => node(value[key], [path, key])) : []);
  const evaluate = (item, here) => {
    if (item.type === "literal") return item.value;
    if (item.type === "query") { const [found] = walk({ value: item.root ? root : here, path: null }, item.path); return found ? found.value : NOTHING; }
    if (item.name === "length") { const v = evaluate(item.argument, here); return typeof v === "string" ? [...v].length : Array.isArray(v) ? v.length : v !== NOTHING && isTree(v) ? Object.keys(v).length : NOTHING; }
    const nodes = walk({ value: item.argument.root ? root : here, path: null }, item.argument.path);
    return item.name === "count" ? nodes.length : nodes.length === 1 ? nodes[0].value : NOTHING;
  };
  const passes = (test, here) => {
    if (test.type === "and") return test.list.every((t) => passes(t, here));
    if (test.type === "or") return test.list.some((t) => passes(t, here));
    if (test.type === "not") return !passes(test.test, here);
    if (test.type === "query") return walk({ value: test.root ? root : here, path: null }, test.path).length > 0;
    const a = evaluate(test.left, here), b = evaluate(test.right, here), equal = () => (a === NOTHING || b === NOTHING ? a === b : same(a, b));
    return { "==": equal, "!=": () => !equal(), "<": () => less(a, b), ">": () => less(b, a), "<=": () => less(a, b) || equal(), ">=": () => less(b, a) || equal() }[test.sign]();
  };
  const pick = (from, s) => {
    const { value, path } = from;
    if (s.type === "all") return children(from);
    if (s.type === "filter") return children(from).filter((child) => passes(s.test, child.value));
    if (s.type === "name") return isTree(value) && !Array.isArray(value) && Object.hasOwn(value, s.name) ? [node(value[s.name], [path, s.name])] : [];
    if (!Array.isArray(value)) return [];
    const size = value.length, real = (i) => (i < 0 ? size + i : i);
    if (s.type === "index") return real(s.index) >= 0 && real(s.index) < size ? [node(value[real(s.index)], [path, real(s.index)])] : [];
    const out = [], { step } = s, clamp = (i, low, high) => Math.min(Math.max(real(i), low), high);
    if (step > 0) for (let i = clamp(s.start ?? 0, 0, size), end = clamp(s.end ?? size, 0, size); i < end; i += step) out.push(node(value[i], [path, i]));
    if (step < 0) for (let i = clamp(s.start ?? size - 1, -1, size - 1), end = s.end === undefined ? -1 : clamp(s.end, -1, size - 1); i > end; i += step) out.push(node(value[i], [path, i]));
    return out;
  };
  function walk(start, path) {
    let nodes = [start];
    for (const { deep, list } of path) {
      const next = [], visit = (from) => { for (const s of list) for (const found of pick(from, s)) next.push(found); if (deep) for (const child of children(from)) visit(child); };
      nodes.forEach(visit);
      nodes = next;
    }
    return nodes;
  }
  // Paths are linked lists while searching, which keeps deep documents cheap.
  const flat = (path) => { const out = []; for (let p = path; p; p = p[0]) out.push(p[1]); return out.reverse(); };
  return walk({ value: root, path: null }, segments).map(({ value, path }) => ({ value, path: flat(path) }));
}
