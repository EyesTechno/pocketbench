import { fail } from "./fail.js";

const DEEP = 200;

// END CASE ends the CASE of a procedure, which has commands inside.
const opens = (token, before) => token.value === "(" || (token.low === "case" && before?.low !== "end");
const closes = (token, group) =>
  (token.value === ")" && group.open?.value === "(") || (token.low === "end" && group.open?.low === "case");

// The CASE of a procedure is not a value, so its words go with the ones around it.
function dissolve(stack) {
  const { open, items } = stack.pop();
  const around = stack.at(-1).items;
  around.pop();
  around.push(open, ...items);
}

// Puts together what is between parentheses, and between CASE and its END.
// Each item is a token or a group: { open, items, close }. Returns null if something is not closed.
export function nest(tokens) {
  const root = { items: [] };
  const stack = [root];
  let before;
  for (const token of tokens) {
    while (token.value === ";" && stack.at(-1).open?.low === "case") dissolve(stack);
    const group = stack.at(-1);
    if (closes(token, group)) {
      group.close = token;
      stack.pop();
    } else if (token.value === ")") {
      return null;
    } else if (opens(token, before)) {
      if (stack.length > DEEP) {
        throw fail("There are too many parentheses inside others.", "Hay demasiados paréntesis unos dentro de otros.");
      }
      const inner = { open: token, items: [] };
      group.items.push(inner);
      stack.push(inner);
    } else {
      group.items.push(token);
    }
    before = token;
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
