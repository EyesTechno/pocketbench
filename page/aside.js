// What is around a tool: its name with the buttons, and the help beside it.
import help from "../tools/help.js";
import * as tools from "../tools/index.js";
import { $, button, canHover, el, iconButton, isMac, showIf } from "./dom.js";
import { relatedTo } from "./finder.js";
import { language, name, t } from "./language.js";
import { favourites, setFavourite, setSize, size } from "./remembered.js";

const COMMAND = isMac ? "⌘ " : "Ctrl ";
// Without a choice, the help is open where there is room for it.
const hasRoom = matchMedia("(min-width: 1280px)");
const isHelpOpen = () => size("aside") ?? hasRoom.matches;

function favouriteButton(id, changed) {
  const star = iconButton("star", t("favourite"), () => {
    const isFavourite = star.ariaPressed !== "true";
    setFavourite(id, isFavourite);
    star.ariaPressed = String(isFavourite);
    changed();
  });
  star.classList.add("star");
  star.ariaPressed = String(favourites().includes(id));
  return star;
}

function helpButton() {
  const toggle = () => {
    setSize("aside", !isHelpOpen());
    show();
  };
  const element = iconButton("help", "", toggle, { id: "toggle-aside" });
  element.setAttribute("aria-controls", "aside");
  function show() {
    const isOpen = isHelpOpen();
    const label = t(isOpen ? "hideAside" : "showAside");
    document.documentElement.dataset.aside = isOpen ? "open" : "closed";
    element.ariaExpanded = String(isOpen);
    element.ariaLabel = label;
    element.title = label;
  }
  show();
  return element;
}

// `changed` runs when the tool becomes a favourite, or stops being one.
export function heading(id, changed) {
  const title = el("h1", { textContent: name(id) });
  const about = el("p", { textContent: tools[id].about[language()] });
  return el("header", {}, favouriteButton(id, changed), title, about, helpButton());
}

const list = (items) => el("ul", {}, ...items.map((item) => el("li", {}, item)));
const section = (title, ...children) => el("section", {}, el("h2", { textContent: title }), ...children);

const exampleButton = (example, use) => button(example.name[language()], () => use(example.values));
const linkTo = (id) => el("a", { href: `#${id}`, textContent: name(id), title: tools[id].about[language()] });

function shortcuts(id) {
  const { again, page } = tools[id];
  const shortcut = (label, key) => el("li", {}, el("span", { textContent: label }), el("kbd", { textContent: key }));
  return el(
    "ul",
    { className: "keys" },
    shortcut(t("keyFind"), `${COMMAND}K`),
    shortcut(t("keyBack"), `${COMMAND}K ↵`),
    ...showIf(!page, shortcut(t(again ? "again" : "keyCopy"), `${COMMAND}↵`)),
    shortcut(t("keySide"), `${COMMAND}B`),
  );
}

// `use` puts the values of an example in the fields.
export function drawAside(id, use) {
  const { text, examples } = help[id] || {};
  const related = relatedTo(id);
  const parts = [];
  if (text) parts.push(section(t("about"), el("p", { textContent: text[language()] })));
  if (examples) parts.push(section(t("examples"), list(examples.map((example) => exampleButton(example, use)))));
  if (related.length) {
    const title = el("h2", { textContent: t("related") });
    parts.push(el("nav", { ariaLabel: t("related") }, title, list(related.map(linkTo))));
  }
  if (canHover.matches) parts.push(section(t("keys"), shortcuts(id)));
  $("aside").ariaLabel = t("aside");
  $("aside").replaceChildren(...parts);
}
