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

class Finder {
  #dialog = $("finder");
  #title;
  #pick;
  #only;
  #actions;
  #current;
  #isToSend;
  #input;
  #count = el("p", { className: "count", ariaLive: "polite" });
  #list;
  #options;

  constructor({ title, pick, only = () => true, actions = [], current, send = false }) {
    this.#title = title;
    this.#pick = pick;
    this.#only = only;
    this.#actions = actions;
    this.#current = current;
    this.#isToSend = send;
    this.#input = createSearchField(title);
    this.#list = el("div", { id: "found", role: "listbox", ariaLabel: title });
    this.#options = createOptions(this.#input, "tool", (run) => {
      this.#dialog.close();
      run();
    });
    this.#input.oninput = () => this.#draw();
    this.#input.onkeydown = (event) => this.#onKey(event);
  }

  open() {
    const dialog = this.#dialog;
    const close = () => dialog.close();
    dialog.onclose = () => dialog.replaceChildren();
    dialog.onclick = (event) => {
      if (event.target === dialog) close();
    };
    dialog.ariaLabel = this.#title;
    dialog.className = "";
    const ask = el("div", { className: "ask" }, this.#input, iconButton("close", t("close"), close));
    dialog.replaceChildren(ask, this.#count, this.#list);
    if (!dialog.open) dialog.showModal();
    this.#draw();
    this.#input.focus();
  }

  #onKey(event) {
    if (event.isComposing) return;
    const steps = STEPS[event.key];
    if (steps && !this.#options.isEmpty()) this.#options.move(steps);
    // A search field uses the first Escape to clear its text.
    else if (event.key === "Escape") this.#dialog.close();
    else if (event.key === "Enter") this.#options.pressMarked();
    else return;
    event.preventDefault();
  }

  #draw() {
    const query = this.#input.value.trim();
    this.#options.clear();
    if (query) this.#drawFound(query);
    else this.#drawAll();
    this.#options.mark(0);
    this.#list.scrollTop = 0;
  }

  #drawFound(query) {
    const exact = search(catalog, query, language()).filter(this.#only);
    const found = exact.length ? exact : searchClosest(catalog, query, language()).filter(this.#only);
    const isAsked = ([label]) => withoutAccents(label).includes(withoutAccents(query));
    const tools = found.map((id) => this.#toolOption(id));
    this.#list.replaceChildren(...tools, ...this.#actionGroup(this.#actions.filter(isAsked)));
    this.#count.textContent = countText(found.length, exact.length > 0);
  }

  #drawAll() {
    const first = this.#isToSend
      ? this.#toolGroup(t("related"), relatedTo(this.#current))
      : [...this.#toolGroup(t("recent"), recent()), ...this.#toolGroup(t("favourites"), favourites())];
    const categories = byCategory().flatMap(({ title, ids }) => this.#toolGroup(title, ids));
    this.#list.replaceChildren(...first, ...categories, ...this.#actionGroup(this.#actions));
    this.#count.textContent = "";
  }

  #toolGroup(label, ids) {
    const offered = ids.filter((id) => id !== this.#current && this.#only(id));
    return group(
      label,
      offered.map((id) => this.#toolOption(id)),
    );
  }

  #toolOption(id) {
    const option = this.#options.create(name(id), catalog[id].about[language()], () => this.#pick(id));
    option.dataset.tool = id;
    return option;
  }

  #actionGroup(actions) {
    const options = actions.map(([label, run]) => this.#options.create(label, "", run));
    return group(t("actions"), options);
  }
}

// `pick` gets the id of a tool. `only` says which ones to offer. `actions` are [name, function]. `send` is true to
// choose where a result goes, and then the first tools are those related to the `current` one.
export const openFinder = (request) => new Finder(request).open();
