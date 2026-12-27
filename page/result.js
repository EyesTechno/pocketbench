// The panel with the result of a tool: its parts and what the page says about them.
import { el } from "./dom.js";
import { t } from "./language.js";
import { ResultPart } from "./result-part.js";

export class Result {
  #id;
  #send;
  #title = el("h2", { textContent: t("result") });
  #status = el("p", { id: "status", role: "status" });
  #tray = el("div", { className: "buttons" });
  #out = el("div", { id: "result" });
  #parts = []; // What is on screen.

  // `send` gets a text that someone wants to take to another tool.
  constructor(id, { send }) {
    this.#id = id;
    this.#send = send;
    const strip = el("div", { className: "strip" }, this.#title, this.#status, this.#tray);
    this.element = el("section", { className: "out", ariaLabel: t("result") }, strip, this.#out);
  }

  get hasMessage() {
    return this.#status.textContent !== "";
  }

  get isOnScreen() {
    return this.#out.isConnected;
  }

  say(text, isWrong = false) {
    this.#status.textContent = text;
    this.#status.classList.toggle("wrong", isWrong);
  }

  // Leaves the panel without a result, with something else in its place or nothing.
  clear(...children) {
    this.#parts = [];
    this.#title.textContent = t("result");
    this.#tray.replaceChildren();
    this.#out.replaceChildren(...children);
  }

  // `file` is the name for a download. A part can have its own.
  show(parts, file) {
    this.say("");
    const say = (text, isWrong) => this.say(text, isWrong);
    const context = { id: this.#id, say, send: this.#send };
    this.#parts = parts.map((part) => new ResultPart({ file, ...part }, context));
    if (parts.length === 1) this.#showAlone(this.#parts[0]);
    else this.#showSeveral();
  }

  // Changes only the texts: the buttons keep the focus and nothing is announced. Returns whether that was enough.
  refresh(parts) {
    if (typeof parts === "string" || parts.length !== this.#parts.length) return false;
    parts.forEach(({ value }, i) => {
      const part = this.#parts[i];
      if (part.value !== value) part.value = value;
    });
    return true;
  }

  copyFirst() {
    this.#parts.find((part) => part.canCopy)?.copy();
  }

  selectFirst() {
    this.#parts[0].select();
  }

  #showAlone(part) {
    this.#title.textContent = part.label;
    this.#tray.replaceChildren(...part.drawButtons());
    this.#out.replaceChildren(part.drawAlone());
  }

  #showSeveral() {
    this.#title.textContent = t("result");
    this.#tray.replaceChildren();
    this.#out.replaceChildren(...this.#parts.map((part) => part.draw()));
  }
}
