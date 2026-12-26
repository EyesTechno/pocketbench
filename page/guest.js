// A tool that is another page of this site, shown in a frame. The frame opens only when someone goes to the tool.
import * as tools from "../tools/index.js";
import { drawAside, heading } from "./aside.js";
import { $, button, el, paint } from "./dom.js";
import { language, name, t } from "./language.js";
import { theme } from "./theme.js";

const PATIENCE = 15000; // Milliseconds.
const SHARED_KEYS = ["k", "b"]; // With Ctrl or ⌘: the search and the list of tools.

// It stays in the page, hidden, so that going to another tool and back loses nothing.
let frame = null;
let timer;

// The page in the frame. Without a connection there is an error of the browser instead, which cannot be read.
function openPage() {
  try {
    const page = frame.contentDocument;
    return page?.getElementById("files") ? page : null;
  } catch {
    return null;
  }
}

// The page in the frame would follow the system, and not what someone chose here.
export function matchTheme() {
  const page = frame && openPage();
  if (page) page.documentElement.style.colorScheme = theme();
}

// On a small screen the frame is as tall as its page, so that there is one thing to scroll and not two.
function followHeight(page) {
  const fit = () => frame.style.setProperty("--height", `${page.documentElement.offsetHeight}px`);
  const observer = new frame.contentWindow.ResizeObserver(fit);
  observer.observe(page.documentElement);
}

// Keys pressed inside a frame do not reach the page around it.
function shareKeys(page) {
  page.addEventListener("keydown", (event) => {
    const { key, ctrlKey, metaKey, altKey, shiftKey } = event;
    const isCommand = (ctrlKey || metaKey) && !altKey && !shiftKey;
    if (!isCommand || !SHARED_KEYS.includes(key.toLowerCase())) return;
    event.preventDefault();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey, metaKey, bubbles: true }));
  });
}

function openFrame(id, address, status) {
  const fail = () => {
    frame.remove();
    status.replaceChildren(
      t("offline"),
      " ",
      button(t("retry"), () => openFrame(id, address, status)),
    );
  };
  const finish = () => {
    clearTimeout(timer);
    const page = openPage();
    if (!page) return fail();
    status.textContent = "";
    frame.classList.remove("opening");
    matchTheme();
    followHeight(page);
    shareKeys(page);
  };
  clearTimeout(timer);
  timer = setTimeout(finish, PATIENCE);
  status.textContent = t("opening");
  frame?.remove();
  frame = el("iframe", { id: "guest", className: "opening", src: address, title: name(id), onload: finish });
  $("view").append(frame);
}

export function drawGuest(id, { changed }) {
  const address = tools[id].page[language()];
  const status = el("p", { id: "status" });
  status.setAttribute("role", "status");
  const ownPage = el("a", {
    href: tools[id].run({}, language()),
    target: "_blank",
    rel: "noopener",
    textContent: t("ownPage"),
  });

  document.title = `${name(id)} | Pocketbench`;
  $("view").className = "tool";
  paint(heading(id, changed), el("div", { className: "strip guest" }, status, ownPage));
  drawAside(id);

  const isOpen = frame?.getAttribute("src") === address && openPage();
  if (isOpen) frame.hidden = false;
  else openFrame(id, address, status);
  return { read: () => ({}) };
}
