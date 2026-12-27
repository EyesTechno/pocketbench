// Draws a tool from its definition and runs it: the fields, the actions and the result.
import { drawAside } from "./aside.js";
import { drop, kept } from "./bench.js";
import { button, el, showIf } from "./dom.js";
import { createFields } from "./fields.js";
import { t } from "./language.js";
import { Result } from "./result.js";
import { chosen, turns } from "./run.js";
import { Runner } from "./runner.js";
import { splitter } from "./splitter.js";

// What the tool works on goes in the main panel, and what only changes how it works, in the options.
function sortFields({ fields, layout }) {
  const examples = fields.filter((field) => "example" in field);
  // With none of these there is nothing to work on yet.
  const needed = fields.filter((field) => field.type === "file" || "example" in field);
  const isMain = (field) => needed.includes(field) || field.type === "textarea";
  const main = fields.filter(isMain);
  const options = fields.filter((field) => !isMain(field));
  const shape = layout || (main.some((field) => field.type === "textarea") ? "text" : "form");
  return { examples, needed, main, options, shape };
}

function drawForm({ replaced, onUndo, onSubmit, main, options, actions }) {
  const form = el("form", { ariaLabel: t("input") });
  form.onsubmit = (event) => {
    event.preventDefault();
    onSubmit();
  };
  if (replaced) form.append(el("p", { className: "note" }, t("replaced"), " ", button(t("undo"), onUndo)));
  if (main.length) form.append(el("div", { className: "main" }, ...main));
  const foot = el("div", { className: "foot" });
  if (options.length) {
    foot.append(el("div", { className: "options", role: "group", ariaLabel: t("options") }, ...options));
  }
  if (actions.length) foot.append(el("div", { className: "actions" }, ...actions));
  form.append(foot);
  return form;
}

// The tool on screen, and what its buttons and the shortcuts do.
class OpenTool {
  #id;
  #tool;
  #sorted;
  #restore;
  #result;
  #fields;
  #runner;
  #exampleButton = button(t("example"), () => this.#useExample());

  constructor(id, tool, { send, restore }) {
    this.#id = id;
    this.#tool = tool;
    this.#sorted = sortFields(tool);
    this.#restore = restore;
    const newTurn = turns();
    this.#result = new Result(id, { send });
    this.#fields = createFields(tool, {
      before: { ...chosen(id, tool), ...kept(id) },
      result: this.#result,
      newTurn,
      update: () => this.#runner.update(),
      onEdit: () => this.#runner.edit(),
    });
    this.#runner = new Runner(id, tool, {
      needed: this.#sorted.needed,
      fields: this.#fields,
      result: this.#result,
      newTurn,
      onAsked: (asked) => this.#offerExample(asked),
    });
  }

  draw(header, replaced) {
    const { main, options, shape } = this.#sorted;
    const form = drawForm({
      replaced,
      onUndo: () => this.#restore(replaced),
      // Enter in a field does the same as "Generate and copy".
      onSubmit: () => this.#tool.again && this.#renew("copy"),
      main: main.map((field) => this.#fields.draw(field)),
      options: options.map((field) => this.#fields.draw(field)),
      actions: this.#drawActions(),
    });
    const work = el("div", { className: `work ${shape}` }, form, this.#result.element);
    header.after(work);
    form.after(splitter(work, shape));
  }

  run() {
    this.#runner.update();
  }

  use(values) {
    this.#fields.set(values);
    this.run();
  }

  // What the rest of the page can do with the tool.
  get actions() {
    const { examples, needed, main, options } = this.#sorted;
    const { again } = this.#tool;
    return {
      read: () => this.#fields.read(),
      receive: this.#fields.receive,
      copy: () => this.#result.copyFirst(),
      again: again && (() => this.#renew("copy")),
      make: again && (() => this.#renew("make")),
      clear: needed.length && (() => this.#clear()),
      example: examples.length && (() => this.#useExample()),
      first: this.#fields.input(main[0] || options[0]),
    };
  }

  #drawActions() {
    const { examples, needed } = this.#sorted;
    const again = el("button", { type: "submit", className: "primary", textContent: t("again") });
    const make = button(t("make"), () => this.#renew("make"));
    const clear = button(t("clear"), () => this.#clear());
    return [
      ...showIf(this.#tool.again, again, make),
      ...showIf(examples.length, this.#exampleButton),
      ...showIf(needed.length, clear),
    ];
  }

  #offerExample(asked) {
    this.#exampleButton.hidden = !this.#sorted.examples.some((field) => asked.includes(field));
  }

  #useExample() {
    this.use(Object.fromEntries(this.#sorted.examples.map((field) => [field.id, field.example])));
  }

  #clear() {
    drop(this.#id);
    this.#restore(null);
  }

  // Opening the tool or changing an option makes a new result without copying it. This is for someone who asks, and
  // `pressed` is "copy" or "make". A text that someone typed has only one result, so a new one starts without it.
  #renew(pressed) {
    const typed = this.#tool.fields.filter((field) => field.type === "text");
    this.#fields.set(Object.fromEntries(typed.map((field) => [field.id, ""])));
    this.#runner.update(pressed);
  }
}

// Draws under `header`. `replaced` has the values that a text from another tool took the place of, and `restore` puts
// some back. Returns what the rest of the page can do with the tool on screen.
export function drawTool(id, { tool, help }, { header, replaced, send, restore }) {
  const open = new OpenTool(id, tool, { send, restore });
  open.draw(header, replaced);
  drawAside(id, { tool, help }, (values) => open.use(values));
  open.run();
  return open.actions;
}
