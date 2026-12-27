// Runs the tool on screen each time that something changes, and shows what comes out.
import { el } from "./dom.js";
import { isOptional } from "./fields.js";
import { language, t } from "./language.js";
import { copyFirstOf, messageOf, partsOf, remember } from "./run.js";

const SLOW = 400; // Milliseconds before saying that it is working.
const SECOND = 1000;

const untilNextSecond = () => SECOND - (Date.now() % SECOND);

// Whether there is nothing to work on yet. `asked` are the fields that the tool needs now.
function isWaiting(asked, values) {
  const required = asked.filter((field) => !isOptional(field));
  return required.length > 0 && required.every((field) => !values[field.id]);
}

export class Runner {
  #id;
  #tool;
  #needed;
  #fields;
  #result;
  #newTurn;
  #onAsked;
  #isEdited = false;

  // `needed` are the fields without which there is nothing to work on yet. `onAsked` gets the ones that count now.
  constructor(id, tool, { needed, fields, result, newTurn, onAsked }) {
    this.#id = id;
    this.#tool = tool;
    this.#needed = needed;
    this.#fields = fields;
    this.#result = result;
    this.#newTurn = newTurn;
    this.#onAsked = onAsked;
  }

  // Runs it because someone changed a value.
  edit() {
    this.#isEdited = true;
    return this.update();
  }

  // `pressed` says what someone pressed: "copy" to make a result and copy it, or "make" to only make it.
  async update(pressed) {
    const isLast = this.#newTurn();
    const values = this.#fields.read();
    this.#fields.showOnlyNeeded(values);
    const asked = this.#needed.filter((field) => !field.when || field.when(values));
    this.#onAsked(asked);
    if (isWaiting(asked, values)) return this.#showWaiting();

    const slow = setTimeout(() => {
      if (isLast()) this.#showWorking();
    }, SLOW);
    try {
      const made = this.#tool.run(values, language());
      const copied = pressed === "copy" ? copyFirstOf(made) : null;
      const parts = partsOf(await made);
      clearTimeout(slow);
      if (!isLast()) return;
      this.#show(parts, values);
      if (copied) {
        const isCopied = await copied;
        if (!isLast()) return;
        this.#sayCopied(isCopied, parts);
      }
      if (pressed === "make") this.#result.say(t("made"));
      if (this.#tool.live?.(values)) this.#waitForSecond(isLast);
    } catch (error) {
      if (isLast()) this.#showError(error);
    } finally {
      clearTimeout(slow);
    }
  }

  // A live tool runs again each second.
  #waitForSecond(isLast) {
    setTimeout(() => this.#tick(isLast), untilNextSecond());
  }

  async #tick(isLast) {
    if (!isLast() || !this.#result.isOnScreen) return;
    try {
      const parts = await this.#tool.run(this.#fields.read(), language());
      if (!isLast()) return;
      if (this.#result.refresh(parts)) this.#waitForSecond(isLast);
      else this.update();
    } catch {
      if (isLast()) this.update();
    }
  }

  #show(parts, values) {
    const { again, file } = this.#tool;
    if (again && this.#isEdited) remember(this.#id, this.#tool, values);
    this.#result.show(parts, typeof file === "function" ? file(values) : file);
  }

  #showWaiting() {
    const text = t(this.#needed[0].type === "file" ? "waitingFile" : "waiting");
    this.#result.clear(el("p", { className: "hint", textContent: text }));
    this.#result.say("");
  }

  #showWorking() {
    this.#result.clear();
    this.#result.say(t("working"));
  }

  #showError(error) {
    if (!error.text) console.error(error);
    this.#result.clear();
    this.#result.say(messageOf(error), true);
  }

  #sayCopied(isCopied, parts) {
    if (!isCopied) {
      this.#result.selectFirst();
      this.#result.say(t("blocked"), true);
      return;
    }
    // The name of what was copied, without its explanation.
    const [title] = parts[0].label[language()].split(":");
    this.#result.say(parts.length > 1 ? `${t("fresh")}: ${title}` : t("fresh"));
  }
}
