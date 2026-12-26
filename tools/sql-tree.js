import { fail } from "./fail.js";

const DEEP = 200;

const opens = (token) => token.value === "(" || token.low === "case";
const closes = (token, group) =>
  (token.value === ")" && group.open?.value === "(") || (token.low === "end" && group.open?.low === "case");

// Puts together what is between parentheses, and between CASE and its END.
// Each item is a token or a group: { open, items, close }. Returns null if something is not closed.
export function nest(tokens) {
  const root = { items: [] };
  const stack = [root];
  for (const token of tokens) {
    const group = stack.at(-1);
    if (closes(token, group)) {
      group.close = token;
      stack.pop();
    } else if (token.value === ")") {
      return null;
    } else if (opens(token)) {
      if (stack.length > DEEP) {
        throw fail("There are too many parentheses inside others.", "Hay demasiados paréntesis unos dentro de otros.");
      }
      const inner = { open: token, items: [] };
      group.items.push(inner);
      stack.push(inner);
    } else {
      group.items.push(token);
    }
  }
  return stack.length === 1 ? root.items : null;
}

// The tokens of a list of items, in their order.
export function* flat(items) {
  for (const item of items) {
    if (!item.open) {
      yield item;
    } else {
      yield item.open;
      yield* flat(item.items);
      yield item.close;
    }
  }
}
