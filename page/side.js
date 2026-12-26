// The list of tools: at the side of a wide screen and, on a narrow one, in a window of its own.
import * as tools from "../tools/index.js";
import categories from "../tools/categories.js";
import { $, button, el, favourites, forgetRecent, icon, iconButton, language, mac, name, recent, setSize, size, t } from "./base.js";
import { inUse } from "./bench.js";

const category = (id) => tools[id].category || "other";
export const byCategory = () => Object.entries(categories).map(([key, title]) => [key, title[language()], Object.keys(tools).filter((id) => category(id) === key).sort((a, b) => name(a).localeCompare(name(b), language()))]).filter(([, , list]) => list.length);

// Nothing in the list may move because a tool opens: someone can be pointing at it. So a group only opens or closes when someone asks,
// the recent tools have a fixed number of rows, and a new one takes the row of the one that was used longest ago.
const ROWS = 5;
let rows = null, first = null;
export function recentRows() {
  const last = recent();
  rows = rows ? rows.map((id) => (last.includes(id) ? id : null)) : Array.from({ length: ROWS }, (_, i) => last[i] || null);
  if (last[0] && !rows.includes(last[0])) {
    const age = (id) => (id ? last.indexOf(id) : Infinity);
    rows[rows.reduce((oldest, id, i) => (age(id) > age(rows[oldest]) ? i : oldest), 0)] = last[0];
  }
  return rows;
}

// `place` keeps the ids of the two lists apart.
export function drawTree(current, place) {
  // On the first visit the group of the tool on screen is open, or the first one.
  first ??= current ? category(current) : byCategory()[0][0];
  const isOpen = (key) => size("groups")?.[key] ?? (key === "favourites" || key === first);
  const link = (id) => {
    const a = el("a", { href: `#${id}`, title: name(id) }, el("span", { textContent: name(id) }));
    if (id === current) a.setAttribute("aria-current", "page");
    else if (inUse(id)) a.append(el("span", { className: "dot", title: t("inUse") }, el("span", { className: "hidden", textContent: ` (${t("inUse")})` })));
    return el("li", {}, a);
  };
  const group = (key, title, ids, extra) => {
    const list = el("ul", { id: `${place}-${key}`, hidden: !isOpen(key) }, ...ids.filter(Boolean).map(link));
    const head = button("", () => {
      list.hidden = !list.hidden; head.ariaExpanded = String(!list.hidden);
      if (extra) extra.hidden = list.hidden;
      setSize("groups", { ...size("groups"), [key]: !list.hidden });
    }, { ariaExpanded: String(!list.hidden) });
    head.setAttribute("aria-controls", list.id);
    head.append(el("span", { textContent: title }), el("span", { className: "total", textContent: ids.filter(Boolean).length }));
    if (extra) extra.hidden = list.hidden;
    // A closed group still says that the tool on screen is inside.
    return el("div", { className: `group ${key}${current && category(current) === key ? " here" : ""}` }, el("div", { className: "title" }, head, ...(extra ? [extra] : [])), list);
  };
  const forget = button(t("forget"), () => {
    rows = null; forgetRecent();
    const box = tree.querySelector(".recent");
    box.querySelector("ul").replaceChildren(); box.querySelector(".total").textContent = 0;
    box.querySelector("button").focus();
  }, { ariaLabel: t("forgetLong"), className: "forget" });
  const tree = el("div", { className: "tree" }, group("favourites", t("favourites"), favourites()), group("recent", t("recent"), recentRows(), forget), ...byCategory().map(([key, title, ids]) => group(key, title, ids)));
  return tree;
}

export function drawSide(current, { find, toggle }) {
  recentRows(); // Also with the list closed, so that no tool is missed.
  const side = $("side"), open = size("side") !== false, top = side.querySelector(".tree")?.scrollTop || 0;
  document.documentElement.dataset.side = open ? "open" : "closed";
  const home = el("a", { href: "#", className: "brand", ariaLabel: t("home"), title: "Pocketbench" }, el("img", { src: "icon.svg", alt: "", width: 24, height: 24 }), el("span", { textContent: "Pocketbench" }));
  if (!current) home.setAttribute("aria-current", "page");
  const search = button("", () => find(), { className: "find", title: t("find") });
  search.setAttribute("aria-keyshortcuts", "/ Control+K Meta+K");
  search.append(icon("find"), el("span", { textContent: t("find") }), el("kbd", { textContent: mac ? "⌘ K" : "Ctrl K", ariaHidden: "true" }));
  side.ariaLabel = t("list");
  side.replaceChildren(
    el("div", { className: "head" }, home, iconButton("side", t(open ? "hideList" : "showList"), toggle, { id: "toggle-side", ariaExpanded: String(open) })), search,
    ...(open ? [drawTree(current, "side")] : []));
  if (open) side.querySelector(".tree").scrollTop = top;
}
export const toggleSide = () => setSize("side", size("side") === false);

// The same list on a narrow screen.
let scrolled = 0;
export function openList(current) {
  const dialog = $("finder"), tree = drawTree(current, "list"), close = iconButton("close", t("close"), () => dialog.close());
  dialog.ariaLabel = t("list"); dialog.className = "list";
  dialog.onclose = () => dialog.replaceChildren();
  dialog.onclick = (e) => { if (e.target === dialog || e.target.closest("a")) { scrolled = tree.scrollTop; dialog.close(); } };
  dialog.replaceChildren(el("div", { className: "ask" }, el("h2", { textContent: t("list") }), close), el("nav", { ariaLabel: t("list") }, tree));
  dialog.showModal();
  tree.scrollTop = scrolled;
  close.focus();
}
