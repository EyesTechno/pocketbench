import { fail } from "./fail.js";

// The digits that matter in a number and its power of ten: 0.120, 12e-2 and 1.2E-1 are all "12e-2".
function digits(text) {
  const [, whole, decimals = "", power = 0] = /^-?(\d+)(?:\.(\d+))?(?:e([-+]?\d+))?$/i.exec(text), all = (whole + decimals).replace(/^0+/, "");
  let end = all.length;
  while (all[end - 1] === "0") end--;
  return end && `${all.slice(0, end)}e${Number(power) - decimals.length + all.length - end}`;
}
// Numbers that JavaScript would round (long IDs and many decimals) or turn into Infinity stay exactly as written.
// Older browsers lack JSON.rawJSON and round them, as JSON.parse always does.
const exact = (key, value, context) => typeof value === "number" && JSON.rawJSON && context?.source
  && context.source !== String(value) && (!Number.isFinite(value) || digits(context.source) !== digits(String(value)) || (/^-?\d+$/.test(context.source) && !Number.isSafeInteger(value))) ? JSON.rawJSON(context.source) : value;

export const isLongNumber = (value) => !!JSON.isRawJSON?.(value);

export function parseJson(text) {
  try { return JSON.parse(text, exact); } catch (e) { throw fail(`Not valid JSON: ${e.message}`, `No es un JSON válido: ${e.message}`); }
}
