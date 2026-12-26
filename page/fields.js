// The fields of a tool: draws them, reads them, and fills them from a file, the clipboard or an example.
import { createCountryInput } from "./country-input.js";
import { button, canHover, el } from "./dom.js";
import { language, t } from "./language.js";
import { pasteButtons, pasteRich } from "./paste.js";

const LARGEST = 2e7; // Bytes of a file that goes in a text field.
const FROM_HTML = ["min", "max", "step", "accept", "multiple", "inputMode"];

export const isOptional = (field) => /\(optional\b/.test(field.label.en);

// A text field turns the line breaks of Windows (CRLF) into LF. Where each byte counts, the text of a file is kept as
// it was until someone edits it.
function fill(input, field, text) {
  if (field.type === "country") return input.choose(text);
  input.value = text;
  input.source = field.exact ? text : undefined;
  input.replaced?.();
}

function setFiles(input, files) {
  const list = new DataTransfer();
  for (const file of files) list.items.add(file);
  input.files = list.files;
}

function readField(field, input) {
  if (field.type === "checkbox") return input.checked;
  if (field.type === "country") return input.country;
  if (field.type !== "file") return input.source ?? input.value;
  if (!field.multiple) return input.files[0] || null;
  return input.files.length ? [...input.files] : null;
}

function createInput(field) {
  const id = `field-${field.id}`;
  if (field.type === "textarea") {
    return el("textarea", { id, rows: 6, spellcheck: false, onpaste: field.rich ? pasteRich : null });
  }
  if (field.type === "select") {
    const options = Object.entries(field.options);
    return el(
      "select",
      { id },
      ...options.map(([value, label]) => el("option", { value, textContent: label[language()] })),
    );
  }
  const input = el("input", { id, type: field.type, autocomplete: "off" });
  for (const property of FROM_HTML) if (property in field) input[property] = field[property];
  return input;
}

// An input with its first value. `onEdit` runs when someone changes it.
function control(field, value, onEdit) {
  const input = field.type === "country" ? createCountryInput(field, value, onEdit) : createInput(field);
  input.setAttribute("aria-describedby", "status");
  if (field.type === "country") return input;
  if (field.type === "checkbox") input.checked = !!value;
  else if (field.type === "file") {
    if (value) setFiles(input, [value].flat());
  } else if (value !== undefined) fill(input, field, value);
  input.oninput = () => {
    input.source = undefined;
    onEdit();
  };
  return input;
}

// What the paste button of a field takes, or nothing if the field does not need one.
function pasteOptions(field) {
  if (field.type === "textarea") return { rich: field.rich };
  // A text that starts with a value, such as the flags of an expression, is quicker to type.
  if (field.type === "text" && !("value" in field)) return {};
  if (field.type === "file" && (!field.accept || field.accept.includes("image/"))) return { text: false, image: true };
}

// Throws what to say if the file is not a text.
function decode(field, bytes) {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: !!field.exact }).decode(bytes);
  } catch {
    throw new Error(t("binary"));
  }
  if (text.includes("\0")) throw new Error(t("binary"));
  return text;
}

// `before` has the values to start with. `update` runs the tool, `onEdit` too when it is someone who changed a value,
// and `newTurn` cancels the runs that have not finished.
export function createFields(tool, { before, update, onEdit, newTurn, result }) {
  const inputs = {};
  const fileField = tool.fields.find((field) => field.type === "file");

  async function open(field, file) {
    if (!file) return;
    const isLast = newTurn();
    try {
      if (file.size > LARGEST) throw new Error(t("large"));
      const bytes = await file.arrayBuffer();
      if (!isLast()) return;
      fill(inputs[field.id], field, decode(field, bytes));
      update();
    } catch (error) {
      result.say(error.message, true);
    }
  }

  function pasteButtonsFor(field) {
    // A tool that failed has already said why.
    const say = (text, isWrong) => {
      if (isWrong || !result.hasMessage()) result.say(text, isWrong);
    };
    const options = { label: field.label[language()], ...pasteOptions(field), changed: onEdit, say };
    return pasteButtons(inputs[field.id], options);
  }

  function drawLine(field) {
    const input = inputs[field.id];
    if (field.type === "country") return input.box;
    if (!pasteOptions(field)) return input;
    return el("div", { className: "line" }, input, ...pasteButtonsFor(field));
  }

  // Reads a text from a file, with a button or when it is dropped there.
  function openerFor(field) {
    const picker = el("input", { type: "file", hidden: true });
    picker.onchange = () => {
      open(field, picker.files[0]);
      picker.value = "";
    };
    inputs[field.id].ondrop = (event) => {
      const { files } = event.dataTransfer;
      if (!files.length) return;
      event.preventDefault();
      open(field, files[0]);
    };
    const openButton = button(t("file"), () => picker.click(), {
      ariaLabel: `${t("file")}: ${field.label[language()]}`,
    });
    return [openButton, picker];
  }

  function drawTextArea(field, label) {
    // A tool that takes files has a field for them.
    const opener = fileField ? [] : openerFor(field);
    const strip = el("div", { className: "strip" }, label, ...pasteButtonsFor(field), ...opener);
    const isSmall = !("example" in field) || isOptional(field);
    return el("div", { className: `field textarea${isSmall ? " small" : ""}` }, strip, inputs[field.id]);
  }

  function draw(field) {
    inputs[field.id] = control(field, field.id in before ? before[field.id] : field.value, onEdit);
    const label = el("label", { htmlFor: `field-${field.id}`, textContent: field.label[language()] });
    if (field.type === "textarea") return drawTextArea(field, label);
    const box = el("div", { className: `field ${field.type}` }, label, drawLine(field));
    if (field.type === "file" && canHover.matches) box.append(el("small", { textContent: t("drop") }));
    return box;
  }

  // Fills some fields. The rest stay as they were.
  function set(values) {
    for (const field of tool.fields.filter(({ id }) => id in values)) {
      const input = inputs[field.id];
      if (field.type === "checkbox") input.checked = values[field.id];
      else fill(input, field, values[field.id]);
    }
  }

  function receive(files) {
    const input = inputs[fileField.id];
    input.files = files;
    input.replaced?.();
    onEdit();
  }

  return {
    draw,
    set,
    read: () => Object.fromEntries(tool.fields.map((field) => [field.id, readField(field, inputs[field.id])])),
    // Takes the files dropped or pasted on the page.
    receive: fileField && receive,
    // A field can depend on what the others say.
    showOnlyNeeded(values) {
      for (const { id, when } of tool.fields) if (when) inputs[id].closest(".field").hidden = !when(values);
    },
    input: (field) => inputs[field?.id],
  };
}
