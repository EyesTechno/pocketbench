import { fail } from "./fail.js";
import { same } from "./json-diff.js";
import { isLongNumber, isRecord, isTree } from "./parse-json.js";
import { compareCodes } from "./texts.js";

// Finds the values of a path that json-path-parse.js has read.
const MAX_STEPS = 2e6;
const NOTHING = Symbol("nothing");

function toNumber(value) {
  if (isLongNumber(value)) return Number(value.rawJSON);
  return typeof value === "number" ? value : NaN;
}

function isLess(a, b) {
  if (typeof a === "string" && typeof b === "string") return compareCodes(a, b) < 0;
  return toNumber(a) < toNumber(b);
}

function isEqual(a, b) {
  return a === NOTHING || b === NOTHING ? a === b : same(a, b);
}

const COMPARE = {
  "==": isEqual,
  "!=": (a, b) => !isEqual(a, b),
  "<": isLess,
  ">": (a, b) => isLess(b, a),
  "<=": (a, b) => isLess(a, b) || isEqual(a, b),
  ">=": (a, b) => isLess(b, a) || isEqual(a, b),
};

function lengthOf(value) {
  if (typeof value === "string") return [...value].length;
  if (Array.isArray(value)) return value.length;
  return value !== NOTHING && isTree(value) ? Object.keys(value).length : NOTHING;
}

// The places that [start:end:step] takes from a list. Negative ones count from its end.
function slicePlaces({ start, end, step }, size) {
  const clamp = (place, low, high) => Math.min(Math.max(place < 0 ? size + place : place, low), high);
  const places = [];
  if (step > 0) {
    const last = clamp(end ?? size, 0, size);
    for (let i = clamp(start ?? 0, 0, size); i < last; i += step) places.push(i);
  }
  if (step < 0) {
    const last = end === undefined ? -1 : clamp(end, -1, size - 1);
    for (let i = clamp(start ?? size - 1, -1, size - 1); i > last; i += step) places.push(i);
  }
  return places;
}

// Paths are linked lists while searching, [the path before, key], which keeps deep documents cheap.
function flatten(path) {
  const keys = [];
  for (let rest = path; rest; rest = rest[0]) keys.push(rest[1]);
  return keys.reverse();
}

// Returns the matching nodes as { value, path }, where path is a list of keys.
export function queryPath(root, segments) {
  let steps = 0;
  const child = ({ value, path }, key) => {
    if (++steps > MAX_STEPS) throw fail("This path visits too many values.", "Esta ruta recorre demasiados valores.");
    return { value: value[key], path: [path, key] };
  };
  const children = (node) => {
    if (Array.isArray(node.value)) return Array.from(node.value, (_, i) => child(node, i));
    return isTree(node.value) ? Object.keys(node.value).map((key) => child(node, key)) : [];
  };

  // "$" starts at the top and "@" at the value that the filter is looking at.
  const runQuery = (query, here) => walk({ value: query.root ? root : here, path: null }, query.path);

  const evaluate = (item, here) => {
    if (item.type === "literal") return item.value;
    if (item.type === "query") {
      const [found] = runQuery(item, here);
      return found ? found.value : NOTHING;
    }
    if (item.name === "length") return lengthOf(evaluate(item.argument, here));
    const nodes = runQuery(item.argument, here);
    if (item.name === "count") return nodes.length;
    return nodes.length === 1 ? nodes[0].value : NOTHING;
  };

  const passes = (test, here) => {
    if (test.type === "and") return test.list.every((part) => passes(part, here));
    if (test.type === "or") return test.list.some((part) => passes(part, here));
    if (test.type === "not") return !passes(test.test, here);
    if (test.type === "query") return runQuery(test, here).length > 0;
    return COMPARE[test.sign](evaluate(test.left, here), evaluate(test.right, here));
  };

  const select = (node, selector) => {
    const { value } = node;
    if (selector.type === "all") return children(node);
    if (selector.type === "filter") return children(node).filter((found) => passes(selector.test, found.value));
    if (selector.type === "name") {
      return isRecord(value) && Object.hasOwn(value, selector.name) ? [child(node, selector.name)] : [];
    }
    if (!Array.isArray(value)) return [];
    if (selector.type === "slice") return slicePlaces(selector, value.length).map((place) => child(node, place));
    const place = selector.index < 0 ? value.length + selector.index : selector.index;
    return place >= 0 && place < value.length ? [child(node, place)] : [];
  };

  function walk(start, path) {
    let nodes = [start];
    for (const { deep, list } of path) {
      const next = [];
      const visit = (node) => {
        for (const selector of list) {
          for (const found of select(node, selector)) next.push(found);
        }
        if (deep) children(node).forEach(visit);
      };
      nodes.forEach(visit);
      nodes = next;
    }
    return nodes;
  }

  const found = walk({ value: root, path: null }, segments);
  return found.map(({ value, path }) => ({ value, path: flatten(path) }));
}
