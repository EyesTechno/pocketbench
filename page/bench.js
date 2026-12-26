// What is written in each tool while the page is open, so that going to another tool and back loses nothing. It lives in memory only.
import * as tools from "../tools/index.js";

const values = new Map();
export const kept = (id) => values.get(id);
export const keep = (id, now) => values.set(id, now);
export const drop = (id) => values.delete(id);

const main = (tool) => tool.fields.filter((f) => f.type === "file" || "example" in f);
export const inUse = (id) => values.has(id) && main(tools[id]).some((f) => values.get(id)[f.id]);

// The field that takes a text that comes from somewhere else, if the tool can take it.
export function target(id, text) {
  const field = main(tools[id])[0];
  return field?.type === "textarea" || (field?.type === "text" && text.length <= 2000 && !text.includes("\n")) ? field : null;
}

// The tools that open a file, and the field that takes it.
export const forFile = (file) => Object.entries(tools).flatMap(([id, { fields }]) => {
  const field = fields.find((f) => f.type === "file"), accept = field?.accept?.split(",").map((s) => s.trim().toLowerCase());
  const fits = field && (!accept || accept.some((a) => (a.startsWith(".") ? file.name.toLowerCase().endsWith(a) : a.endsWith("/*") ? file.type.startsWith(a.slice(0, -1)) : file.type === a)));
  return fits ? [[id, field]] : [];
});

// Puts a text in a tool and leaves its options as they were. Returns what it replaced.
export function put(id, text, options = {}) {
  const before = inUse(id) ? kept(id) : null;
  keep(id, { ...kept(id), ...options, [target(id, text).id]: text });
  return before;
}
