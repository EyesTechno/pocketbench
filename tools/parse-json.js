import { jsonError } from "./json-error.js";
import { ordered } from "./key-order.js";

// The digits that matter in a number and its power of ten: 0.120, 12e-2 and 1.2E-1 are all "12e-2".
function digits(text) {
  const [, whole, decimals = "", power = 0] = /^-?(\d+)(?:\.(\d+))?(?:e([-+]?\d+))?$/i.exec(text);
  const all = (whole + decimals).replace(/^0+/, "");
  let end = all.length;
  while (all[end - 1] === "0") end--;
  return end && `${all.slice(0, end)}e${Number(power) - decimals.length + all.length - end}`;
}

// Numbers that JavaScript would round (long IDs and many decimals) or turn into Infinity stay exactly as written.
// Older browsers lack JSON.rawJSON and round them, as JSON.parse always does.
const exact = (key, value, context) =>
  typeof value === "number" &&
  JSON.rawJSON &&
  context?.source &&
  context.source !== String(value) &&
  (!Number.isFinite(value) ||
    digits(context.source) !== digits(String(value)) ||
    (/^-?\d+$/.test(context.source) && !Number.isSafeInteger(value)))
    ? JSON.rawJSON(context.source)
    : value;

export const isLongNumber = (value) => !!JSON.isRawJSON?.(value);

// A list or an object.
export const isTree = (value) => value !== null && typeof value === "object" && !isLongNumber(value);

// An object, not a list.
export const isRecord = (value) => isTree(value) && !Array.isArray(value);

// Windows programs save files with an invisible mark at the start, and JSON.parse refuses it.
const withoutByteOrderMark = (text) => text.replace(/^\ufeff/, "");

export function isJson(text) {
  try {
    JSON.parse(withoutByteOrderMark(text));
    return true;
  } catch {
    return false;
  }
}

// [{ or {" or their empty forms, also when there is a mistake further on.
export const looksLikeJson = (text) => /^\s*(?:\[\s*[[{"\]]|\{\s*["}])/.test(text);

// A key such as "10", with what goes before it. Inside a text its quotes would have a backslash.
const NUMBER_KEY = /([{,\s]")(\d+"\s*:)/g;

// Reads a JSON that has keys such as "10". A mark before them stops JavaScript from moving them to the front.
function parseInOrder(text) {
  let mark = "#";
  while (text.includes(mark)) mark += "#";
  const withoutMark = (key) => (key.startsWith(mark) ? key.slice(mark.length) : key);
  return JSON.parse(text.replace(NUMBER_KEY, `$1${mark}$2`), (key, value, context) => {
    if (!isRecord(value)) return exact(key, value, context);
    const keys = Object.keys(value);
    if (!keys.some((name) => name.startsWith(mark))) return value;
    return ordered(new Map(keys.map((name) => [withoutMark(name), value[name]])));
  });
}

export function parseJson(text) {
  const json = withoutByteOrderMark(text);
  try {
    return json.search(NUMBER_KEY) < 0 ? JSON.parse(json, exact) : parseInOrder(json);
  } catch {
    throw jsonError(json);
  }
}

// Writes the keys that lead to a value as a JSON Pointer (RFC 6901), such as /books/0/title.
export const toPointer = (keys) =>
  keys.map((key) => `/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`).join("");
