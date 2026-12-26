// The result of a tool: its texts, what it says about them and the buttons to copy, download or send each one.
import { button, el, iconButton, showIf } from "./dom.js";
import { language, t } from "./language.js";
import { select, write } from "./run.js";

const SHORT = 200; // Up to these characters, a text is quicker to copy than to download.
const MOST_MARKED = 20000; // Lines.
const TIME_TO_SAVE = 60000; // Milliseconds.
const HAS_NO_TEXT = /^(image\/|application\/(pdf|zip)$)/;

function download(file, content) {
  const link = el("a", { href: URL.createObjectURL(new Blob([content])), download: file });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), TIME_TO_SAVE);
}

// Splits a text where `mark` changes its answer: "ins", "del" or nothing for each line.
function marked(text, mark) {
  const lines = text.split(/(?<=\n)/);
  if (lines.length > MOST_MARKED) return [text];
  const parts = [];
  lines.forEach((line, i) => {
    const tag = mark(line, i) || "";
    const previous = parts.at(-1);
    if (previous?.tag === tag) previous.content += line;
    else parts.push({ tag, content: line });
  });
  return parts.map(({ tag, content }) => (tag ? el(tag, { textContent: content }) : content));
}

const isLong = (value) => value.length > SHORT || value.includes("\n");
const isPng = (blob) => blob?.type === "image/png";

// The name of an image is no use to copy, but the image is. Nor is the list of what a PDF or a ZIP has inside.
function canCopy(blob) {
  if (isPng(blob)) return !!window.ClipboardItem;
  return !blob || !HAS_NO_TEXT.test(blob.type);
}

// `send` gets a text that someone wants to take to another tool.
export function createResult(id, { send }) {
  const title = el("h2", { textContent: t("result") });
  const status = el("p", { id: "status" });
  const tray = el("div", { className: "buttons" });
  const out = el("div", { id: "result" });
  status.setAttribute("role", "status");
  // What is on screen, as { value, pre, blob, canCopy }.
  let shown = [];

  function say(text, isWrong = false) {
    status.textContent = text;
    status.classList.toggle("wrong", isWrong);
  }

  // Leaves the panel without a result, with something else in its place or nothing.
  function clear(...children) {
    shown = [];
    title.textContent = t("result");
    tray.replaceChildren();
    out.replaceChildren(...children);
  }

  async function copy({ value, pre, blob }) {
    try {
      if (isPng(blob)) await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      else await write(value);
      say(t("copied"));
    } catch {
      if (isPng(blob)) return say(t("failed"), true);
      pre.textContent = value;
      select(pre);
      say(t("blocked"), true);
    }
  }

  function buttonsFor(part, label, file) {
    const { value, blob } = part;
    const labelled = (action) => `${t(action)}: ${label}`;
    const save = () => download(file || `${id}.txt`, blob || part.value);
    return [
      ...showIf(file || blob || isLong(value), iconButton("save", labelled("save"), save)),
      ...showIf(
        !blob,
        iconButton("send", labelled("send"), () => send(part.value)),
      ),
      ...showIf(
        part.canCopy,
        button(t("copy"), () => copy(part), { ariaLabel: labelled("copy") }),
      ),
    ];
  }

  function draw({ label, value, show, blob, preview, mark, file }, isAlone) {
    const text = label[language()];
    const content = mark ? marked(value, mark) : [show ?? value];
    const pre = el("pre", { tabIndex: 0, role: "group", ariaLabel: text }, ...content);
    const part = { value, pre, blob, canCopy: canCopy(blob) };
    shown.push(part);
    const buttons = buttonsFor(part, text, file);
    // What someone does in a preview can change the result.
    const change = (changed) => {
      part.value = changed;
      pre.textContent = changed;
    };

    if (isAlone) {
      title.textContent = text;
      tray.replaceChildren(...buttons);
      return el("section", { className: "block" }, ...(preview ? [preview(change)] : []), pre);
    }
    const fitsInRow = !preview && !mark && !blob && !isLong(value);
    const header = el("header", {}, el("h3", { textContent: text }), el("div", { className: "buttons" }, ...buttons));
    const className = fitsInRow ? "row" : "block";
    return el("section", { className }, header, ...(preview ? [preview(change)] : []), pre);
  }

  // `file` is the name for a download. A part can have its own.
  function show(parts, file) {
    say("");
    shown = [];
    if (parts.length !== 1) {
      title.textContent = t("result");
      tray.replaceChildren();
    }
    out.replaceChildren(...parts.map((part) => draw({ file, ...part }, parts.length === 1)));
  }

  // Changes only the texts: the buttons keep the focus and nothing is announced. Returns whether that was enough.
  function refresh(parts) {
    if (typeof parts === "string" || parts.length !== shown.length) return false;
    parts.forEach(({ value }, i) => {
      if (shown[i].value === value) return;
      shown[i].value = value;
      shown[i].pre.textContent = value;
    });
    return true;
  }

  function copyFirst() {
    const first = shown.find((part) => part.canCopy);
    if (first) copy(first);
  }

  const strip = el("div", { className: "strip" }, title, status, tray);
  return {
    element: el("section", { className: "out", ariaLabel: t("result") }, strip, out),
    say,
    hasMessage: () => status.textContent !== "",
    clear,
    show,
    refresh,
    copyFirst,
    selectFirst: () => select(shown[0].pre),
    isOnScreen: () => out.isConnected,
  };
}
