// What every part of the page uses: the language, the texts, what the browser remembers and how to make an element.
import * as tools from "../tools/index.js";
import TEXT from "./text.js";

export const load = (key) => { try { return localStorage.getItem(`pocketbench-${key}`); } catch { return null; } };
export const save = (key, value) => { try { localStorage.setItem(`pocketbench-${key}`, value); } catch { /* blocked storage */ } };

let lang = [load("lang"), ...navigator.languages.map((l) => l.slice(0, 2))].find((l) => l in TEXT) || "en";
export const language = () => lang;
export const setLanguage = (value) => { lang = value; save("lang", value); };
export const t = (key) => TEXT[lang][key];
export const both = (key) => ({ en: TEXT.en[key], es: TEXT.es[key] });
export const name = (id) => tools[id].name[lang];

// The names of tools and the sizes of panels are remembered. What someone writes in a tool never is.
const parse = (key) => { try { return JSON.parse(load(key)); } catch { return null; } };
const ids = (key) => { const list = parse(key); return Array.isArray(list) ? list.filter((id) => Object.hasOwn(tools, id)) : null; };
// With blocked storage they last until the page closes.
const kept = {};
const list = (key) => ids(key) || kept[key] || [];
const setList = (key, value) => { kept[key] = value; save(key, JSON.stringify(value)); };
export const favourites = () => list("favourites");
export const setFavourite = (id, on) => setList("favourites", [...favourites().filter((f) => f !== id), ...(on ? [id] : [])]);
export const recent = () => list("recent");
export const visited = (id) => setList("recent", [id, ...recent().filter((r) => r !== id)].slice(0, 8));
export const forgetRecent = () => setList("recent", []);

const layout = Object(parse("layout"));
export const size = (key) => layout[key];
export const setSize = (key, value) => { layout[key] = value; save("layout", JSON.stringify(layout)); };

export const $ = (id) => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
// Fills the main part. A page that is open inside it only hides, because taking it out would close it.
export function paint(...kids) {
  const view = $("view");
  for (const child of [...view.children]) {
    if (child.id === "guest") child.hidden = true;
    else child.remove();
  }
  view.prepend(...kids);
}
export const button = (text, onclick, props = {}) => el("button", { type: "button", textContent: text, onclick, ...props });

const ICONS = {
  side: "M2.5 3.5h11v9h-11zM6.5 3.5v9", find: "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.5 10.5l3.5 3.5", close: "M4 4l8 8M12 4l-8 8",
  star: "M8 2l1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.4l-3.7 2.1.8-4.2L2 6.4l4.2-.5z", send: "M2.5 8h10M8.5 4l4 4-4 4", save: "M8 2.5v8M4.5 7L8 10.5 11.5 7M3 13.5h10", undo: "M6 3L2.5 6.5 6 10M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6", help: "M2.5 3.5h11v9h-11zM9.5 3.5v9",
};
export function icon(id) {
  const [svg, path] = ["svg", "path"].map((tag) => document.createElementNS("http://www.w3.org/2000/svg", tag));
  svg.setAttribute("viewBox", "0 0 16 16"); svg.setAttribute("aria-hidden", "true"); path.setAttribute("d", ICONS[id]);
  svg.append(path);
  return svg;
}
export const iconButton = (id, label, onclick, props = {}) => { const e = button("", onclick, { className: "icon", ariaLabel: label, title: label, ...props }); e.append(icon(id)); return e; };

export const mac = /Mac|iPhone|iPad/.test(navigator.platform);
export const canHover = matchMedia("(any-hover: hover)");
