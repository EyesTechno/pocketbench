import { isLongNumber } from "./parse-json.js";

// Merges the values seen in one place into { kinds, items, fields }.
export function shape(values) {
  const out = { kinds: new Set(), items: null, fields: null }, lists = [], objects = [];
  for (const v of values) {
    if (Array.isArray(v)) lists.push(v);
    else if (v !== null && typeof v === "object" && !isLongNumber(v)) objects.push(v);
    else out.kinds.add(v === null ? "null" : isLongNumber(v) ? (/^-?\d+$/.test(v.rawJSON) ? "integer" : "number") : Number.isInteger(v) ? "integer" : typeof v);
  }
  if (lists.length) out.items = shape(lists.flat(1));
  if (objects.length) {
    const seen = new Map();
    for (const o of objects) for (const [key, v] of Object.entries(o)) if (seen.has(key)) seen.get(key).push(v); else seen.set(key, [v]);
    out.fields = [...seen].map(([key, list]) => ({ key, optional: list.length < objects.length, shape: shape(list) }));
  }
  if (out.kinds.has("number")) out.kinds.delete("integer"); // Every integer is a number.
  return out;
}
