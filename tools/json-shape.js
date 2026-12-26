import { isLongNumber, isTree } from "./parse-json.js";

function kindOf(value) {
  if (value === null) return "null";
  const isInteger = isLongNumber(value) ? /^-?\d+$/.test(value.rawJSON) : Number.isInteger(value);
  if (isInteger) return "integer";
  return isLongNumber(value) ? "number" : typeof value;
}

// All the values that each key has in a list of objects.
function groupByKey(objects) {
  const groups = new Map();
  for (const [key, value] of objects.flatMap(Object.entries)) {
    if (groups.has(key)) groups.get(key).push(value);
    else groups.set(key, [value]);
  }
  return [...groups];
}

// Merges the values seen in one place into { kinds, items, fields }.
export function shape(values) {
  const lists = values.filter(Array.isArray);
  const objects = values.filter((value) => isTree(value) && !Array.isArray(value));
  const kinds = new Set(values.filter((value) => !isTree(value)).map(kindOf));
  if (kinds.has("number")) kinds.delete("integer"); // Every integer is a number.

  const items = lists.length ? shape(lists.flat(1)) : null;
  const toField = ([key, found]) => ({ key, optional: found.length < objects.length, shape: shape(found) });
  const fields = objects.length ? groupByKey(objects).map(toField) : null;
  return { kinds, items, fields };
}
