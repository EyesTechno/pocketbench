// The list of tools by groups, for the side of the page and for the window that a narrow screen opens.
import categories from "../tools/categories.js";
import { inUse } from "./bench.js";
import catalog from "./catalog.js";
import { button, el, showIf } from "./dom.js";
import { language, name, t } from "./language.js";
import { favourites, forgetRecent, recent, setSize, size } from "./remembered.js";

const RECENT_ROWS = 5;

const categoryOf = (id) => catalog[id].category || "other";

// The categories with tools, in order, as { key, title, ids }.
export function byCategory() {
  const byName = (a, b) => name(a).localeCompare(name(b), language());
  return Object.entries(categories)
    .map(([key, title]) => {
      const ids = Object.keys(catalog).filter((id) => categoryOf(id) === key);
      return { key, title: title[language()], ids: ids.sort(byName) };
    })
    .filter(({ ids }) => ids.length);
}

// Nothing in the list may move because a tool opens: someone can be pointing at it. So a group only opens or closes
// when someone asks, the recent tools have a fixed number of rows, and a new one takes the row of the one that was
// used longest ago. An empty row is null.
let rows = null;
export function recentRows() {
  const last = recent();
  if (rows) rows = rows.map((id) => (last.includes(id) ? id : null));
  else rows = Array.from({ length: RECENT_ROWS }, (_, i) => last[i] || null);
  const [newest] = last;
  if (newest && !rows.includes(newest)) {
    const ages = rows.map((id) => (id ? last.indexOf(id) : Infinity));
    rows[ages.indexOf(Math.max(...ages))] = newest;
  }
  return rows;
}

// On the first visit the group of the tool on screen is open, or the first one.
let firstOpen = null;
const isOpen = (key) => size("groups")?.[key] ?? (key === "favourites" || key === firstOpen);

function toolLink(id, current) {
  const link = el("a", { href: `#${id}`, title: name(id) }, el("span", { textContent: name(id) }));
  if (id === current) link.setAttribute("aria-current", "page");
  else if (inUse(id)) {
    const note = el("span", { className: "hidden", textContent: ` (${t("inUse")})` });
    link.append(el("span", { className: "dot", title: t("inUse") }, note));
  }
  return el("li", {}, link);
}

// A title that opens and closes the list under it. `extra` is a button that is only there while the group is open.
function drawGroup({ key, title, ids, extra }, { current, place }) {
  const links = ids.filter(Boolean).map((id) => toolLink(id, current));
  const list = el("ul", { id: `${place}-${key}` }, ...links);
  const toggle = button("", () => {
    const isNowOpen = list.hidden;
    show(isNowOpen);
    setSize("groups", { ...size("groups"), [key]: isNowOpen });
  });
  toggle.setAttribute("aria-controls", list.id);
  toggle.append(el("span", { textContent: title }), el("span", { className: "total", textContent: links.length }));
  function show(isShown) {
    list.hidden = !isShown;
    toggle.ariaExpanded = String(isShown);
    if (extra) extra.hidden = !isShown;
  }
  show(isOpen(key));
  // A closed group still says that the tool on screen is inside.
  const isHere = current && categoryOf(current) === key;
  const heading = el("div", { className: "title" }, toggle, ...showIf(extra, extra));
  return el("div", { className: `group ${key}${isHere ? " here" : ""}` }, heading, list);
}

// Empties the group of recent tools of `tree`.
function forgetButton(tree) {
  const forget = () => {
    rows = null;
    forgetRecent();
    const group = tree.querySelector(".recent");
    group.querySelector("ul").replaceChildren();
    group.querySelector(".total").textContent = 0;
    group.querySelector("button").focus();
  };
  return button(t("forget"), forget, { ariaLabel: t("forgetLong"), className: "forget" });
}

// `place` keeps the ids of the two lists apart.
export function drawTree(current, place) {
  firstOpen ??= current ? categoryOf(current) : byCategory()[0].key;
  const tree = el("div", { className: "tree" });
  const groups = [
    { key: "favourites", title: t("favourites"), ids: favourites() },
    { key: "recent", title: t("recent"), ids: recentRows(), extra: forgetButton(tree) },
    ...byCategory(),
  ];
  tree.append(...groups.map((group) => drawGroup(group, { current, place })));
  return tree;
}
