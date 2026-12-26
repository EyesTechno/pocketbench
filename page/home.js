// The start page: what to do with a text, the tools for every day and all the others by category.
import { forFile, keep, kept, put, target } from "./bench.js";
import catalog from "./catalog.js";
import { $, button, el, paint, showIf } from "./dom.js";
import { guess } from "./guess.js";
import { language, name, t } from "./language.js";
import { pasteButtons } from "./paste.js";
import { drawQuick } from "./quick.js";
import { favourites } from "./remembered.js";
import { byCategory, recentRows } from "./tree.js";

const OFTEN = [
  "json",
  "diff",
  "jwt",
  "uuid",
  "imageBase64",
  "base64",
  "timestamp",
  "regex",
  "imageConvert",
  "password",
  "people",
  "color",
];

// The field that takes a text or a file, with a button for each tool that can open it. Returns the element and what
// takes the files dropped or pasted on the page.
function drawOpener(go) {
  const area = el("textarea", { id: "anything", rows: 3, spellcheck: false });
  const answer = el("div", { className: "guesses", role: "group", ariaLabel: t("pasted") });
  const status = el("p", { role: "status" });

  // `choices` are [id, function].
  function offer(choices) {
    const title = el("span", { textContent: t("pasted"), ariaHidden: "true" });
    const buttons = choices.map(([id, open]) => {
      const choice = button(name(id), open);
      choice.dataset.tool = id;
      return choice;
    });
    answer.replaceChildren(...showIf(choices.length, title), ...buttons);
  }
  function openText(id, options) {
    const takesLines = target(id, "\n");
    go(id, put(id, takesLines ? area.value : area.value.trim(), options));
  }
  function offerForText() {
    const text = area.value.trim();
    const found = guess(text).filter(([id]) => Object.hasOwn(catalog, id) && target(id, text));
    offer(found.map(([id, options]) => [id, () => openText(id, options)]));
  }
  function receive(list) {
    const files = [...list];
    area.value = files.map((file) => file.name).join("\n");
    area.replaced();
    const open = (id, field) => {
      keep(id, { ...kept(id), [field.id]: field.multiple ? files : files[0] });
      go(id);
    };
    offer(forFile(files[0]).map(([id, field]) => [id, () => open(id, field)]));
  }
  function say(text, isWrong = false) {
    status.textContent = text;
    status.classList.toggle("wrong", isWrong);
  }

  area.oninput = offerForText;
  area.addEventListener("input", () => {
    status.textContent = "";
  });
  const buttons = pasteButtons(area, { label: t("input"), image: true, files: receive, changed: offerForText, say });
  const label = el("label", { htmlFor: "anything", textContent: t("paste") });
  const top = el("div", { className: "top" }, label, ...buttons);
  return { element: el("div", { className: "paste" }, top, area, status, answer), receive };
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
  const opener = drawOpener(go);
  const starred = favourites();
  const isNew = (id) => !starred.includes(id);
  const lately = recentRows().filter((id) => id && isNew(id));
  const often = OFTEN.filter((id) => Object.hasOwn(catalog, id) && isNew(id));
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
  return opener.receive;
}
