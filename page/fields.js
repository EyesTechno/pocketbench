// The fields of a tool: draws them, reads them, and fills them from a file, the clipboard or an example.
import { button, canHover, el } from "./dom.js";
import { createInput, fill, readInput } from "./field-input.js";
import { language, t } from "./language.js";
import { pasteButtons } from "./paste.js";

const LARGEST = 2e7; // Bytes of a file that goes in a text field.

export const isOptional = (field) => /\(optional\b/.test(field.label.en);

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

export class Fields {
  #fields;
  #fileField;
  #before;
  #update;
  #onEdit;
  #newTurn;
  #result;
  #inputs = {}; // The input of each field, by its id.

  // `before` has the values to start with. `update` runs the tool, `onEdit` too when it is someone who changed a value,
  // and `newTurn` cancels the runs that have not finished.
  constructor(tool, { before, update, onEdit, newTurn, result }) {
    this.#fields = tool.fields;
    this.#fileField = tool.fields.find((field) => field.type === "file");
    this.#before = before;
    this.#update = update;
    this.#onEdit = onEdit;
    this.#newTurn = newTurn;
    this.#result = result;
  }

  // Takes the files dropped or pasted on the page, if there is a field for them.
  get receive() {
    return this.#fileField && ((files) => this.#receive(files));
  }

  input(field) {
    return this.#inputs[field?.id];
  }

  read() {
    return Object.fromEntries(this.#fields.map((field) => [field.id, readInput(this.input(field), field)]));
  }

  // Fills some fields. The rest stay as they were.
  set(values) {
    for (const field of this.#fields.filter(({ id }) => id in values)) {
      const input = this.input(field);
      if (field.type === "checkbox") input.checked = values[field.id];
      else fill(input, field, values[field.id]);
    }
  }

  // A field can depend on what the others say.
  showOnlyNeeded(values) {
    for (const field of this.#fields.filter(({ when }) => when)) {
      this.input(field).closest(".field").hidden = !field.when(values);
    }
  }

  draw(field) {
    const value = field.id in this.#before ? this.#before[field.id] : field.value;
    this.#inputs[field.id] = createInput(field, value, this.#onEdit);
    const label = el("label", { htmlFor: `field-${field.id}`, textContent: field.label[language()] });
    if (field.type === "textarea") return this.#drawTextArea(field, label);
    const box = el("div", { className: `field ${field.type}` }, label, this.#drawLine(field));
    if (field.type === "file" && canHover.matches) box.append(el("small", { textContent: t("drop") }));
    return box;
  }

  #drawTextArea(field, label) {
    // A tool that takes files has a field for them.
    const opener = this.#fileField ? [] : this.#drawOpener(field);
    const strip = el("div", { className: "strip" }, label, ...this.#drawPaste(field), ...opener);
    const isSmall = !("example" in field) || isOptional(field);
    return el("div", { className: `field textarea${isSmall ? " small" : ""}` }, strip, this.input(field));
  }

  #drawLine(field) {
    const input = this.input(field);
    if (field.type === "country") return input.box;
    if (!pasteOptions(field)) return input;
    return el("div", { className: "line" }, input, ...this.#drawPaste(field));
  }

  #drawPaste(field) {
    // A tool that failed has already said why.
    const say = (text, isWrong) => {
      if (isWrong || !this.#result.hasMessage) this.#result.say(text, isWrong);
    };
    const options = { label: field.label[language()], ...pasteOptions(field), changed: this.#onEdit, say };
    return pasteButtons(this.input(field), options);
  }

  // Reads a text from a file, with a button or when it is dropped there.
  #drawOpener(field) {
    const picker = el("input", { type: "file", hidden: true });
    picker.onchange = () => {
      this.#open(field, picker.files[0]);
      picker.value = "";
    };
    this.input(field).ondrop = (event) => {
      const { files } = event.dataTransfer;
      if (!files.length) return;
      event.preventDefault();
      this.#open(field, files[0]);
    };
    const ariaLabel = `${t("file")}: ${field.label[language()]}`;
    return [button(t("file"), () => picker.click(), { ariaLabel }), picker];
  }

  async #open(field, file) {
    if (!file) return;
    const isLast = this.#newTurn();
    try {
      if (file.size > LARGEST) throw new Error(t("large"));
      const bytes = await file.arrayBuffer();
      if (!isLast()) return;
      fill(this.input(field), field, decode(field, bytes));
      this.#update();
    } catch (error) {
      this.#result.say(error.message, true);
    }
  }

  #receive(files) {
    const input = this.input(this.#fileField);
    input.files = files;
    input.replaced?.();
    this.#onEdit();
  }
}
