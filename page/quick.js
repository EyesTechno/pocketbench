// A favourite generator works from the start page, with the options of the last time.
import * as tools from "../tools/index.js";
import { button, el } from "./dom.js";
import { language, name, t } from "./language.js";
import { chosen, generate, messageOf, partsOf, select, turns } from "./run.js";

function firstValue(field) {
  if (field.value !== undefined) return field.value;
  if (field.type === "checkbox") return false;
  return field.options ? Object.keys(field.options)[0] : "";
}

export function drawQuick(id) {
  const status = el("p", { role: "status" });
  const out = el("div");
  const newTurn = turns();

  async function run() {
    const isLast = newTurn();
    status.textContent = "";
    try {
      const values = Object.fromEntries(tools[id].fields.map((field) => [field.id, firstValue(field)]));
      const { result, copied } = generate(id, { ...values, ...chosen(id) });
      const [{ label, value }] = partsOf(await result);
      if (!isLast()) return;
      const pre = el("pre", { tabIndex: 0, role: "group", ariaLabel: label[language()], textContent: value });
      out.replaceChildren(pre);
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
  return el("div", { className: "quick" }, start, status, out);
}
