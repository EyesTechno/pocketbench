import { fail } from "./fail.js";

// Numbers that JavaScript would round (long IDs) or turn into Infinity stay exactly as written.
// Older browsers lack JSON.rawJSON and round them, as JSON.parse always does.
const exact = (key, value, context) => typeof value === "number" && JSON.rawJSON && context?.source
  && (!Number.isFinite(value) || (!Number.isSafeInteger(value) && /^-?\d+$/.test(context.source))) ? JSON.rawJSON(context.source) : value;

export const isLongNumber = (value) => !!JSON.isRawJSON?.(value);

export function parseJson(text) {
  try { return JSON.parse(text, exact); } catch (e) { throw fail(`Not valid JSON: ${e.message}`, `No es un JSON válido: ${e.message}`); }
}
