// The list of tools at the side of a wide screen.
import * as tools from "../tools/index.js";
import categories from "../tools/categories.js";
import { $, button, el, favourites, forgetRecent, icon, iconButton, language, mac, name, recent, setSize, size, t } from "./base.js";
import { inUse } from "./bench.js";

export const byCategory = () => Object.entries(categories).map(([key, title]) => [key, title[language()], Object.keys(tools).filter((id) => (tools[id].category || "other") === key).sort((a, b) => name(a).localeCompare(name(b), language()))]).filter(([, , list]) => list.length);

const toggled = new Map(); // The groups that someone opened or closed.
let shown = []; // The recent tools do not change places while someone clicks on them.

export function drawSide(current, { find, toggle }) {
  const side = $("side"), open = size("side") !== false, top = side.querySelector(".tree")?.scrollTop || 0;
  document.documentElement.dataset.side = open ? "open" : "closed";
  const link = (id, isCurrent = id === current) => {
    const a = el("a", { href: `#${id}`, textContent: name(id) });
    if (isCurrent) a.setAttribute("aria-current", "page");
    else if (inUse(id)) a.append(el("span", { className: "dot", title: t("inUse") }, el("span", { className: "hidden", textContent: ` (${t("inUse")})` })));
    return el("li", {}, a);
  };
  const list = (ids) => el("ul", {}, ...ids.map((id) => link(id)));
  const group = (title, ids, ...extra) => (ids.length ? [el("div", { className: "group", role: "group", ariaLabel: title }, el("p", {}, title, ...extra), list(ids))] : []);
  const home = el("a", { href: "#", className: "brand", ariaLabel: t("home"), title: "Pocketbench" }, el("img", { src: "icon.svg", alt: "", width: 24, height: 24 }), el("span", { textContent: "Pocketbench" }));
  if (!current) home.setAttribute("aria-current", "page");
  const search = button("", () => find(), { className: "find", title: t("find") });
  search.setAttribute("aria-keyshortcuts", "/ Control+K Meta+K");
  search.append(icon("find"), el("span", { textContent: t("find") }), el("kbd", { textContent: mac ? "⌘ K" : "Ctrl K", ariaHidden: "true" }));
  const last = recent();
  shown = [...last.filter((id) => !shown.includes(id)), ...shown.filter((id) => last.includes(id))].slice(0, 6);
  // The group of the tool on screen is open, and on the start page the first one.
  const mine = current ? tools[current].category || "other" : byCategory()[0][0];
  const groups = byCategory().map(([key, title, ids]) => el("details", { open: key === mine || !!toggled.get(key) }, el("summary", { onclick() { toggled.set(key, !this.parentNode.open); } }, title, el("span", { textContent: ids.length })), list(ids)));
  side.ariaLabel = t("list");
  side.replaceChildren(
    el("div", { className: "head" }, home, iconButton("side", t(open ? "hideList" : "showList"), toggle, { id: "toggle-side", ariaExpanded: String(open) })), search,
    ...(open ? [el("div", { className: "tree" }, ...group(t("favourites"), favourites()), ...group(t("recent"), shown, button(t("forget"), () => { shown = []; forgetRecent(); drawSide(current, { find, toggle }); side.querySelector(".find").focus(); }, { ariaLabel: t("forgetLong") })), ...groups)] : []));
  if (open) side.querySelector(".tree").scrollTop = top;
}
export const toggleSide = () => setSize("side", size("side") === false);
