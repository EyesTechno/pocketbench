// The input of one field of a tool: makes it, fills it and reads it.
import { createCountryInput } from "./country-input.js";
import { el } from "./dom.js";
import { language } from "./language.js";
import { pasteRich } from "./paste.js";

const FROM_HTML = ["min", "max", "step", "accept", "multiple", "inputMode"];

// A text field turns the line breaks of Windows (CRLF) into LF. Where each byte counts, the text of a file is kept as
// it was until someone edits it.
export function fill(input, field, text) {
  if (field.type === "country") return input.choose(text);
  input.value = text;
  input.source = field.exact ? text : undefined;
  input.replaced?.();
}

export function readInput(input, field) {
  if (field.type === "checkbox") return input.checked;
  if (field.type === "country") return input.country;
  if (field.type !== "file") return input.source ?? input.value;
  if (!field.multiple) return input.files[0] || null;
  return input.files.length ? [...input.files] : null;
}

function setFiles(input, files) {
  const list = new DataTransfer();
  for (const file of files) list.items.add(file);
  input.files = list.files;
}

function createSelect(id, options) {
  const drawOption = ([value, label]) => el("option", { value, textContent: label[language()] });
  return el("select", { id }, ...Object.entries(options).map(drawOption));
}

function createEmpty(field) {
  const id = `field-${field.id}`;
  if (field.type === "textarea") {
    return el("textarea", { id, rows: 6, spellcheck: false, onpaste: field.rich ? pasteRich : null });
  }
  if (field.type === "select") return createSelect(id, field.options);
  const input = el("input", { id, type: field.type, autocomplete: "off" });
  for (const property of FROM_HTML) if (property in field) input[property] = field[property];
  return input;
}

function setFirst(input, field, value) {
  if (field.type === "checkbox") input.checked = !!value;
  else if (field.type !== "file") fill(input, field, value);
  else setFiles(input, [value].flat());
}

// An input with its first value, if it has one. `onEdit` runs when someone changes it.
export function createInput(field, value, onEdit) {
  const input = field.type === "country" ? createCountryInput(field, value, onEdit) : createEmpty(field);
  input.setAttribute("aria-describedby", "status");
  if (field.type === "country") return input;
  if (value !== undefined && value !== null) setFirst(input, field, value);
  input.oninput = () => {
    input.source = undefined;
    onEdit();
  };
  return input;
}
