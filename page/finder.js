// The search of tools and actions. It opens over any tool, and it also chooses where to send a result.
import related from "../tools/related.js";
import { search, searchClosest } from "../tools/search.js";
import catalog from "./catalog.js";
import { $, el, iconButton } from "./dom.js";
import { language, name, t } from "./language.js";
import { createOptions, STEPS } from "./options.js";
import { favourites, recent } from "./remembered.js";
import { byCategory } from "./tree.js";

export function relatedTo(id) {
  const groups = related.filter((group) => group.includes(id));
  return [...new Set(groups.flat())].filter((other) => other !== id);
}

const withoutAccents = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const group = (label, options) => {
  if (!options.length) return [];
  const title = el("p", { textContent: label, ariaHidden: "true" });
  return [el("div", { role: "group", ariaLabel: label }, title, ...options)];
};

function countText(count, isExact) {
  if (!count) return t("none");
  if (!isExact) return t("closest");
  return count === 1 ? t("one") : `${count} ${t("many")}`;
}

function createSearchField(title) {
  const input = el("input", {
    type: "search",
    placeholder: title,
    ariaLabel: title,
    autocomplete: "off",
    spellcheck: false,
    enterKeyHint: "go",
    role: "combobox",
    ariaExpanded: "true",
    ariaAutoComplete: "list",
  });
  input.setAttribute("aria-controls", "found");
  return input;
}

// `pick` gets the id of a tool. `only` says which ones to offer. `actions` are [name, function].
export function openFinder({ title, pick, only = () => true, actions = [], current, send = false }) {
  const dialog = $("finder");
  const input = createSearchField(title);
  const count = el("p", { className: "count", ariaLive: "polite" });
  const list = el("div", { id: "found", role: "listbox", ariaLabel: title });
  const close = () => dialog.close();
  const options = createOptions(input, "tool", (run) => {
    close();
    run();
  });

  function toolOption(id) {
    const option = options.create(name(id), catalog[id].about[language()], () => pick(id));
    option.dataset.tool = id;
    return option;
  }
  const toolGroup = (label, ids) => group(label, ids.filter((id) => id !== current && only(id)).map(toolOption));
  const actionGroup = (some) =>
    group(
      t("actions"),
      some.map(([label, run]) => options.create(label, "", run)),
    );

  function drawFound(query) {
    const exact = search(catalog, query, language()).filter(only);
    const found = exact.length ? exact : searchClosest(catalog, query, language()).filter(only);
    const isAsked = ([label]) => withoutAccents(label).includes(withoutAccents(query));
    list.replaceChildren(...found.map(toolOption), ...actionGroup(actions.filter(isAsked)));
    count.textContent = countText(found.length, exact.length > 0);
  }
  function drawAll() {
    const first = send
      ? toolGroup(t("related"), relatedTo(current))
      : [...toolGroup(t("recent"), recent()), ...toolGroup(t("favourites"), favourites())];
    const categories = byCategory().flatMap(({ title: label, ids }) => toolGroup(label, ids));
    list.replaceChildren(...first, ...categories, ...actionGroup(actions));
    count.textContent = "";
  }
  function draw() {
    const query = input.value.trim();
    options.clear();
    if (query) drawFound(query);
    else drawAll();
    options.mark(0);
    list.scrollTop = 0;
  }

  input.oninput = draw;
  input.onkeydown = (event) => {
    if (event.isComposing) return;
    const steps = STEPS[event.key];
    if (steps && !options.isEmpty()) options.move(steps);
    // A search field uses the first Escape to clear its text.
    else if (event.key === "Escape") close();
    else if (event.key === "Enter") options.pressMarked();
    else return;
    event.preventDefault();
  };
  dialog.onclose = () => dialog.replaceChildren();
  dialog.onclick = (event) => {
    if (event.target === dialog) close();
  };
  dialog.ariaLabel = title;
  dialog.className = "";
  const ask = el("div", { className: "ask" }, input, iconButton("close", t("close"), close));
  dialog.replaceChildren(ask, count, list);
  if (!dialog.open) dialog.showModal();
  draw();
  input.focus();
}
