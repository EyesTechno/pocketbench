// Draws a tool from its definition and runs it: the fields, the actions and the result.
import * as tools from "../tools/index.js";
import { drawAside, heading } from "./aside.js";
import { drop, kept } from "./bench.js";
import { $, button, el, paint, showIf } from "./dom.js";
import { createFields } from "./fields.js";
import { name, t } from "./language.js";
import { createResult } from "./result.js";
import { chosen, turns } from "./run.js";
import { createRunner } from "./runner.js";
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

// `replaced` has the values that a text from another tool took the place of, and `restore` puts some back. `changed`
// runs when the favourites change. Returns what the rest of the page can do with the tool on screen.
export function drawTool(id, { replaced, send, restore, changed }) {
  const tool = tools[id];
  const { examples, needed, main, options, shape } = sortFields(tool);
  const newTurn = turns();
  const result = createResult(id, { send });
  const fields = createFields(tool, {
    before: { ...chosen(id), ...kept(id) },
    result,
    newTurn,
    update: () => runner.update(),
    onEdit: () => runner.edit(),
  });
  const onAsked = (asked) => {
    exampleButton.hidden = !examples.some((field) => asked.includes(field));
  };
  const runner = createRunner(id, { needed, fields, result, newTurn, onAsked });

  const use = (values) => {
    fields.set(values);
    runner.update();
  };
  const useExample = () => use(Object.fromEntries(examples.map((field) => [field.id, field.example])));
  const clear = () => {
    drop(id);
    restore(null);
  };
  // A text that someone typed has only one result, so a new one starts without it.
  const renew = (pressed) => {
    const typed = tool.fields.filter((field) => field.type === "text");
    fields.set(Object.fromEntries(typed.map((field) => [field.id, ""])));
    runner.update(pressed);
  };
  // Opening the tool or changing an option makes a new result without copying it. These two are for someone who asks.
  const again = () => renew("copy");
  const make = () => renew("make");

  const exampleButton = button(t("example"), useExample);
  const actions = [
    ...showIf(
      tool.again,
      el("button", { type: "submit", className: "primary", textContent: t("again") }),
      button(t("make"), make),
    ),
    ...showIf(examples.length, exampleButton),
    ...showIf(needed.length, button(t("clear"), clear)),
  ];
  const form = drawForm({
    replaced,
    onUndo: () => restore(replaced),
    // Enter in a field does the same as "Generate and copy".
    onSubmit: () => tool.again && again(),
    main: main.map(fields.draw),
    options: options.map(fields.draw),
    actions,
  });
  const work = el("div", { className: `work ${shape}` }, form, result.element);

  document.title = `${name(id)} | Pocketbench`;
  $("view").className = "tool";
  paint(heading(id, changed), work);
  form.after(splitter(work, shape));
  drawAside(id, use);
  runner.update();
  return {
    read: fields.read,
    receive: fields.receive,
    copy: result.copyFirst,
    again: tool.again && again,
    make: tool.again && make,
    clear: needed.length && clear,
    example: examples.length && useExample,
    first: fields.input(main[0] || options[0]),
  };
}
