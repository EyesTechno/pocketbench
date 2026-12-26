// Runs the tool on screen each time that something changes, and shows what comes out.
import * as tools from "../tools/index.js";
import { el } from "./dom.js";
import { language, t } from "./language.js";
import { generate, messageOf, partsOf, remember } from "./run.js";

const SLOW = 400; // Milliseconds before saying that it is working.
const SECOND = 1000;

const untilNextSecond = () => SECOND - (Date.now() % SECOND);

// `needed` are the fields without which there is nothing to work on yet. `onAsked` gets the ones that count now.
export function createRunner(id, { needed, fields, result, newTurn, onAsked }) {
  const tool = tools[id];
  let isEdited = false;

  // A live tool runs again each second.
  const waitForSecond = (isLast) => setTimeout(tick, untilNextSecond(), isLast);
  async function tick(isLast) {
    if (!isLast() || !result.isOnScreen()) return;
    try {
      const parts = await tool.run(fields.read(), language());
      if (!isLast()) return;
      if (result.refresh(parts)) waitForSecond(isLast);
      else update();
    } catch {
      if (isLast()) update();
    }
  }

  function showWaiting() {
    const text = t(needed[0].type === "file" ? "waitingFile" : "waiting");
    result.clear(el("p", { className: "hint", textContent: text }));
    result.say("");
  }
  function showWorking() {
    result.clear();
    result.say(t("working"));
  }
  function showError(error) {
    if (!error.text) console.error(error);
    result.clear();
    result.say(messageOf(error), true);
  }
  function sayCopied(isCopied, parts) {
    if (!isCopied) {
      result.selectFirst();
      return result.say(t("blocked"), true);
    }
    // The name of what was copied, without its explanation.
    const [title] = parts[0].label[language()].split(":");
    result.say(parts.length > 1 ? `${t("fresh")}: ${title}` : t("fresh"));
  }

  // `pressed` says what someone pressed: "copy" to make a result and copy it, or "make" to only make it.
  async function update(pressed) {
    const isLast = newTurn();
    const values = fields.read();
    fields.showOnlyNeeded(values);
    const asked = needed.filter((field) => !field.when || field.when(values));
    onAsked(asked);
    if (asked.length && asked.every((field) => !values[field.id])) return showWaiting();

    const slow = setTimeout(() => {
      if (isLast()) showWorking();
    }, SLOW);
    try {
      const made = pressed === "copy" ? generate(id, values) : { result: tool.run(values, language()) };
      const parts = partsOf(await made.result);
      clearTimeout(slow);
      if (!isLast()) return;
      if (tool.again && isEdited) remember(id, values);
      result.show(parts, typeof tool.file === "function" ? tool.file(values) : tool.file);
      if (made.copied) {
        const isCopied = await made.copied;
        if (!isLast()) return;
        sayCopied(isCopied, parts);
      }
      if (pressed === "make") result.say(t("made"));
      if (tool.live?.(values)) waitForSecond(isLast);
    } catch (error) {
      if (isLast()) showError(error);
    } finally {
      clearTimeout(slow);
    }
  }

  // Runs it because someone changed a value.
  function edit() {
    isEdited = true;
    return update();
  }

  return { update, edit };
}
