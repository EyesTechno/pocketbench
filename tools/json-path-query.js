// Finds the values of a path that json-path-parse.js has read.
import { fail } from "./fail.js";
import { same } from "./json-diff.js";
import { isLongNumber, isRecord, isTree } from "./parse-json.js";
import { compareCodes } from "./texts.js";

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

// A node is a value of the document with its path, { value, path }.
class PathSearch {
  #steps = 0;

  constructor(root) {
    this.root = { value: root, path: null };
  }

  find(start, segments) {
    let nodes = [start];
    for (const { deep, list } of segments) {
      const found = [];
      const visit = (node) => {
        for (const selector of list) for (const next of this.#select(node, selector)) found.push(next);
        if (deep) this.#children(node).forEach(visit);
      };
      nodes.forEach(visit);
      nodes = found;
    }
    return nodes;
  }

  #child({ value, path }, key) {
    this.#steps++;
    if (this.#steps > MAX_STEPS) {
      throw fail("This path visits too many values.", "Esta ruta recorre demasiados valores.");
    }
    return { value: value[key], path: [path, key] };
  }

  #children(node) {
    if (Array.isArray(node.value)) return Array.from(node.value, (_, i) => this.#child(node, i));
    return isTree(node.value) ? Object.keys(node.value).map((key) => this.#child(node, key)) : [];
  }

  #select(node, selector) {
    switch (selector.type) {
      case "all":
        return this.#children(node);
      case "filter":
        return this.#children(node).filter(({ value }) => this.#passes(selector.test, value));
      case "name":
        return this.#selectName(node, selector.name);
      default:
        return this.#selectPlaces(node, selector);
    }
  }

  #selectName(node, name) {
    return isRecord(node.value) && Object.hasOwn(node.value, name) ? [this.#child(node, name)] : [];
  }

  #selectPlaces(node, selector) {
    if (!Array.isArray(node.value)) return [];
    const { length } = node.value;
    if (selector.type === "slice") return slicePlaces(selector, length).map((place) => this.#child(node, place));
    const place = selector.index < 0 ? length + selector.index : selector.index;
    return place >= 0 && place < length ? [this.#child(node, place)] : [];
  }

  // `here` is the value that the filter is looking at.
  #passes(test, here) {
    switch (test.type) {
      case "and":
        return test.list.every((part) => this.#passes(part, here));
      case "or":
        return test.list.some((part) => this.#passes(part, here));
      case "not":
        return !this.#passes(test.test, here);
      case "query":
        return this.#runQuery(test, here).length > 0;
      default:
        return COMPARE[test.sign](this.#evaluate(test.left, here), this.#evaluate(test.right, here));
    }
  }

  // "$" starts at the top and "@" at the value that the filter is looking at.
  #runQuery({ root, path }, here) {
    return this.find(root ? this.root : { value: here, path: null }, path);
  }

  #evaluate(item, here) {
    if (item.type === "literal") return item.value;
    if (item.type === "function") return this.#call(item, here);
    const [found] = this.#runQuery(item, here);
    return found ? found.value : NOTHING;
  }

  #call({ name, argument }, here) {
    if (name === "length") return lengthOf(this.#evaluate(argument, here));
    const nodes = this.#runQuery(argument, here);
    if (name === "count") return nodes.length;
    return nodes.length === 1 ? nodes[0].value : NOTHING;
  }
}

// Returns the matching nodes as { value, path }, where path is a list of keys.
export function queryPath(root, segments) {
  const search = new PathSearch(root);
  return search.find(search.root, segments).map(({ value, path }) => ({ value, path: flatten(path) }));
}
