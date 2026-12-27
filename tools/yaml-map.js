import { ordered } from "./key-order.js";
import { isRecord } from "./parse-json.js";

// A YAML map while it is read. The keys written in the map itself win over the ones that "<<" merges.
export class YamlMap {
  #own = new Map();
  #merged = [];

  // Returns false if the key is already there. In quotes, or with !!str, "<<" is a normal key: `isLiteral`.
  put({ key, value, isLiteral }) {
    const values = Array.isArray(value) ? value : [value];
    if (key === "<<" && !isLiteral && values.length && values.every(isRecord)) {
      this.#merged.push(...values);
      return true;
    }
    if (this.#own.has(key)) return false;
    this.#own.set(key, value);
    return true;
  }

  finish() {
    if (!this.#merged.length) return ordered(this.#own);
    const before = [...this.#merged].reverse().flatMap(Object.entries);
    return ordered(new Map([...before, ...this.#own]));
  }
}
