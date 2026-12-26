// A favourite generator works from the start page, with the options of the last time.
import { firstValue } from "../tools/first-value.js";
import { button, el, showIf } from "./dom.js";
import { language, name, t } from "./language.js";
import { load } from "./load.js";
import { chosen, copyFirstOf, messageOf, partsOf, select, turns } from "./run.js";

async function make(id) {
  const { tool } = await load(id);
  const values = Object.fromEntries(tool.fields.map((field) => [field.id, firstValue(field)]));
  return tool.run({ ...values, ...chosen(id, tool) }, language());
}

export function drawQuick(id) {
  const status = el("p", { role: "status" });
  const out = el("div");
  const newTurn = turns();

  async function run() {
    const isLast = newTurn();
    status.textContent = "";
    try {
      const result = make(id);
      const copied = copyFirstOf(result);
      const [{ label, value, dir = "" }] = partsOf(await result);
      if (!isLast()) return;
      const pre = el("pre", { tabIndex: 0, role: "group", ariaLabel: label[language()], textContent: value, dir });
      // Some results need a warning, which goes after the name.
      const warning = el("p", { textContent: label[language()] });
      out.replaceChildren(...showIf(warning.textContent.includes(": "), warning), pre);
      const isCopied = await copied;
      if (!isLast()) return;
      if (!isCopied) select(pre);
      status.textContent = t(isCopied ? "fresh" : "blocked");
    } catch (error) {
      if (!isLast()) return;
      out.replaceChildren();
      status.textContent = messageOf(error);
    }
  }

  const start = button(t("again"), run, { ariaLabel: `${t("again")}: ${name(id)}` });
  start.dataset.tool = id;
  return el("div", { className: "quick" }, start, status, out);
}
