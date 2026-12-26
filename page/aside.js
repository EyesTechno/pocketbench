// What is around a tool: its name with the buttons, and the help beside it.
import catalog from "./catalog.js";
import { $, button, canHover, el, iconButton, isMac, paint, showIf } from "./dom.js";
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

// Leaves the main part with only the name of a tool, and returns it so that the tool goes under it. `changed` runs when
// the tool becomes a favourite, or stops being one.
export function drawHeading(id, changed) {
  const title = el("h1", { textContent: name(id) });
  const about = el("p", { textContent: catalog[id].about[language()] });
  const header = el("header", {}, favouriteButton(id, changed), title, about, helpButton());
  document.title = `${name(id)} | Pocketbench`;
  $("view").className = "tool";
  paint(header);
  return header;
}

const list = (items) => el("ul", {}, ...items.map((item) => el("li", {}, item)));
const section = (title, ...children) => el("section", {}, el("h2", { textContent: title }), ...children);

const exampleButton = (example, use) => button(example.name[language()], () => use(example.values));
const linkTo = (id) => el("a", { href: `#${id}`, textContent: name(id), title: catalog[id].about[language()] });

function shortcuts({ again, page }) {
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
export function drawAside(id, { tool, help }, use) {
  const { text, examples } = help;
  const related = relatedTo(id);
  const parts = [];
  if (text) parts.push(section(t("about"), el("p", { textContent: text[language()] })));
  if (examples) parts.push(section(t("examples"), list(examples.map((example) => exampleButton(example, use)))));
  if (related.length) {
    const title = el("h2", { textContent: t("related") });
    parts.push(el("nav", { ariaLabel: t("related") }, title, list(related.map(linkTo))));
  }
  if (canHover.matches) parts.push(section(t("keys"), shortcuts(tool)));
  $("aside").ariaLabel = t("aside");
  $("aside").replaceChildren(...parts);
}
