import { fail } from "./fail.js";

// Myers' algorithm. Returns [kind, line] steps with kind " ", "-" or "+".
// Past LIMIT changes the search costs too much, and the rest counts as fully replaced.
const LIMIT = 3000;
export function diffLines(a, b, key = (line) => line) {
  const ka = a.map(key), kb = b.map(key);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && ka[start] === kb[start]) start++;
  while (endA > start && endB > start && ka[endA - 1] === kb[endB - 1]) { endA--; endB--; }
  const n = endA - start, m = endB - start, max = Math.min(n + m, LIMIT), trace = [], middle = [];
  let v = new Int32Array(2 * max + 3), found = false;
  const mid = max + 1;
  for (let d = 0; d <= max && !found; d++) {
    trace.push(v.slice(mid - d - 1, mid + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[mid + k - 1] < v[mid + k + 1]) ? v[mid + k + 1] : v[mid + k - 1] + 1;
      while (x < n && x - k < m && ka[start + x] === kb[start + x - k]) x++;
      v[mid + k] = x;
      if (x >= n && x - k >= m) { found = true; break; }
    }
  }
  if (found) {
    let x = n, y = m;
    for (let d = trace.length - 1; d >= 0; d--) {
      const old = trace[d], at = (k) => old[k + d + 1], k = x - y;
      const from = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1, px = d ? at(from) : 0, py = d ? px - from : 0;
      while (x > px && y > py) { middle.push([" ", b[start + --y]]); x--; }
      if (d) middle.push(from === k + 1 ? ["+", b[start + --y]] : ["-", a[start + --x]]);
    }
    middle.reverse();
  } else {
    for (let i = start; i < endA; i++) middle.push(["-", a[i]]);
    for (let i = start; i < endB; i++) middle.push(["+", b[i]]);
  }
  return [...b.slice(0, start).map((line) => [" ", line]), ...middle, ...b.slice(endB).map((line) => [" ", line])];
}

const lines = (text) => text.match(/[^\n]*\n|[^\n]+$/g) || [];
const range = (start, count) => (count === 1 ? `${start}` : `${count ? start : start - 1},${count}`);

function unified(steps, context) {
  const out = [];
  let a = 1, b = 1, i = 0;
  while (i < steps.length) {
    if (steps[i][0] === " ") { i++; a++; b++; continue; }
    // A block goes on while the next change is close enough to share its context.
    const from = Math.max(0, i - context), lead = i - from;
    let end = i, last = i;
    while (end < steps.length && end - last <= 2 * context + 1) { if (steps[end][0] !== " ") last = end; end++; }
    end = Math.min(steps.length, last + 1 + context);
    const block = steps.slice(from, end), olds = block.filter(([kind]) => kind !== "+").length, news = block.filter(([kind]) => kind !== "-").length;
    out.push(`@@ -${range(a - lead, olds)} +${range(b - lead, news)} @@\n`);
    for (const [kind, line] of block) out.push(kind, line.endsWith("\n") ? line : `${line}\n\\ No newline at end of file\n`);
    a += olds - lead; b += news - lead; i = end;
  }
  return out.join("");
}

export default {
  name: { en: "Text diff", es: "Comparar textos" },
  about: { en: "Compare two texts line by line and get a patch", es: "Compara dos textos línea a línea y obtén un parche" },
  layout: "compare",
  category: "text",
  fields: [
    { id: "before", type: "textarea", label: { en: "Before", es: "Antes" }, example: "milk\nbread\neggs\napples" },
    { id: "after", type: "textarea", label: { en: "After", es: "Después" }, example: "milk\nrye bread\neggs\napples\ncoffee" },
    { id: "context", type: "select", label: { en: "Show", es: "Mostrar" }, options: { 3: { en: "Changes and 3 lines around them", es: "Los cambios y 3 líneas alrededor" }, 0: { en: "Only the changes", es: "Solo los cambios" }, all: { en: "The whole text", es: "Todo el texto" } }, value: "3" },
    { id: "spaces", type: "checkbox", label: { en: "Ignore changes in spaces", es: "Ignorar cambios en los espacios" } },
  ],
  run({ before, after, context, spaces }) {
    let a = before.replace(/\r\n?/g, "\n"), b = after.replace(/\r\n?/g, "\n");
    // Pasted text often lacks the last line break. It only matters when one side has it.
    if (a && b && !a.endsWith("\n") && !b.endsWith("\n")) { a += "\n"; b += "\n"; }
    const steps = diffLines(lines(a), lines(b), spaces ? (line) => line.trim().replace(/\s+/g, " ") : undefined);
    const added = steps.filter(([kind]) => kind === "+").length, removed = steps.filter(([kind]) => kind === "-").length;
    if (!added && !removed) throw fail("Both texts are the same.", "Los dos textos son iguales.");
    return [
      { label: { en: `${added} added, ${removed} removed`, es: `${added} añadidas, ${removed} quitadas` }, value: `--- before\n+++ after\n${unified(steps, context === "all" ? steps.length : Number(context))}`, mark: (line, i) => (i < 2 ? "" : { "+": "ins", "-": "del" }[line[0]]) },
    ];
  },
};
