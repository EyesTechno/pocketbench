// One part of a result: its text, or its file, with the buttons to copy, download or send it.
import { button, el, iconButton, showIf } from "./dom.js";
import { language, t } from "./language.js";
import { messageOf, select, write } from "./run.js";

const SHORT = 200; // Up to these characters, a text is quicker to copy than to download.
const MOST_MARKED = 20000; // Lines.
const TIME_TO_SAVE = 60000; // Milliseconds.
const PNG = "image/png";
const HAS_NO_TEXT = /^(image\/|application\/(pdf|zip|gzip|zlib)$)/;

const isLong = (text) => text.length > SHORT || text.includes("\n");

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

export class ResultPart {
  #value;
  #type;
  #make; // Gives the file, if there is one.
  #file; // Its name for a download, if it has one of its own.
  #preview;
  #isMarked;
  #pre;
  #id;
  #say;
  #send;

  // `part` is what the tool `id` returns. `say` announces, and `send` gets a text that someone wants to take to another
  // tool.
  constructor(part, { id, say, send }) {
    const { label, value, show, blob, mark, dir = "" } = part;
    this.label = label[language()];
    this.#value = value;
    this.#type = part.type ?? blob?.type;
    this.#make = part.make ?? (blob && (() => blob));
    this.#file = part.file;
    this.#preview = part.preview;
    this.#isMarked = !!mark;
    this.#id = id;
    this.#say = say;
    this.#send = send;
    const content = mark ? marked(value, mark) : [show ?? value];
    this.#pre = el("pre", { tabIndex: 0, role: "group", ariaLabel: this.label, dir }, ...content);
  }

  get value() {
    return this.#value;
  }

  set value(value) {
    this.#value = value;
    this.#pre.textContent = value;
  }

  // The name of an image is no use to copy, but the image is. Nor is the list of what a PDF or a ZIP has inside.
  get canCopy() {
    if (this.#type === PNG) return !!window.ClipboardItem;
    return !this.#type || !HAS_NO_TEXT.test(this.#type);
  }

  draw() {
    const fitsInRow = !this.#preview && !this.#isMarked && !this.#make && !isLong(this.#value);
    const title = el("h3", { textContent: this.label });
    const header = el("header", {}, title, el("div", { className: "buttons" }, ...this.drawButtons()));
    return el("section", { className: fitsInRow ? "row" : "block" }, header, ...this.#drawContent());
  }

  // Without its name and its buttons, which go in the strip of the panel.
  drawAlone() {
    return el("section", { className: "block" }, ...this.#drawContent());
  }

  drawButtons() {
    const labelled = (action) => `${t(action)}: ${this.label}`;
    const save = iconButton("save", labelled("save"), () => this.#save());
    const send = iconButton("send", labelled("send"), () => this.#send(this.#value));
    const copy = button(t("copy"), () => this.copy(), { ariaLabel: labelled("copy") });
    return [
      ...showIf(this.#file || this.#make || isLong(this.#value), save),
      ...showIf(!this.#make, send),
      ...showIf(this.canCopy, copy),
    ];
  }

  async copy() {
    if (this.#type === PNG) return this.#copyImage();
    try {
      await write(this.#value);
      this.#say(t("copied"));
    } catch {
      this.#pre.textContent = this.#value;
      this.select();
      this.#say(t("blocked"), true);
    }
  }

  select() {
    select(this.#pre);
  }

  #drawContent() {
    if (!this.#preview) return [this.#pre];
    // What someone does in a preview can change the result.
    const change = (value) => {
      this.value = value;
    };
    return [this.#preview(change), this.#pre];
  }

  async #copyImage() {
    try {
      // Safari does not wait for the image before it asks to write.
      await navigator.clipboard.write([new ClipboardItem({ [PNG]: this.#make() })]);
      this.#say(t("copied"));
    } catch {
      this.#say(t("failed"), true);
    }
  }

  async #save() {
    try {
      download(this.#file || `${this.#id}.txt`, this.#make ? await this.#make() : this.#value);
    } catch (error) {
      this.#say(messageOf(error), true);
    }
  }
}
