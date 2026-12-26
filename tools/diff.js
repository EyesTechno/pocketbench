import { fail } from "./fail.js";

const LIMIT = 3000;
const NO_BREAK = "\\ No newline at end of file\n";

// Myers' algorithm looks for the fewest changes that turn one list into another. It thinks of a table, with a list on
// each side: a step to the right takes a line away, a step down adds one, and a diagonal keeps a line that is in both.
// With 0 changes, then 1, 2..., it finds how far each diagonal can go.

// Whether the way to this diagonal comes from the one below, adding a line, or from the other, taking one away.
const comesFromBelow = (diagonal, changes, reach) =>
  diagonal === -changes || (diagonal !== changes && reach(diagonal - 1) < reach(diagonal + 1));

// Returns how far each diagonal went before each number of changes, or null if there are too many.
function search(before, after) {
  const max = Math.min(before.length + after.length, LIMIT);
  const middle = max + 1;
  const reached = new Int32Array(2 * max + 3);
  const reach = (diagonal) => reached[middle + diagonal];
  const history = [];
  for (let changes = 0; changes <= max; changes++) {
    history.push(reached.slice(middle - changes - 1, middle + changes + 2));
    for (let diagonal = -changes; diagonal <= changes; diagonal += 2) {
      let x = comesFromBelow(diagonal, changes, reach) ? reach(diagonal + 1) : reach(diagonal - 1) + 1;
      while (x < before.length && x - diagonal < after.length && before[x] === after[x - diagonal]) x++;
      reached[middle + diagonal] = x;
      if (x >= before.length && x - diagonal >= after.length) return history;
    }
  }
  return null;
}

// Walks back from the end, and returns the steps in order: " ", "-" or "+" for each line.
function traceBack(history, before, after) {
  const kinds = [];
  let x = before.length;
  let y = after.length;
  for (let changes = history.length - 1; changes > 0; changes--) {
    const reach = (diagonal) => history[changes][diagonal + changes + 1];
    const diagonal = x - y;
    const isAdded = comesFromBelow(diagonal, changes, reach);
    const previous = isAdded ? diagonal + 1 : diagonal - 1;
    const previousX = reach(previous);
    const previousY = previousX - previous;
    while (x > previousX && y > previousY) {
      kinds.push(" ");
      x--;
      y--;
    }
    kinds.push(isAdded ? "+" : "-");
    x = previousX;
    y = previousY;
  }
  return [...kinds, ...Array(x).fill(" ")].reverse();
}

function countSame(before, after) {
  const most = Math.min(before.length, after.length);
  let count = 0;
  while (count < most && before[count] === after[count]) count++;
  return count;
}

// Returns [kind, line] steps with kind " ", "-" or "+". Past LIMIT changes the search costs too much, and the rest
// counts as fully replaced. Two lines are the same if their keys are.
export function diffLines(before, after, key = (line) => line) {
  const beforeKeys = before.map(key);
  const afterKeys = after.map(key);
  // What is the same at both ends does not need a search.
  const start = countSame(beforeKeys, afterKeys);
  const end = countSame(beforeKeys.slice(start).reverse(), afterKeys.slice(start).reverse());
  const beforeMiddle = beforeKeys.slice(start, before.length - end);
  const afterMiddle = afterKeys.slice(start, after.length - end);
  const history = search(beforeMiddle, afterMiddle);
  const kinds = history
    ? traceBack(history, beforeMiddle, afterMiddle)
    : [...beforeMiddle.map(() => "-"), ...afterMiddle.map(() => "+")];

  const oldLines = before.slice(start).values();
  const newLines = after.slice(start).values();
  const keep = (line) => [" ", line];
  const middle = kinds.map((kind) => {
    const old = kind === "+" ? undefined : oldLines.next().value;
    return [kind, kind === "-" ? old : newLines.next().value];
  });
  return [...after.slice(0, start).map(keep), ...middle, ...after.slice(after.length - end).map(keep)];
}

const splitLines = (text) => text.match(/[^\n]*\n|[^\n]+$/g) || [];
const isChange = ([kind]) => kind !== " ";
const countBefore = (steps) => steps.filter(([kind]) => kind !== "+").length;
const countAfter = (steps) => steps.filter(([kind]) => kind !== "-").length;

function writeRange(start, count) {
  if (count === 1) return `${start}`;
  return `${count ? start : start - 1},${count}`;
}

// Where the next change is, or -1.
function findChange(steps, start) {
  for (let i = start; i < steps.length; i++) if (isChange(steps[i])) return i;
  return -1;
}

// Where the block that has the change at `first` ends: it goes on while the next change is close enough to share its
// context.
function blockEnd(steps, first, context) {
  let last = first;
  for (let i = first; i < steps.length && i - last <= 2 * context + 1; i++) {
    if (isChange(steps[i])) last = i;
  }
  return Math.min(steps.length, last + 1 + context);
}

// Writes the steps as a patch, with some lines of context around the changes.
function writePatch(steps, context) {
  const written = [];
  let beforeLine = 1;
  let afterLine = 1;
  let end = 0;
  for (let change = findChange(steps, 0); change >= 0; change = findChange(steps, end)) {
    const start = Math.max(0, change - context);
    // The lines between two blocks are the same in both texts.
    beforeLine += start - end;
    afterLine += start - end;
    end = blockEnd(steps, change, context);
    const block = steps.slice(start, end);
    const before = writeRange(beforeLine, countBefore(block));
    const after = writeRange(afterLine, countAfter(block));
    written.push(`@@ -${before} +${after} @@\n`);
    for (const [kind, line] of block) written.push(kind, line.endsWith("\n") ? line : `${line}\n${NO_BREAK}`);
    beforeLine += countBefore(block);
    afterLine += countAfter(block);
  }
  return written.join("");
}

const normalizeBreaks = (text) => text.replace(/\r\n?/g, "\n");
const withoutExtraSpaces = (line) => line.trim().replace(/\s+/g, " ");

export default {
  name: { en: "Text diff", es: "Comparar textos" },
  about: {
    en: "Compare two texts line by line and get a patch",
    es: "Compara dos textos línea a línea y obtén un parche",
  },
  layout: "compare",
  category: "text",
  fields: [
    {
      id: "before",
      type: "textarea",
      label: { en: "Before", es: "Antes" },
      example: "milk\nbread\neggs\napples",
    },
    {
      id: "after",
      type: "textarea",
      label: { en: "After", es: "Después" },
      example: "milk\nrye bread\neggs\napples\ncoffee",
    },
    {
      id: "context",
      type: "select",
      label: { en: "Show", es: "Mostrar" },
      options: {
        3: { en: "Changes and 3 lines around them", es: "Los cambios y 3 líneas alrededor" },
        0: { en: "Only the changes", es: "Solo los cambios" },
        all: { en: "The whole text", es: "Todo el texto" },
      },
      value: "3",
    },
    {
      id: "spaces",
      type: "checkbox",
      label: { en: "Ignore changes in spaces", es: "Ignorar cambios en los espacios" },
    },
  ],

  run({ before, after, context, spaces }) {
    let old = normalizeBreaks(before);
    let changed = normalizeBreaks(after);
    // Pasted text often lacks the last line break. It only matters when one side has it.
    if (old && changed && !old.endsWith("\n") && !changed.endsWith("\n")) {
      old += "\n";
      changed += "\n";
    }
    const steps = diffLines(splitLines(old), splitLines(changed), spaces ? withoutExtraSpaces : undefined);
    const added = steps.filter(([kind]) => kind === "+").length;
    const removed = steps.filter(([kind]) => kind === "-").length;
    if (!added && !removed) throw fail("Both texts are the same.", "Los dos textos son iguales.");
    const patch = writePatch(steps, context === "all" ? steps.length : Number(context));
    return [
      {
        label: {
          en: `Added: ${added}, removed: ${removed}`,
          es: `Añadidas: ${added}, quitadas: ${removed}`,
        },
        value: `--- before\n+++ after\n${patch}`,
        // The first two lines are the names of the texts.
        mark: (line, i) => (i < 2 ? "" : { "+": "ins", "-": "del" }[line[0]]),
      },
    ];
  },
};
