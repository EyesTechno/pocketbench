// Puts the page together: which tool is on screen, the list beside it, the search and the keyboard.
import * as tools from "./tools/index.js";
import { $, canHover, el, iconButton, button, language, setLanguage, t, visited } from "./page/base.js";
import { keep, put, target } from "./page/bench.js";
import { openFinder } from "./page/finder.js";
import { drawGuest } from "./page/guest.js";
import { drawHome } from "./page/home.js";
import { drawSide, openList, toggleSide } from "./page/side.js";
import { drawTool } from "./page/tool.js";

let current = null, tool = null; // The tool on screen and what can be done with it.
let receive; // Takes the files dropped or pasted on the page, if what is on screen wants one.
let next = null; // What the tool that opens next replaces, or whether it starts in its first field.

const save = () => { if (tool) keep(current, tool.read()); };
const side = () => drawSide(current, { find, toggle });
const toggle = () => { toggleSide(); side(); $("toggle-side").focus(); };
// Opens a tool ready to write in it. On a phone that would bring up the keyboard.
function go(id, replaced = null) {
  next = { replaced, write: canHover.matches };
  if (id === current) { tool = null; route(); arrive(); } else location.hash = id;
}
const find = () => openFinder({ title: t("find"), pick: go, current, actions: [
  ...(tool?.copy ? [[t("keyCopy"), tool.copy]] : []), ...(tool?.again ? [[t("again"), tool.again], [t("make"), tool.make]] : []), ...(tool?.example ? [[t("example"), tool.example]] : []), ...(tool?.clear ? [[t("clear"), tool.clear]] : []),
  [t("keySide"), toggle], [t("other"), () => change(language() === "en" ? "es" : "en")],
] });
const send = (text) => openFinder({ title: t("sendTitle"), send: true, current, only: (id) => id !== current && !!target(id, text), pick: (id) => go(id, put(id, text)) });

function route() {
  const id = location.hash.slice(1), { replaced } = next || {};
  document.documentElement.lang = language();
  current = Object.hasOwn(tools, id) ? id : null;
  if (current) {
    visited(id);
    tool = (tools[id].page ? drawGuest : drawTool)(id, { replaced, send, changed: side, restore: (values) => { if (values) keep(id, values); next = { write: true }; tool = null; route(); arrive(); } });
    receive = tool.receive;
  } else {
    tool = null; receive = drawHome({ go });
    $("aside").replaceChildren();
    if (id) $("view").prepend(el("p", { className: "missing", textContent: t("missing") }));
  }
  side();
  $("lang").setAttribute("aria-label", t("language")); $("lang").value = language();
  $("skip").textContent = t("skip");
  $("top").replaceChildren(el("a", { href: "#", ariaLabel: t("home") }, el("img", { src: "icon.svg", alt: "", width: 28, height: 28 }), "Pocketbench"), button(t("list"), () => openList(current)), iconButton("find", t("find"), () => find()));
}
// Screen readers announce the new page, and Tab continues from its top.
function arrive() {
  const title = document.querySelector("h1"), to = next?.write && tool?.first ? tool.first : title;
  next = null;
  title.tabIndex = -1;
  scrollTo(0, 0); $("view").scrollTop = 0;
  to.focus({ preventScroll: true });
}
function change(lang) { save(); setLanguage(lang); route(); }

$("lang").onchange = () => change($("lang").value);
$("skip").onclick = () => arrive();
addEventListener("hashchange", () => { $("finder").close(); save(); route(); arrive(); });
// A file dropped outside a text field must not replace the page.
for (const type of ["dragover", "drop"]) addEventListener(type, (e) => {
  if (!e.dataTransfer?.types.includes("Files")) return;
  const taken = e.defaultPrevented;
  e.preventDefault();
  if (type === "drop" && !taken && !$("finder").open && e.dataTransfer.files.length) receive?.(e.dataTransfer.files);
});
// Some programs copy a picture of the text along with it: a text field gets the text.
addEventListener("paste", (e) => {
  const { files, types } = e.clipboardData;
  if (!receive || !files.length || (types.includes("text/plain") && e.target.closest?.("textarea, input:not([type=file])"))) return;
  e.preventDefault();
  receive(files);
});

addEventListener("keydown", (e) => {
  const command = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey, key = e.key.toLowerCase();
  const slash = e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest("input:not([type=checkbox]), textarea, select");
  if ($("finder").open) { if (command && key === "k") { e.preventDefault(); $("finder").close(); } return; }
  if (slash || (command && key === "k")) find();
  else if (command && key === "b" && matchMedia("(min-width: 900px)").matches) toggle();
  else if (command && e.key === "Enter" && tool) (tool.again || tool.copy)();
  else return;
  e.preventDefault();
});
route();
// Without it the page still works, but only online.
navigator.serviceWorker?.register("sw.js").catch(() => {});
