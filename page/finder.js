// The search of tools and actions. It opens over any tool, and it also chooses where to send a result.
import * as tools from "../tools/index.js";
import related from "../tools/related.js";
import { search } from "../tools/search.js";
import { $, el, favourites, iconButton, language, name, recent, t } from "./base.js";
import { byCategory } from "./side.js";

export const relatedTo = (id) => [...new Set(related.filter((group) => group.includes(id)).flat())].filter((other) => other !== id);

// `pick` gets the id of a tool. `only` says which ones to offer. `actions` are [name, function].
export function openFinder({ title, pick, only = () => true, actions = [], current, send = false, browse = false }) {
  const dialog = $("finder"), list = el("div", { id: "found", role: "listbox", ariaLabel: title });
  const input = el("input", { type: "search", placeholder: title, ariaLabel: title, autocomplete: "off", spellcheck: false, enterKeyHint: "go", role: "combobox", ariaExpanded: "true", ariaAutoComplete: "list" });
  const count = el("p", { className: "count", ariaLive: "polite" });
  input.setAttribute("aria-controls", "found");
  let options = [], at = 0;
  const mark = (to) => {
    options[at]?.setAttribute("aria-selected", "false");
    at = to;
    if (!options[at]) return input.removeAttribute("aria-activedescendant");
    options[at].setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", options[at].id);
    options[at].scrollIntoView({ block: "nearest" });
  };
  const option = (label, note, run) => {
    const e = el("div", { role: "option", id: `option-${options.length}`, ariaSelected: "false", onclick: () => { dialog.close(); run(); } }, el("strong", { textContent: label }), el("span", { textContent: note }));
    options.push(e);
    return e;
  };
  const choice = (id) => option(name(id), tools[id].about[language()], () => pick(id));
  const group = (label, kids) => (kids.length ? [el("div", { role: "group", ariaLabel: label }, el("p", { textContent: label, ariaHidden: "true" }), ...kids)] : []);
  const offered = (ids) => ids.filter((id) => id !== current && only(id));
  const draw = () => {
    const query = input.value.trim(), plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    options = [];
    if (query) {
      const found = search(tools, query, language()).filter(only), extra = actions.filter(([label]) => plain(label).includes(plain(query)));
      list.replaceChildren(...found.map(choice), ...group(t("actions"), extra.map(([label, run]) => option(label, "", run))));
      count.textContent = !found.length ? t("none") : found.length === 1 ? t("one") : `${found.length} ${t("many")}`;
    } else {
      const first = send ? group(t("related"), offered(relatedTo(current)).map(choice)) : [...group(t("recent"), offered(recent()).map(choice)), ...group(t("favourites"), offered(favourites()).map(choice))];
      list.replaceChildren(...first, ...byCategory().flatMap(([, label, ids]) => group(label, offered(ids).map(choice))), ...group(t("actions"), actions.map(([label, run]) => option(label, "", run))));
      count.textContent = "";
    }
    at = 0; mark(0); list.scrollTop = 0;
  };
  input.oninput = draw;
  input.onkeydown = (e) => {
    if (e.isComposing) return;
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, PageDown: at + 8, PageUp: at - 8 }[e.key];
    if (to !== undefined && options.length) { e.preventDefault(); mark(Math.abs(to - at) === 1 ? (to + options.length) % options.length : Math.min(options.length - 1, Math.max(0, to))); }
    // A search field uses the first Escape to clear its text.
    else if (e.key === "Escape") { e.preventDefault(); dialog.close(); }
    else if (e.key === "Enter") { e.preventDefault(); options[at]?.click(); }
  };
  dialog.onclose = () => dialog.replaceChildren();
  dialog.ariaLabel = title;
  const close = iconButton("close", t("close"), () => dialog.close());
  dialog.replaceChildren(el("div", { className: "ask" }, input, close), count, list);
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
  if (!dialog.open) dialog.showModal();
  draw();
  // To browse on a phone, the keyboard would only hide half of the list.
  (browse ? close : input).focus();
}
