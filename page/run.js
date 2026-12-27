// Runs the generators and copies what they make.
import { inBoth, language, nearestCountry, t } from "./language.js";
import { loadObject, save } from "./remembered.js";

// The options chosen in each generator, so that a favourite one is ready to use. Never a text that someone typed.
const OPTIONS = ["select", "number", "checkbox", "country"];
const optionsOf = (tool) => tool.fields.filter((field) => OPTIONS.includes(field.type));

// What was saved could be from another version of the tool.
function isValid(field, value) {
  if (typeof value !== (field.type === "checkbox" ? "boolean" : "string")) return false;
  if (field.countries) return field.countries.includes(value);
  return !field.options || Object.hasOwn(field.options, value);
}

// Before someone chooses a country, it is that of the browser.
function guessed(tool) {
  const fields = tool.fields.filter(({ type }) => type === "country");
  return Object.fromEntries(fields.map((field) => [field.id, nearestCountry(field)]));
}

function saved(id, tool) {
  const all = loadObject("options");
  if (!tool.again || !Object.hasOwn(all, id)) return {};
  const values = Object(all[id]);
  const valid = optionsOf(tool).filter((field) => Object.hasOwn(values, field.id) && isValid(field, values[field.id]));
  return Object.fromEntries(valid.map((field) => [field.id, values[field.id]]));
}

export const chosen = (id, tool) => ({ ...guessed(tool), ...saved(id, tool) });

export function remember(id, tool, values) {
  const options = Object.fromEntries(optionsOf(tool).map((field) => [field.id, values[field.id]]));
  save("options", JSON.stringify({ ...loadObject("options"), [id]: options }));
}

export const partsOf = (result) => (typeof result === "string" ? [{ label: inBoth("result"), value: result }] : result);

// Copies a text, or the promise of one. Safari only allows it if it starts in the click itself, so nothing can be
// awaited before calling this.
export async function write(text) {
  if (typeof text === "string") return navigator.clipboard.writeText(text);
  if (!window.ClipboardItem || !navigator.clipboard.write) return navigator.clipboard.writeText(await text);
  const blob = text.then((string) => new Blob([string], { type: "text/plain" }));
  return navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
}

// Copies the first part of what a generator made, or will make. Returns whether it could.
export function copyFirstOf(made) {
  const first = (result) => partsOf(result)[0].value;
  const copying = write(made instanceof Promise ? made.then(first) : first(made));
  return copying.then(
    () => true,
    () => false,
  );
}

export const select = (element) => getSelection().selectAllChildren(element);

// What browsers throw when there is no room for a list inside thousands of lists, or for a text that is too long.
// Firefox has its own error for the first.
const isOutOfRoom = (error) => error instanceof RangeError || error.name === "InternalError";

// The message of an error that a tool explains, or of one that nobody expected.
export function messageOf(error) {
  if (error.text) return error.text[language()];
  return isOutOfRoom(error) ? t("tooBig") : error.message;
}

// A run can finish after a newer one. Each call starts a turn and returns a function that says if it is still the last.
export function turns() {
  let last = 0;
  return () => {
    const mine = ++last;
    return () => mine === last;
  };
}
