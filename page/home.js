// The start page: what to do with a text, the tools for every day and all the others by category.
import everyday from "../tools/often.js";
import { forFile, keep, kept, put, target } from "./bench.js";
import catalog from "./catalog.js";
import { $, button, el, paint, showIf } from "./dom.js";
import { guess } from "./guess.js";
import { language, name, t } from "./language.js";
import { pasteButtons } from "./paste.js";
import { drawQuick } from "./quick.js";
import { favourites } from "./remembered.js";
import { byCategory, recentRows } from "./tree.js";

// The field that takes a text or a file, with a button for each tool that can open it.
class Opener {
  #go;
  #area = el("textarea", { id: "anything", rows: 3, spellcheck: false });
  #status = el("p", { role: "status" });
  #answer = el("div", { className: "guesses", role: "group", ariaLabel: t("pasted") });

  constructor(go) {
    this.#go = go;
    this.#area.oninput = () => {
      this.#offerForText();
      this.#status.textContent = "";
    };
    const buttons = pasteButtons(this.#area, {
      label: t("input"),
      image: true,
      files: (files) => this.receive(files),
      changed: () => this.#offerForText(),
      say: (text, isWrong) => this.#say(text, isWrong),
    });
    const label = el("label", { htmlFor: "anything", textContent: t("paste") });
    const top = el("div", { className: "top" }, label, ...buttons);
    this.element = el("div", { className: "paste" }, top, this.#area, this.#status, this.#answer);
  }

  // Takes the files dropped or pasted on the page.
  receive(list) {
    const files = [...list];
    this.#area.value = files.map((file) => file.name).join("\n");
    this.#area.replaced();
    this.#offer(forFile(files[0]).map(([id, field]) => [id, () => this.#openFiles(id, field, files)]));
  }

  #offerForText() {
    const text = this.#area.value.trim();
    const found = guess(text).filter(([id]) => Object.hasOwn(catalog, id) && target(id, text));
    this.#offer(found.map(([id, options]) => [id, () => this.#openText(id, options)]));
  }

  // `choices` are [id, function].
  #offer(choices) {
    const title = el("span", { textContent: t("pasted"), ariaHidden: "true" });
    const buttons = choices.map(([id, open]) => {
      const choice = button(name(id), open);
      choice.dataset.tool = id;
      return choice;
    });
    this.#answer.replaceChildren(...showIf(choices.length, title), ...buttons);
  }

  #openText(id, options) {
    const text = this.#area.value;
    const takesLines = target(id, "\n");
    this.#go(id, put(id, takesLines ? text : text.trim(), options));
  }

  #openFiles(id, field, files) {
    keep(id, { ...kept(id), [field.id]: field.multiple ? files : files[0] });
    this.#go(id);
  }

  #say(text, isWrong = false) {
    this.#status.textContent = text;
    this.#status.classList.toggle("wrong", isWrong);
  }
}

function drawWelcome() {
  const count = el("strong", { textContent: `${Object.keys(catalog).length} ${t("count")}. ` });
  return el("header", {}, el("h1", { textContent: "Pocketbench" }), el("p", {}, count, t("lead")));
}

function toolCard(id, isFavourite) {
  const title = el("strong", { textContent: name(id) });
  const about = el("span", { textContent: catalog[id].about[language()] });
  const canRunHere = isFavourite && catalog[id].again;
  return el("li", {}, el("a", { href: `#${id}` }, title, about), ...(canRunHere ? [drawQuick(id)] : []));
}

function drawGroup(title, ids, { className = "", isFavourites = false } = {}) {
  if (!ids.length) return [];
  const cards = ids.map((id) => toolCard(id, isFavourites));
  const list = el("ul", { className: "links" }, ...cards);
  return [el("section", { className }, el("h2", { textContent: title }), list)];
}

function drawCategory({ title, ids }) {
  const links = ids.map((id) => el("li", {}, el("a", { href: `#${id}`, textContent: name(id) })));
  const summary = el("summary", {}, title, el("span", { textContent: ids.length }));
  return el("details", {}, summary, el("ul", {}, ...links));
}

// `go` opens a tool. Returns what takes the files dropped or pasted on the page.
export function drawHome({ go }) {
  const opener = new Opener(go);
  const starred = favourites();
  const isNew = (id) => !starred.includes(id);
  const lately = recentRows().filter((id) => id && isNew(id));
  const often = everyday.filter((id) => Object.hasOwn(catalog, id) && isNew(id));
  const categories = el("div", { className: "groups" }, ...byCategory().map(drawCategory));

  document.title = "Pocketbench";
  $("view").className = "home";
  paint(
    drawWelcome(),
    opener.element,
    ...drawGroup(t("favourites"), starred, { isFavourites: true }),
    ...drawGroup(t("recent"), lately, { className: "narrow" }),
    ...drawGroup(t("often"), often),
    el("section", { className: "all" }, el("h2", { textContent: t("all") }), categories),
  );
  return (files) => opener.receive(files);
}
