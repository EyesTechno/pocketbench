// Runs the generators and copies what they make.
import * as tools from "../tools/index.js";
import { both, language, load, save } from "./base.js";

// The options chosen in each generator, so that a favourite one is ready to use. Never a text that someone typed.
const OPTIONS = ["select", "number", "checkbox"];
const readOptions = () => { try { return Object(JSON.parse(load("options"))); } catch { return {}; } };
export function chosen(id) {
  const saved = tools[id].again && Object.hasOwn(readOptions(), id) ? Object(readOptions()[id]) : {};
  return Object.fromEntries(tools[id].fields.filter((f) => OPTIONS.includes(f.type) && Object.hasOwn(saved, f.id) && typeof saved[f.id] === (f.type === "checkbox" ? "boolean" : "string") && (!f.options || Object.hasOwn(f.options, saved[f.id]))).map((f) => [f.id, saved[f.id]]));
}
export const remember = (id, values) => save("options", JSON.stringify({ ...readOptions(), [id]: Object.fromEntries(tools[id].fields.filter((f) => OPTIONS.includes(f.type)).map((f) => [f.id, values[f.id]])) }));

export const partsOf = (result) => (typeof result === "string" ? [{ label: both("result"), value: result }] : result);

// Copies a text, or the promise of one. Safari only allows it if it starts in the click itself, so nothing can be awaited before calling this.
export async function write(text) {
  if (typeof text === "string") return navigator.clipboard.writeText(text);
  if (!window.ClipboardItem || !navigator.clipboard.write) return navigator.clipboard.writeText(await text);
  return navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((s) => new Blob([s], { type: "text/plain" })) })]);
}
// Runs a generator and copies its first result. `copied` says whether it could.
export function generate(id, values) {
  const result = tools[id].run(values, language()), first = (r) => partsOf(r)[0].value;
  return { result, copied: write(result instanceof Promise ? result.then(first) : first(result)).then(() => true, () => false) };
}
export const select = (pre) => getSelection().selectAllChildren(pre);
