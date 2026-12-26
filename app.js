// Puts the page together: which tool is on screen, the list beside it, the search and the keyboard.
import { drawHeading } from "./page/aside.js";
import { keep, put, target } from "./page/bench.js";
import catalog from "./page/catalog.js";
import { $, button, canHover, el, icon, iconButton, logo, showIf } from "./page/dom.js";
import { openFinder } from "./page/finder.js";
import { drawGuest, matchTheme } from "./page/guest.js";
import { drawHome } from "./page/home.js";
import { language, setLanguage, t } from "./page/language.js";
import { loaded, prepare } from "./page/load.js";
import { showWhenLoaded } from "./page/opening.js";
import { visited } from "./page/remembered.js";
import { drawSide, openList, toggleSide } from "./page/side.js";
import { onSystemTheme, switchTheme, theme } from "./page/theme.js";
import { drawTool } from "./page/tool.js";

const hasSide = matchMedia("(min-width: 900px)");

let current = null; // The id of the tool on screen.
let tool = null; // What can be done with it, once it has loaded.
let receive; // Takes the files dropped or pasted on the page, if what is on screen wants one.
// How the next tool opens: the values that it `replaced`, and whether to `write` in it at once.
let next = null;

function saveTexts() {
  if (tool) keep(current, tool.read());
}

const updateSide = () => drawSide(current, { find, toggle });
function toggle() {
  toggleSide();
  updateSide();
  $("toggle-side").focus();
}

// Opens a tool ready to write in it. On a phone that would bring up the keyboard.
function go(id, replaced = null) {
  next = { replaced, write: canHover.matches };
  if (id === current) openAgain();
  else location.hash = id;
}

// Opens the same tool with other values. What is in its fields now does not matter any more.
function openAgain() {
  tool = null;
  route();
  arrive();
}

function find() {
  const { copy, again, make, example, clear } = tool || {};
  const actions = [
    ...showIf(copy, [t("keyCopy"), copy]),
    ...showIf(again, [t("again"), again], [t("make"), make]),
    ...showIf(example, [t("example"), example]),
    ...showIf(clear, [t("clear"), clear]),
    [t("keySide"), toggle],
    [themeLabel(), changeTheme],
    [t("other"), () => changeLanguage(language() === "en" ? "es" : "en")],
  ];
  openFinder({ title: t("find"), pick: go, current, actions });
}

// Asks where to take a result.
function send(text) {
  openFinder({
    title: t("sendTitle"),
    send: true,
    current,
    only: (id) => id !== current && !!target(id, text),
    pick: (id) => go(id, put(id, text)),
  });
}

function openTool(id) {
  const restore = (values) => {
    if (values) keep(id, values);
    next = { write: true };
    openAgain();
  };
  const { replaced, write } = next || {};
  const header = drawHeading(id, updateSide);
  function show(ready) {
    const draw = ready.tool.page ? drawGuest : drawTool;
    tool = draw(id, ready, { header, replaced, send, restore });
    receive = tool.receive;
  }
  const ready = loaded(id);
  if (ready) return show(ready);
  let early = null; // Files that arrive before the tool.
  receive = (files) => {
    early = files;
  };
  showWhenLoaded(id, header, (arrived) => {
    show(arrived);
    if (early) receive?.(early);
    // Unless someone has moved the focus meanwhile.
    const isAtStart = document.activeElement === header.querySelector("h1");
    if (write && isAtStart) tool.first?.focus({ preventScroll: true });
  });
}

function drawTop() {
  const home = el("a", { href: "#", ariaLabel: t("home") }, logo(), "Pocketbench");
  const list = button(t("list"), () => openList(current));
  $("top").replaceChildren(home, list, iconButton("find", t("find"), find));
}

// The button says which colors it changes to.
const themeLabel = () => t(theme() === "dark" ? "toLight" : "toDark");
function drawTheme() {
  const label = themeLabel();
  Object.assign($("theme"), { ariaLabel: label, title: label });
  $("theme").replaceChildren(icon(theme() === "dark" ? "light" : "dark"));
}

function changeTheme() {
  switchTheme();
  showTheme();
}
function showTheme() {
  drawTheme();
  matchTheme();
}

// Draws what the address says.
function route() {
  const id = location.hash.slice(1);
  document.documentElement.lang = language();
  current = Object.hasOwn(catalog, id) ? id : null;
  tool = null;
  receive = null;
  if (current) {
    visited(id);
    openTool(id);
  } else {
    receive = drawHome({ go });
    $("aside").replaceChildren();
    if (id) $("view").prepend(el("p", { className: "missing", textContent: t("missing") }));
  }
  updateSide();
  drawTop();
  drawTheme();
  $("lang").setAttribute("aria-label", t("language"));
  $("lang").value = language();
  $("skip").textContent = t("skip");
}

// Screen readers announce the new page, and Tab continues from its top.
function arrive() {
  const title = document.querySelector("h1");
  const start = (next?.write && tool?.first) || title;
  next = null;
  title.tabIndex = -1;
  scrollTo(0, 0);
  $("view").scrollTop = 0;
  start.focus({ preventScroll: true });
}

function changeLanguage(code) {
  saveTexts();
  setLanguage(code);
  route();
}

$("lang").onchange = () => changeLanguage($("lang").value);
$("theme").onclick = changeTheme;
onSystemTheme(showTheme);
$("skip").onclick = arrive;
addEventListener("hashchange", () => {
  $("finder").close();
  saveTexts();
  route();
  arrive();
});

// Pointing at a tool, or reaching it with the keyboard, is the moment to ask for its code.
function prepareTool({ target }) {
  const element = target.closest?.("[data-tool], a[href^='#']");
  const id = element?.dataset.tool || element?.hash.slice(1);
  if (Object.hasOwn(catalog, id)) prepare(id);
}
addEventListener("pointerover", prepareTool);
addEventListener("focusin", prepareTool);

const hasFiles = (event) => event.dataTransfer?.types.includes("Files");
addEventListener("dragover", (event) => {
  if (hasFiles(event)) event.preventDefault();
});
addEventListener("drop", (event) => {
  if (!hasFiles(event)) return;
  const isTaken = event.defaultPrevented;
  // A file dropped outside a text field must not replace the page.
  event.preventDefault();
  const { files } = event.dataTransfer;
  if (!isTaken && !$("finder").open && files.length) receive?.(files);
});

addEventListener("paste", (event) => {
  const { files, types } = event.clipboardData;
  if (!receive || !files.length) return;
  // Some programs copy a picture of the text along with it: a text field gets the text.
  const isInTextField = event.target.closest?.("textarea, input:not([type=file])");
  if (types.includes("text/plain") && isInTextField) return;
  event.preventDefault();
  receive(files);
});

const isWriting = (target) => target.closest("input:not([type=checkbox]), textarea, select");
// What a key does, or nothing if it is not for the page.
function shortcut(event) {
  const { key, target, ctrlKey, metaKey, altKey, shiftKey } = event;
  const isCommand = (ctrlKey || metaKey) && !altKey && !shiftKey;
  const isFind = isCommand && key.toLowerCase() === "k";
  if ($("finder").open) return isFind && (() => $("finder").close());
  if (isFind) return find;
  if (key === "/" && !ctrlKey && !metaKey && !altKey && !isWriting(target)) return find;
  if (isCommand && key.toLowerCase() === "b" && hasSide.matches) return toggle;
  if (isCommand && key === "Enter") return tool?.again || tool?.copy;
}
addEventListener("keydown", (event) => {
  const action = shortcut(event);
  if (!action) return;
  action();
  event.preventDefault();
});

route();
// Saving the rest of the tools can wait for the one on screen.
if (current) await prepare(current);
// Without it the page still works, but only online.
navigator.serviceWorker?.register("sw.js").catch(() => {});
