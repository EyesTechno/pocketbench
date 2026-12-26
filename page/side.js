// Where the list of tools goes: at the side of a wide screen and, on a narrow one, in a window of its own.
import { $, button, el, icon, iconButton, isMac, logo } from "./dom.js";
import { t } from "./language.js";
import { setSize, size } from "./remembered.js";
import { drawTree, recentRows } from "./tree.js";

const isSideOpen = () => size("side") !== false;
export const toggleSide = () => setSize("side", !isSideOpen());

function homeLink(current) {
  const link = el("a", { href: "#", className: "brand", ariaLabel: t("home"), title: "Pocketbench" });
  link.append(logo(), el("span", { textContent: "Pocketbench" }));
  if (!current) link.setAttribute("aria-current", "page");
  return link;
}

function findButton(find) {
  const element = button("", () => find(), { className: "find", title: t("find") });
  element.setAttribute("aria-keyshortcuts", "/ Control+K Meta+K");
  const keys = el("kbd", { textContent: isMac ? "⌘ K" : "Ctrl K", ariaHidden: "true" });
  element.append(icon("find"), el("span", { textContent: t("find") }), keys);
  return element;
}

// A list that was not there shows the tool on screen. One that was stays where it was: someone can be pointing at it.
function placeList(tree, scrolled) {
  if (scrolled !== undefined) tree.scrollTop = scrolled;
  else tree.querySelector("ul:not([hidden]) [aria-current]")?.scrollIntoView({ block: "nearest" });
}

export function drawSide(current, { find, toggle }) {
  recentRows(); // Also with the list closed, so that no tool is missed.
  const side = $("side");
  const isOpen = isSideOpen();
  const scrolled = side.querySelector(".tree")?.scrollTop;
  document.documentElement.dataset.side = isOpen ? "open" : "closed";
  const toggleButton = iconButton("side", t(isOpen ? "hideList" : "showList"), toggle, {
    id: "toggle-side",
    ariaExpanded: String(isOpen),
  });
  side.ariaLabel = t("list");
  side.replaceChildren(el("div", { className: "head" }, homeLink(current), toggleButton), findButton(find));
  if (!isOpen) return;
  const tree = drawTree(current, "side");
  side.append(tree);
  placeList(tree, scrolled);
}

// The same list on a narrow screen.
let scrolledList;
export function openList(current) {
  const dialog = $("finder");
  const tree = drawTree(current, "list");
  const close = iconButton("close", t("close"), () => dialog.close());
  dialog.ariaLabel = t("list");
  dialog.className = "list";
  dialog.onclose = () => dialog.replaceChildren();
  dialog.onclick = (event) => {
    if (event.target !== dialog && !event.target.closest("a")) return;
    scrolledList = tree.scrollTop;
    dialog.close();
  };
  dialog.replaceChildren(
    el("div", { className: "ask" }, el("h2", { textContent: t("list") }), close),
    el("nav", { ariaLabel: t("list") }, tree),
  );
  dialog.showModal();
  placeList(tree, scrolledList);
  close.focus();
}
