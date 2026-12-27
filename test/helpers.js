import { firstValue } from "../tools/first-value.js";

// The values that the fields of a tool have on the page when it opens, with their examples.
export const startingValues = (fields) =>
  Object.fromEntries(fields.map((field) => [field.id, field.example ?? firstValue(field)]));

// Milliseconds. A search that goes back again and again needs far more, and a busy computer far less for a good one.
export const ENDLESS = 30_000;

// Whole numbers below a limit that are the same in every run, so that a test that fails can fail again.
export function repeatableRandom(seed) {
  let state = seed;
  return (limit) => {
    state = (state * 48271) % 2147483647;
    return state % limit;
  };
}
