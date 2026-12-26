// What is written in each tool while the page is open, so that going to another tool and back loses nothing. It lives
// in memory only.
import * as tools from "../tools/index.js";

const LONGEST_LINE = 2000; // Characters that fit in a field of one line.

const values = new Map();
export const kept = (id) => values.get(id);
export const keep = (id, now) => values.set(id, now);
export const drop = (id) => values.delete(id);

// The fields that a tool works on. The others only change how it works.
const isMain = (field) => field.type === "file" || "example" in field;

export const inUse = (id) => values.has(id) && tools[id].fields.some((field) => isMain(field) && kept(id)[field.id]);

// The field that takes a text that comes from somewhere else, if the tool can take it.
export function target(id, text) {
  const field = tools[id].fields.find(isMain);
  const fitsInLine = text.length <= LONGEST_LINE && !text.includes("\n");
  const canTake = field?.type === "textarea" || (field?.type === "text" && fitsInLine);
  return canTake ? field : null;
}

// `accept` is a list as in HTML: ".pdf, image/*, text/plain".
function accepts(accept, file) {
  if (!accept) return true;
  const kinds = accept.split(",").map((kind) => kind.trim().toLowerCase());
  return kinds.some((kind) => {
    if (kind.startsWith(".")) return file.name.toLowerCase().endsWith(kind);
    if (kind.endsWith("/*")) return file.type.startsWith(kind.slice(0, -1));
    return file.type === kind;
  });
}

// The tools that open a file, each one with the field that takes it.
export function forFile(file) {
  return Object.entries(tools)
    .map(([id, { fields }]) => [id, fields.find((field) => field.type === "file")])
    .filter(([, field]) => field && accepts(field.accept, file));
}

// Puts a text in a tool and leaves its options as they were. Returns what it replaced.
export function put(id, text, options = {}) {
  const before = inUse(id) ? kept(id) : null;
  keep(id, { ...kept(id), ...options, [target(id, text).id]: text });
  return before;
}
